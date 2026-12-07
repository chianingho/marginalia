# Pages 目前狀態與分支差異

**目前由誰作業**：無（開工時改為 Codex／CC 與日期，收工改回「無」）
**工具交接**：Codex 已暫停訂閱（2026-11-18 起），目前由 CC 負責。

> 以下到「驗證與後續」為 2026-11-18 的歷史盤點；最新狀態見「2026-12-07 階段二」與「待辦」。

| 工作樹 | 文件整理前狀態 | 獨有提交 |
|---|---|---|
| `/Users/chianiny/Desktop/Projects/pages-release` | `release/pages-sync` 乾淨，與遠端一致 | `924521d` 更名 Pages、更新 README、修補跨裝置圖片、加入隔離 QA 測試 |
| `/Users/chianiny/Desktop/Projects/pages` | `main` 領先遠端一筆，已有未提交工作 | `e6c060f` 統一新增／編輯書籍的分類選項，使用語意鍵與 i18n 顯示，並更新書架過濾與 UI 文件 |

兩者共用同一個 Git repository，分支共同基準及遠端預設分支為 `main` 的 `bd7f4ab`。盤點時兩邊均無未解 Git 衝突。

### `pages/main` 未提交內容（原 `jessica_agent`）

- 已追蹤的 16 個修改檔含 `README.md`、`index.html`、`public/manifest.json`、`src/App.jsx`、`src/api/notes.js`、`src/components/` 的 BrandBanner、ImageAnnotator、NoteImageLightbox、NoteList、NoteModal、Splash，另有 `src/i18n/strings.js`、`src/lib/imageStore.js`、`src/lib/noteAnnotation.js`、`src/pages/Login.jsx`、`src/pages/NoteDetail.jsx`。另有一筆 MP4 的本機刪除紀錄。
- 未追蹤項含 `.cache/`、案例草稿、`docs/pages-image-sync-fix-qa.md`、`ecom-scraper/`、兩份 i18n 草稿、`jessica-portfolio.html`、影片分鏡、`scrape-store-skill.zip` 與 `tests/`。
- 逐檔對照候選提交的 19 項變更，主工作樹有 18 項內容相同（含 README、圖片修補、測試與 QA），`src/i18n/strings.js` 不同。CC 於 2026-11-18 核對：差異僅為 `e6c060f` 新增的 `categories.essay`（英文 Essay、中文「散文」）兩行，無品牌文字差異，整合時納入 `e6c060f` 即可對齊。影片刪除、草稿與快取留待原工作目錄處理。

### 驗證與後續

- **本次通過**：公開首頁回 200；兩個工作樹均在隔離副本使用既有依賴建置成功。
- **歷史通過**：模擬 Supabase 及兩個獨立 Chromium contexts 的圖片還原、錯誤和快取測試。舊筆畫缺色時回退黃色；已有快取的裝置可能繼續顯示舊圖。
- **待驗**：真實 Google 登入、兩台裝置出現同一張圖與標註、正式 RLS／Storage、線上部署來源。
- **整合提案**：取得授權後，在獨立工作樹以候選分支為基準，比對並納入 `e6c060f`，人工核對 `strings.js`。逐項確認主工作樹未提交內容，僅挑入經核准且候選分支尚缺的修改。先跑 build 和現有模擬測試，再以專用帳號做雙裝置驗收，完成後再決定是否開 PR。

[測試及限制](pages-image-sync-fix-qa.md)

## 2026-12-07 階段二（CC）

- `pages/main` 未提交的 16 個已追蹤修改已備份到分支 `backup/main-wip`（`2b28d8e`），工作區未動。未備份：MP4 刪除紀錄（`ScreenRecording_07-21-2026 20-21-29_1.MP4`，待 Jessica 決定）、未追蹤草稿、`tests/`、`.cache/`，全部保留在原處。
- `release/pages-sync` 已合併 `main`（含 `e6c060f`），無衝突；合併後 `src/`、`index.html`、`public/` 與 `backup/main-wip` 完全一致。
- `.gitignore` 新增 `.cache/`。
- `pages-release/node_modules` 原為指向舊路徑的失效捷徑，已改為 `npm ci` 重新安裝；`.env` 為指向 `../pages/.env` 的本機捷徑（已 gitignore）。
- 本機 `npm run build` 通過；`vite preview` 加 Playwright（390×844）確認開場、登入頁、訪客書架都顯示 Pages，標題 `Pages · 閱讀筆記`，沒有 pageerror。
- 下一步：Jessica 用 GitHub Desktop push `release/pages-sync` → 在 Vercel 預覽網址依下方清單做雙裝置驗收 → 通過後合併到 `main` 正式部署；沒通過就改成只上改名部分。

### 雙裝置驗收清單（預覽網址）

事前：
- Vercel → Settings → Environment Variables：Preview 環境要有 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（必要時加 `VITE_GOOGLE_BOOKS_API_KEY`）。
- Supabase → Auth → URL Configuration → Redirect URLs：加入預覽網域。每次部署的網址都不同，建議用分支固定網址（`…-git-release-pages-sync-….vercel.app`），或用萬用字元 `https://*-<你的 Vercel 帳號>.vercel.app/**`。Google Cloud 端的回呼網址維持指向 Supabase，不用改。

1. 電腦和手機都打開**同一個**預覽網址：開場動畫、登入頁、首頁大標、分頁標題都顯示 Pages。
2. 兩台都用同一個 Google 帳號登入。**登入後網址列要停在預覽網址**，不能跳回 `marginalia-ruddy.vercel.app`。登入後兩邊書架內容相同。
3. 電腦：新增一則附截圖的筆記，用兩種顏色畫標註後儲存。
4. 手機：重新整理後打開這則新筆記（手機沒看過這則，所以圖一定是從雲端下載的），在列表、詳情和放大圖都看到同一張圖和標註。
5. 手機：重新整理第二次，圖還在。
6. 手機：只修改筆記文字後儲存；電腦重新整理後，文字已更新，圖和標註都還在。
7. 新增書籍時選「散文」分類，書架篩選找得到；切換成英文後顯示 Essay。原有書籍的分類在中英文切換後也顯示正常。
8. 手機：加到主畫面，圖示下方的名稱是 Pages。
9. （觀察項，不算失敗）電腦：修改第 3 步那則的標註；手機重新整理，記錄有沒有更新。

已知限制（不算失敗）：舊筆記的標註在另一台裝置一律顯示成黃色；已經有快取的裝置，在另一台換圖後可能仍顯示舊圖。

## 2026-12-07 螢光筆改版（`feat/highlighter-width`，CC）

- 螢光筆只剩黃色 `#F2FF00`，刪除色票；新增細／中／粗三段粗細（原圖寬度的 2.5%／4.5%／7.5%，「中」等於改版前的粗細）。
- strokes 新格式 `{ points, width }`，存在既有 jsonb 欄位，**沒改資料庫結構、沒遷移雲端資料**。舊格式（純座標陣列）讀取時當成「黃色、中」；有人重新編輯該則標註並按完成時，才會以新格式存回。
- 本機合成快取記錄筆畫版本（IndexedDB `note-img-display-sig-{id}`），版本對不上就用原圖重畫。改版前的彩色快取沒有版本紀錄，第一次開啟時會重畫成黃色；別台裝置改過標註，重新整理後也會更新。
- 編輯筆記視窗裡的標註會直接畫進原圖（B 類），舊的彩色圖維持原樣；之後在那裡畫的只會是黃色，也能選粗細。
- 驗證：`npm run build`、`git diff --check` 通過；`tests/image-sync.mjs` 共 17 項通過。新增 6 項：粗細從雲端同步、舊格式當成「中」、無版本的彩色快取重畫成黃色、標註器只有三段粗細並存出 `{points,width}`、較舊的重畫晚完成時不覆寫新快取（暫時拿掉保護時這項會失敗，已確認）、清空筆畫回到原圖、雲端存檔失敗時不留本機快取。
- 依 Codex 審查補強：詳情頁標註改成先存雲端、成功後才寫本機快取；重畫完成時若已有更新的版本或帳號已切換，就不寫快取。
- 未處理（另列待辦）：另一台裝置換整張原圖後，已有舊原圖快取的裝置仍顯示舊圖。

### 螢光筆驗收清單（預覽網址）

1. 電腦打開預覽網址並登入，打開一則有截圖的筆記 → 編輯標註：工具列只有三個黃色圓點（細／中／粗），沒有其他顏色。
2. 電腦：細、中、粗各畫一筆後按完成，詳情頁顯示三種粗細。
3. 手機：重新整理後打開同一則筆記，三筆的粗細和位置跟電腦一樣，都是黃色。
4. 手機：再加一筆「粗」並按完成；電腦重新整理後也看得到這一筆。（驗證改標註會互相更新）
5. 以前用粉紅、藍、綠畫過的筆記：在**當初畫的那台裝置**上打開，筆畫已變成黃色。
6. 在「新增／編輯筆記」視窗裡標註（存檔前的快速塗改）：只有黃色，可選粗細，存檔後兩台都看得到。**這個入口的筆畫會直接畫進圖片**（設計如此），之後到詳情頁編輯標註時，看不到也無法復原這些筆畫。
7. 舊筆記沒重畫時粗細不變（「中」）；按「復原」「清除」都正常。
8. 在詳情頁清除某則的全部標註並按完成：詳情頁、列表縮圖、重新整理後，以及另一台裝置，都回到沒有標註的原圖。
9. 兩台裝置先後快速修改同一則的標註，各自重新整理後，兩台最後顯示一樣（以最後一次存檔為準）。

## 待辦

- [x] ~~`release/pages-sync` 與 `pages/main` 整合~~（2026-12-07 完成）
- [x] 預覽版雙裝置驗收（2026-12-07，Jessica 用手機＋電腦，預覽分支 `release/pages-sync`）：改名通過；圖片同步通過；**螢光筆顏色兩台不同步**（下一輪處理）。清單第 7 項（散文分類）、第 8 項（主畫面名稱）未回報。
- [x] `main` 已 fast-forward 到 `release/pages-sync`（2026-12-07）。遠端尚未更新：`origin/main` 停在 `bd7f4ab`，`origin/release/pages-sync` 停在 `be96d04`；待 Jessica push `main`（正式上線），`release/pages-sync` 可一併 push。
- [x] 螢光筆改版：預覽驗收通過（2026-12-07，Jessica 用電腦＋手機確認，回報為整體通過，未逐項回報）。`main` 先 fast-forward 到功能提交 `2658b33`，再以 `98b7f91` 起的文件提交記錄驗收；本機 `main` 領先 `origin/main`，待 Jessica push 後正式站才會更新。
- [x] 改名＋圖片同步已上線：`origin/main` = `a100663`，正式站標題為「Pages · 閱讀筆記」（2026-12-07 確認）。第 7、8 項待 Jessica 在正式版補驗。
- [ ] `feat/highlighter-width` 合併上線後，遠端分支可刪除。
- [ ] 另一台裝置換整張原圖後，舊原圖快取不會更新（需記錄圖片更新時間，另案處理）。
- [x] MP4 已還原到 `~/Desktop/pages-media/`，並在 `release/pages-sync` commit 刪除（`b99fe23`，2026-12-07）。
- [ ] `backup/main-wip` 可刪除（release 已合併進 main，內容都已包含）；等 Jessica 確認。
- [x] 書架插圖書背由「MARGIN」改為「PAGES」（2026-12-07）。
- [ ] **（中）** 確認 Supabase Storage 圖片備份（2026-12-07 決定這次先不做）。
- [ ] **（中）** 升級 Vite 處理安全公告（`npm audit`：1 中、1 高；2026-12-07 決定這次先不做）。
- [ ] Supabase Redirect URLs 目前有 `https://*-chianingho1.vercel.app` 與 `/**` 兩條（預覽驗收用），驗收完可視需要收緊。
- [ ] 舊資料若存中文分類值（「小說」「散文」），切換英文不會翻譯，編輯時也會被當成自訂分類（`e6c060f` 原本就有的問題，沒做遷移）。驗收第 7 步確認是否有影響。
- [ ] 跨裝置同步缺口（階段三）：圖片快取沒有版本、舊筆畫沒有色票、本機資料轉雲端的遷移未實作、沒有即時更新。
- [x] `ecom-scraper/` 已遷移（2026-11-18）。
