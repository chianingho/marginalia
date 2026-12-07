// 使用專用 Vite env 與兩個獨立 browser contexts；所有雲端請求由測試攔截。
// VITE_SUPABASE_URL=http://127.0.0.1:5186 VITE_SUPABASE_ANON_KEY=public-test-key npm run dev -- --host 127.0.0.1 --port 5186 --strictPort
// node tests/image-sync.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.PAGES_TEST_URL || 'http://127.0.0.1:5186';
// PW_EXE：可指定本機已安裝的 Chromium（Playwright 對應版本未下載時使用）。
const browser=await chromium.launch({headless:true,executablePath:process.env.PW_EXE||undefined});
let failPatch=false;
const rows=new Map(),storage=new Map(),requests=[],errors=[],passed=[];storage.set('test-user/invalid.jpg',Buffer.from('invalid-image'));
const id='test-note',key=`note-img-${id}`,path=`test-user/${id}.jpg`;
const strokes=[[{x:.2,y:.5},{x:.8,y:.5}]];
async function createDevice(){
 const context=await browser.newContext();const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/storage/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),name=decodeURIComponent(url.pathname.split('/note-images/')[1]||'');requests.push({method:req.method(),name});
  if(name.includes('network'))return route.abort('failed');
  if(req.method()==='POST'){
   const data=req.postDataBuffer(),boundary=req.headers()['content-type'].split('boundary=')[1];
   const fileHeader=data.indexOf(Buffer.from('filename='));
   const start=data.indexOf(Buffer.from('\r\n\r\n'),fileHeader)+4,end=data.indexOf(Buffer.from(`\r\n--${boundary}`),start);
   storage.set(name,data.subarray(start,end));return route.fulfill({json:{Key:`note-images/${name}`}});
  }
  return storage.has(name)?route.fulfill({contentType:'image/jpeg',body:storage.get(name)}):route.fulfill({status:404,json:{message:'Not found',statusCode:'404'}});
 });
 await context.route('**/rest/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),noteId=(url.searchParams.get('id')||'').replace('eq.','');
  if(url.pathname.endsWith('/books'))return route.fulfill({json:{id:'test-book',title:'Test Book'}});
  if(req.method()==='POST'){
   const row={...req.postDataJSON(),created_at:'2026-10-12T00:00:00Z',updated_at:'2026-10-12T00:00:00Z'};rows.set(row.id,row);return route.fulfill({json:row});
  }
  if(req.method()==='PATCH'){
   if(failPatch)return route.fulfill({status:500,json:{message:'forced failure'}});
   const row={...rows.get(noteId),...req.postDataJSON(),updated_at:new Date().toISOString()};rows.set(noteId,row);return route.fulfill({json:row});
  }
  const list=noteId?[rows.get(noteId)].filter(Boolean):[...rows.values()];
  return route.fulfill({json:req.headers().accept?.includes('object+json')?list[0]:list});
 });
 await page.goto(`${base}/tests/image-sync.html`);await page.waitForFunction(()=>window.testApi);return {context,page};
}
async function pixel(page,blobExpression){return page.evaluate(async expression=>{
 const blob=await eval(expression);if(!blob)return null;
 const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
 const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();return [...ctx.getImageData(100,50,1,1).data];
},blobExpression)}
try {
 const A=await createDevice(),B=await createDevice();
 await A.page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=200;canvas.height=100;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,200,100);
  const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));
  await testApi.images.saveNoteImage('note-img-test-note',blob);
  await testApi.notes.addNote({id:'test-note',bookId:'test-book',content:'keep this text',page:7,imageKey:'note-img-test-note'});
 });
 assert.ok(storage.get(path)?.length);await A.page.evaluate(strokes=>testApi.notes.updateNote('test-note',{strokes}),strokes);
 await A.page.evaluate(async()=>{const n=await testApi.notes.getNoteById('test-note');await testApi.images.saveNoteImage('note-img-display-test-note',await testApi.annotation.getNoteDisplayBlob(n))});
 const ADisplay=await A.page.evaluate(async()=>[...new Uint8Array(await (await testApi.images.getNoteImage('note-img-display-test-note')).arrayBuffer())]);
 const before=JSON.stringify(rows.get(id)),remoteOriginal=Buffer.from(storage.get(path));
 const AHash=await A.page.evaluate(async()=>[...new Uint8Array(await (await testApi.images.getNoteImage('note-img-test-note')).arrayBuffer())]);
 assert.equal(await B.page.evaluate(()=>testApi.images.getNoteImage('note-img-test-note')),undefined);
 await B.page.evaluate(async()=>{window.note=await testApi.notes.getNoteById('test-note');testApi.mountList([note])});
 await B.page.locator('.note-timeline-thumb').waitFor({timeout:5000});assert.equal(await B.page.locator('.note-timeline-content').textContent(),'keep this text');
 assert.equal(requests.filter(r=>r.method==='GET'&&r.name===path).length,1);passed.push('A API upload + remote strokes; independent B downloads and list renders');
 const mark=await pixel(B.page,'testApi.annotation.getNoteDisplayBlob(note)');assert.ok(mark[0]>220&&mark[1]>240&&mark[2]<20);passed.push('B reconstructed normalized yellow stroke verified by pixel');
 await B.page.evaluate(()=>testApi.mountDetail('test-note'));await B.page.locator('.note-detail-image').waitFor();
 await B.page.evaluate(()=>testApi.mountAnnotator(note));await B.page.locator('.annotator-canvas').waitFor({timeout:5000}).catch(async()=>{await B.page.locator('canvas').waitFor()});
 const canvasPixel=await B.page.locator('canvas').evaluate(canvas=>[...canvas.getContext('2d').getImageData(100,50,1,1).data]);assert.ok(canvasPixel[2]<20);passed.push('B detail and annotation editor both restored');
 await B.page.reload();await B.page.waitForFunction(()=>window.testApi);await B.page.evaluate(async()=>{window.note=await testApi.notes.getNoteById('test-note');testApi.mountList([note])});await B.page.locator('.note-timeline-thumb').waitFor();
 assert.equal(requests.filter(r=>r.method==='GET'&&r.name===path).length,1);passed.push('B reload uses persisted original cache without another download');
 const changed={...rows.get(id),strokes:[[{x:.2,y:.2},{x:.8,y:.2}]],updated_at:'2026-10-13T00:00:00Z',image_original:key};
 const clean=await pixel(B.page,`testApi.annotation.getNoteDisplayBlob(${JSON.stringify(changed)})`);assert.ok(clean[2]>240);passed.push('remote stroke changes render on B without a local display cache');
 await B.page.evaluate(async()=>{
  const missing={...note,id:'missing',image_original:'note-img-missing',image_path:'test-user/missing.jpg',content:'missing image text'};
  const network={...note,id:'network',image_original:'note-img-network',image_path:'test-user/network.jpg',content:'network failure text'};
  const bad={...note,id:'invalid',image_original:'note-img-invalid',image_path:'test-user/invalid.jpg',content:'invalid image text'};
  const results=await Promise.all([missing,network,bad].map(n=>testApi.annotation.getNoteDisplayBlob(n)));if(results.some(Boolean))throw Error('failure returned a blob');
  testApi.mountList([note,missing,network,bad]);
 });
 await B.page.locator('.note-timeline-card').nth(3).waitFor();assert.equal(await B.page.locator('.note-timeline-card').count(),4);assert.equal(await B.page.locator('.note-timeline-thumb').count(),1);passed.push('404/network/invalid image isolated; all four text cards survive');
 await B.page.evaluate(async()=>{testApi.setUser('other-user');if(await testApi.annotation.getNoteOriginalBlob(note))throw Error('cross-account image');testApi.setUser('test-user')});passed.push('other account cannot read cached remote original');
 await B.page.evaluate(async()=>{
  let rejected=false;try{await testApi.notes.updateNote('test-note',{resetAnnotation:true,imageKey:'missing-upload'})}catch{rejected=true}if(!rejected)throw Error('missing upload accepted');
 });assert.equal(JSON.stringify(rows.get(id)),before);passed.push('missing upload cannot clear remote image_path or strokes');
 await B.page.evaluate(async()=>{await testApi.notes.updateNote('test-note',{content:'text edit only'})});assert.equal(rows.get(id).image_path,path);assert.deepEqual(rows.get(id).strokes,strokes);rows.set(id,JSON.parse(before));passed.push('text-only edit preserves image and strokes');
 assert.deepEqual(await A.page.evaluate(async()=>[...new Uint8Array(await (await testApi.images.getNoteImage('note-img-display-test-note')).arrayBuffer())]),ADisplay);
 assert.deepEqual(storage.get(path),remoteOriginal);assert.deepEqual(await A.page.evaluate(async()=>[...new Uint8Array(await (await testApi.images.getNoteImage('note-img-test-note')).arrayBuffer())]),AHash);assert.equal(JSON.stringify(rows.get(id)),before);passed.push('A original bytes, remote original, content and strokes unchanged by restore');
 await B.page.evaluate(async()=>{
  const blob=await testApi.images.getNoteImage('note-img-test-note');await testApi.images.restoreNoteImage('note-img-test-note',new Blob(['replacement']));
  const now=await testApi.images.getNoteImage('note-img-test-note');if(now.size!==blob.size)throw Error('overwritten cache');
  await testApi.images.saveNoteImage('legacy-image',blob);await testApi.images.saveNoteImage('note-img-display-legacy',blob);
  if(!(await testApi.annotation.getNoteDisplayBlob({id:'legacy',image_key:'legacy-image'})))throw Error('legacy failed');
 });passed.push('restore is insert-only; legacy image_key and local display cache remain compatible');
 // 2026-12-07：單色螢光筆、三段粗細同步、合成快取依筆畫版本重畫。
 const pixelAt=(page,expression,y)=>page.evaluate(async([expression,y])=>{
  const blob=await eval(expression);if(!blob)return null;
  const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();return [...ctx.getImageData(100,y,1,1).data];
 },[expression,y]);
 const line=[{x:.1,y:.5},{x:.9,y:.5}];
 const thickRow={...rows.get(id),strokes:[{points:line,width:.075}],image_original:key};
 const legacyRow={...rows.get(id),strokes:[line],image_original:key};
 const thickEdge=await pixelAt(B.page,`testApi.annotation.getNoteDisplayBlob(${JSON.stringify(thickRow)})`,56);
 const legacyEdge=await pixelAt(B.page,`testApi.annotation.getNoteDisplayBlob(${JSON.stringify(legacyRow)})`,56);
 assert.ok(thickEdge[2]<120,`thick edge ${thickEdge}`);assert.ok(legacyEdge[2]>200,`legacy edge ${legacyEdge}`);
 passed.push('stroke width syncs from cloud; legacy coordinate arrays render as medium');
 await B.page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=200;canvas.height=100;const ctx=canvas.getContext('2d');ctx.fillStyle='#FF9EC4';ctx.fillRect(0,0,200,100);
  await testApi.images.saveNoteImage('note-img-display-test-note',await new Promise(r=>canvas.toBlob(r,'image/png')));
  await testApi.images.saveDisplaySignature('test-note',null);
 });
 const recolored=await pixelAt(B.page,`testApi.annotation.getNoteDisplayBlob(${JSON.stringify(legacyRow)})`,50);
 const background=await pixelAt(B.page,`testApi.images.getNoteImage('note-img-display-test-note')`,10);
 assert.ok(recolored[0]>220&&recolored[1]>240&&recolored[2]<40,`recolored ${recolored}`);assert.ok(background.every((v,i)=>i===3||v>235),`background ${background}`);
 assert.equal(await B.page.evaluate(s=>testApi.images.getDisplaySignature('test-note').then(sig=>sig===testApi.annotation.strokesSignature(s)),legacyRow.strokes),true);
 passed.push('unversioned (old colored) display cache is re-rendered yellow from original + strokes');
 await B.page.evaluate(row=>{window.note=row;testApi.mountAnnotator(row)},legacyRow);
 const canvas=B.page.locator('.annotator-canvas');await canvas.waitFor();await B.page.waitForFunction(()=>document.querySelector('.annotator-canvas')?.width>0);
 assert.equal(await B.page.locator('.annotator-width').count(),3);assert.equal(await B.page.locator('.annotator-swatch').count(),0);
 await B.page.locator('.annotator-width').nth(2).click();
 const box=await canvas.boundingBox();await B.page.mouse.move(box.x+box.width*.2,box.y+box.height*.3);await B.page.mouse.down();
 await B.page.mouse.move(box.x+box.width*.5,box.y+box.height*.3,{steps:5});await B.page.mouse.move(box.x+box.width*.8,box.y+box.height*.3,{steps:5});await B.page.mouse.up();
 await B.page.locator('.annotator-done').click();
 for(let i=0;i<50&&rows.get(id).strokes.length<2;i++)await new Promise(r=>setTimeout(r,100));
 const saved=rows.get(id).strokes;assert.equal(saved.length,2);
 assert.deepEqual(saved[0],{points:line,width:.045});assert.equal(saved[1].width,.075);assert.ok(saved[1].points.length>=2&&!('color' in saved[1]));
 passed.push('annotator offers 3 widths, no colors; Done saves {points,width} and upgrades legacy strokes to medium');
 const sigOf=strokes=>B.page.evaluate(s=>testApi.annotation.strokesSignature(s),strokes);
 const storedSig=()=>B.page.evaluate(()=>testApi.images.getDisplaySignature('test-note'));
 const thinRow={...rows.get(id),strokes:[{points:line,width:.025}],image_original:key};
 // 較舊的版本重畫較慢（測試讓第一次解碼延遲 600ms），較新的版本先完成；舊的晚完成時不可覆寫新快取。
 await B.page.evaluate(([a,b])=>{
  const original=window.createImageBitmap;let delayed=false;
  window.createImageBitmap=(...args)=>{if(delayed)return original(...args);delayed=true;return new Promise(r=>setTimeout(r,600)).then(()=>original(...args))};
  const slow=testApi.annotation.getNoteDisplayBlob(a);
  return new Promise(r=>setTimeout(r,0)).then(()=>Promise.all([slow,testApi.annotation.getNoteDisplayBlob(b)])).finally(()=>{window.createImageBitmap=original});
 },[legacyRow,thinRow]);
 assert.equal(await storedSig(),await sigOf(thinRow.strokes));passed.push('concurrent renders: the latest requested strokes version wins the cache');
 const emptyRow={...rows.get(id),strokes:[],image_original:key};
 const plain=await pixelAt(B.page,`testApi.annotation.getNoteDisplayBlob(${JSON.stringify(emptyRow)})`,50);
 assert.ok(plain[2]>235,`plain ${plain}`);assert.equal(await storedSig(),undefined);
 assert.equal(await B.page.evaluate(()=>testApi.images.getNoteImage('note-img-display-test-note')),undefined);
 assert.ok(await B.page.evaluate(()=>testApi.images.getNoteImage('note-img-test-note')));passed.push('cleared strokes show the original and drop only the stale display cache');
 const savedBefore=JSON.stringify(rows.get(id).strokes);failPatch=true;const errorCount=errors.length;
 await B.page.evaluate(row=>testApi.mountAnnotator(row),{...rows.get(id),image_original:key});
 await B.page.locator('.annotator-canvas').waitFor();await B.page.waitForFunction(()=>document.querySelector('.annotator-canvas')?.width>0);
 const box2=await B.page.locator('.annotator-canvas').boundingBox();await B.page.mouse.move(box2.x+20,box2.y+20);await B.page.mouse.down();await B.page.mouse.move(box2.x+120,box2.y+20,{steps:5});await B.page.mouse.up();
 await B.page.locator('.annotator-done').click();await new Promise(r=>setTimeout(r,1500));failPatch=false;
 assert.equal(JSON.stringify(rows.get(id).strokes),savedBefore);assert.equal(await storedSig(),undefined);
 assert.equal(await B.page.evaluate(()=>testApi.images.getNoteImage('note-img-display-test-note')),undefined);
 errors.splice(errorCount);passed.push('failed cloud save leaves no local display cache or version behind');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed,errors,limitation:'Mock cloud, independent browser contexts; not physical cross-device verification'},null,2));
 await A.context.close();await B.context.close();
} finally {await browser.close()}
