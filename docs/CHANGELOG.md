# Pages 變更紀錄

- 交接整理以 `release/pages-sync` 為文件基準，保留另一工作樹的現況。
- 2026-12-07：螢光筆改版預覽驗收通過，合併到 `main`。
- 2026-12-07：`feat/highlighter-width` 螢光筆只留黃色、加細／中／粗三段粗細（strokes 存 `{points,width}`，不改 schema）；合成快取加筆畫版本，過期或改版前的彩色快取自動重畫成黃色。決策：三段優於滑桿（手機好點、跨裝置一致）；舊的 A 類彩色筆畫一律顯示黃色、雲端不動，B 類（已畫進原圖）維持原樣。
- 2026-12-07：預覽版驗收通過（改名、圖片同步），螢光筆顏色不同步留到下一輪；`main` fast-forward 到 `release/pages-sync`。Storage 唯讀查核（2026-12-07，Jessica 在 Supabase SQL Editor 執行 SELECT，`public.notes` left join `storage.objects` 的 `note-images`）：130 則筆記都有 image_path，130 個物件全部存在、0 缺失、0 路徑帳號不符，檔案大小正常。正式站看不到圖的原因：`bd7f4ab` 的 `api/notes.js` 只把 image_path 對應到本機 IndexedDB key、從不下載 Storage（程式碼證據）；預覽版新程式登入後可顯示，也印證這點。物件存在不等於有備份，備份仍列待辦。
- 2026-12-07：CC 在 `release/pages-sync` 合併 `main`（`e6c060f`），`.gitignore` 排除 `.cache/`；`pages/main` 未提交修改備份到 `backup/main-wip`。部署策略：先用預覽網址做雙裝置驗收，通過後才合併 main。
- 2026-10-12：候選分支 `924521d` 更名 Pages，加入圖片還原與隔離 QA。
- 2026-07-30：本機 `main` 的 `e6c060f` 統一分類值與顯示；共同基準 `bd7f4ab` 調整語言切換、狀態顯示及新增書籍按鈕。
- 2026-07：既有架構與 Supabase 文件包含早期本機模式、編輯流程與遷移規劃。 [歷史交接](marginalia-handoff-2026-07-21-supabase.md)
