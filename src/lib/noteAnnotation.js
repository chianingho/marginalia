// 舊本機筆記仍使用 image_key；雲端筆記使用 image_path 與相同的 IndexedDB key。
import {
  compressImage, deleteNoteImage, getDisplaySignature, getNoteImage, noteDisplayImageKey,
  restoreNoteImage, saveDisplaySignature, saveNoteImage,
} from './imageStore.js'
import { supabase, NOTE_IMAGES_BUCKET, getSupabaseSession } from './supabaseClient.js'

export function getOriginalImageKey(note) {
  return note?.image_original || note?.image_key || null
}

export function getNoteStrokes(note) {
  return note?.strokes || []
}

const pendingDownloads = new Map()

// 圖片失敗只影響這張圖，不讓整批筆記或頁面讀取失敗。
export async function getNoteOriginalBlob(note) {
  const key = getOriginalImageKey(note)
  if (!key) return null
  try {
    // 雲端 row 先核對帳號，即使本機有圖也不能跨帳號讀取。
    const session = note.image_path ? await getSupabaseSession() : null
    if (note.image_path && (!session || session.user.id !== note.user_id ||
      !note.image_path.startsWith(`${session.user.id}/`))) return null
    const local = await getNoteImage(key)
    if (local) return local
    if (!note.image_path) return null
    const requestKey = `${note.user_id}:${note.image_path}`
    if (!pendingDownloads.has(requestKey)) {
      const request = (async () => {
        const { data, error } = await supabase.storage.from(NOTE_IMAGES_BUCKET).download(note.image_path)
        if (error) throw error
        if (!data?.size) throw new Error('Storage 圖片為空')
        // 解碼成功才補進 IndexedDB，避免把錯誤回應當成原圖保存。
        const bitmap = await createImageBitmap(data)
        bitmap.close()
        const current = await getSupabaseSession()
        if (current?.user.id !== note.user_id) return null
        try {
          await restoreNoteImage(key, data)
          return await getNoteImage(key) || data
        } catch (cacheError) {
          console.warn('圖片快取寫入失敗，使用已下載的圖片', cacheError)
          return data
        }
      })()
      pendingDownloads.set(requestKey, request)
    }
    try {
      return await pendingDownloads.get(requestKey)
    } finally {
      pendingDownloads.delete(requestKey)
    }
  } catch (error) {
    console.warn('筆記圖片載入失敗', error)
    return null
  }
}

// 螢光筆只有一個顏色（2026-12-07 起）。舊筆畫不論當時選了什麼色票，一律畫成黃色：
// 雲端從來沒有存過色票，這樣每台裝置看到的才會一致。
export const HIGHLIGHTER_COLOR = '#F2FF00'

// 粗細以「原圖寬度的比例」存，跨裝置、跨解析度都一致。medium 等於改版前的固定粗細，
// 所以沒有 width 的舊筆畫看起來跟以前一樣。
export const STROKE_WIDTHS = { thin: 0.025, medium: 0.045, thick: 0.075 }
export const DEFAULT_STROKE_WIDTH = STROKE_WIDTHS.medium

// 雲端 strokes 有兩種格式：舊的純座標陣列 [{x,y}...]，與新的 { points, width }。
// 一律轉成 { points, width }；座標不合法的筆畫丟掉（回傳 null）。
export function normalizeStroke(stroke) {
  const points = Array.isArray(stroke) ? stroke : stroke?.points
  if (!Array.isArray(points) || points.some(p => !Number.isFinite(p?.x) || !Number.isFinite(p?.y))) return null
  const width = Array.isArray(stroke) ? NaN : Number(stroke?.width)
  return { points, width: Number.isFinite(width) && width > 0 && width <= 0.2 ? width : DEFAULT_STROKE_WIDTH }
}

export function normalizeStrokes(strokes) {
  return (Array.isArray(strokes) ? strokes : []).map(normalizeStroke).filter(Boolean)
}

// 合成圖的版本：繪製規則版本 + 筆畫內容雜湊。本機合成快取對不上就用原圖重畫，
// 讓舊的彩色快取、以及別台裝置改過的標註都能自動更新。
const RENDER_VERSION = 'v2'
export function strokesSignature(strokes) {
  const text = JSON.stringify(normalizeStrokes(strokes))
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${RENDER_VERSION}:${text.length}:${(hash >>> 0).toString(16)}`
}

// 與標註器相同：multiply、圓角、粗細為原圖寬度乘上比例。
export function drawNoteStroke(ctx, points, imageWidth, widthRatio = DEFAULT_STROKE_WIDTH) {
  if (!Array.isArray(points) || points.length < 2) return
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.strokeStyle = HIGHLIGHTER_COLOR
  ctx.lineWidth = Math.max(4, imageWidth * widthRatio)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
  ctx.stroke()
  ctx.restore()
}

async function renderStrokes(original, strokes) {
  if (!strokes.length) return original
  const bitmap = await createImageBitmap(original)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    for (const stroke of strokes) {
      drawNoteStroke(ctx, stroke.points.map(p => ({ x: p.x * canvas.width, y: p.y * canvas.height })),
        canvas.width, stroke.width)
    }
    return await new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('筆畫圖片合成失敗'))
    }, 'image/png'))
  } finally {
    bitmap.close()
  }
}

const pendingRenders = new Map()
// 每則筆記最近一次要求的版本。較舊的重畫晚完成時不可覆寫較新的快取。
const latestSignatures = new Map()

export async function getNoteDisplayBlob(note) {
  if (!note?.id || !getOriginalImageKey(note)) return null
  try {
    if (note.image_path) {
      const session = await getSupabaseSession()
      if (!session || session.user.id !== note.user_id ||
        !note.image_path.startsWith(`${session.user.id}/`)) return null
    }
    const strokes = normalizeStrokes(getNoteStrokes(note))
    const signature = strokesSignature(strokes)
    const displayKey = noteDisplayImageKey(note.id)
    const display = await getNoteImage(displayKey)
    // 快取版本對得上才直接用；沒有版本（改版前的快取，可能是彩色）一律重畫。
    if (display && await getDisplaySignature(note.id) === signature) return display

    latestSignatures.set(note.id, signature)
    const requestKey = `${note.id}:${signature}`
    if (!pendingRenders.has(requestKey)) {
      pendingRenders.set(requestKey, (async () => {
        const original = await getNoteOriginalBlob(note)
        if (!original) return display || null
        if (!strokes.length) {
          // 沒有筆畫：直接顯示原圖，清掉過期的合成快取。只動顯示快取，不動原圖。
          if (display && latestSignatures.get(note.id) === signature) {
            await deleteNoteImage(displayKey)
            await saveDisplaySignature(note.id, null)
          }
          return original
        }
        const rendered = await compressImage(await renderStrokes(original, strokes))
        // 只有仍是最新版本、且帳號沒有在重畫期間切換時才寫入快取；否則只回傳這次的結果。
        if (latestSignatures.get(note.id) !== signature) return rendered
        if (note.image_path && (await getSupabaseSession())?.user.id !== note.user_id) return rendered
        try {
          await saveNoteImage(displayKey, rendered)
          await saveDisplaySignature(note.id, signature)
        } catch (error) {
          console.warn('合成快取寫入失敗', error)
        }
        return rendered
      })().finally(() => pendingRenders.delete(requestKey)))
    }
    return await pendingRenders.get(requestKey)
  } catch (error) {
    console.warn('筆記標註載入失敗', error)
    return null
  }
}
