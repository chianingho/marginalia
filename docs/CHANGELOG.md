# Pages 變更紀錄

- 交接整理以 `release/pages-sync` 為文件基準，保留另一工作樹的現況。
- 2026-12-07：預覽版驗收通過（改名、圖片同步），螢光筆顏色不同步留到下一輪；`main` fast-forward 到 `release/pages-sync`。Storage 唯讀查核：130 則筆記、130 張原圖全部存在，正式站看不到圖是舊程式只讀本機快取所致。
- 2026-12-07：CC 在 `release/pages-sync` 合併 `main`（`e6c060f`），`.gitignore` 排除 `.cache/`；`pages/main` 未提交修改備份到 `backup/main-wip`。部署策略：先用預覽網址做雙裝置驗收，通過後才合併 main。
- 2026-10-12：候選分支 `924521d` 更名 Pages，加入圖片還原與隔離 QA。
- 2026-07-30：本機 `main` 的 `e6c060f` 統一分類值與顯示；共同基準 `bd7f4ab` 調整語言切換、狀態顯示及新增書籍按鈕。
- 2026-07：既有架構與 Supabase 文件包含早期本機模式、編輯流程與遷移規劃。 [歷史交接](marginalia-handoff-2026-07-21-supabase.md)
