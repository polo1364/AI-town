# 晨光小鎮美術升級第二輪

日期：2026-12-02

## 結果與範圍

完成六棟房屋外觀重製、四款地形素材重正規化、時段色調與燈具暖光，以及 town/editor UI 的局部視覺整理。保留 `schemaVersion: 1`、所有素材 ID/category/占格/錨點/碰撞、房屋入口位置、PNG 尺寸、行走圖集格線/影格/方向順序與模擬邏輯。`TownCanvas` 的 `scene.id` fit 依賴仍保留。

本輪沒有重畫六位居民走路/站姿圖集，沒有重畫街道小物或室內家具主圖，也沒有加入水面動畫。這些素材/效果仍沿用既有版本； sprite sheet 格線要求避免了未經逐格驗收的重畫。

## 美術與程式修改

- 六棟建築 `town-cafe`、`town-market`、`town-library`、`town-florist`、`town-home-hill`、`town-home-river` 個別用內建 image_gen 產生，經既有 `normalize.py` 等比 contain、底部對齊、最近鄰縮放成 384×336。入口均在正面下方中央，QA 檢查六棟原尺寸與透明度。房屋色彩以陶土紅、板岩藍、苔綠及青藍屋頂拉開辨識度。
- 生成提示與來源記在 [generations.json](../artifacts/town/art-exterior/generations.json)，原圖保留於 `artifacts/town/art-exterior/sources/`。花店曾出現灰色柔邊，第一張候選保留但不採用，第二次編輯只清除背景暈邊；兩段提示詞均有紀錄。
- 草地、石板路、室內木地板、室內牆面以外牆既有來源重新正規化，固定輸出 48×48；水面圖仍未改。更新 [preview_qa.py](../artifacts/town/art-exterior/preview_qa.py) 讓 QA 同時重建本輪 contact sheet。PNG 原圖備份在 `artifacts/art-upgrade/before/`。
- [TownCanvas.tsx](../src/town/TownCanvas.tsx) 依小鎮時間提供夜、晨、日、昏畫布色調；夜間對街燈和吊燈加柔光。暖光與地板裝飾共用既有 Konva layer。居民原有橢圓接地影保留。
- [timeOfDay.ts](../src/town/timeOfDay.ts) 將色調邊界分成純函式，新增跨日及邊界測試。
- [town.css](../src/town/town.css) 調整時段色調和 town 按鈕按下狀態；[editor.css](../src/app/editor.css) 打磨素材卡與圖層列的 hover、表面分隔和按壓回饋。
- [normalize-refinements.py](../artifacts/town/art-interior/normalize-refinements.py) 的保留檢查列出十張授權替換圖（六棟房屋、四款地形），其餘 25 張舊圖需保持 hash 不變。室內 19 張與既有 8 張細部家具產物均重新執行正規化/QA，沒有宣稱本輪重畫家具。

## Chromium 執行期 debug 與效能基準

使用獨立 Vite `127.0.0.1:4175`，未停止使用者的 `127.0.0.1:5173`。Playwright 真 Chromium 操作包含：逐棟進入六間室內、跟隨居民跨場景、暫停與速度切換、點擊放大/縮小/全景、編輯器拖曳和旋轉、undo/redo、專案 JSON 匯入/匯出、桌機/平板/手機版面。

4×觀察使用 `artifacts/art-upgrade/benchmark.mjs`，RAF 每秒取樣一次、每 30 秒記錄 FPS/幀間隔/JS heap/canvas layer 數及長任務；連續 180 秒。JS heap 是 Chromium `performance.memory` 近似讀值，不含 GPU texture；Konva 內部節點總數沒有公開入口，因此記錄 canvas layer 數作為可觀測量，不以 layer 數冒充節點數。

| 指標（4×，180 秒） | 改前 | 改後 |
|---|---:|---:|
| FPS（每 30 秒） | 約 61 | 約 61 |
| 幀間隔 p50 / p95 | 約 16.7 / 16.7–16.8 ms | 約 16.7 / 16.7–16.8 ms |
| JS heap（每次） | 77.6 MB，無增長 | 82.4 MB，無增長（+4.8 MB，約 +6.2%） |
| Konva canvas layers | 5 | 5，整段觀察維持不變 |
| 長任務（含啟動載入） | 7 次，最長 240 ms | 10 次，最長 220 ms；最後 30 秒多 1 次 |
| 頁面錯誤 / console warning | 0 / 0 | 0 / 0 |
| 瀏覽器操作 | — | 放大/縮小/全景回置；暫停時鐘穩定；按鈕顯示 2×、4× |
| Production JS（gzip） | 729.35 kB（250.58 kB） | 729.86 kB（250.77 kB） |

首次夜間實作曾讓 Stage 多出第六層並觸發 Konva「建議最多 3–5 層」警告。已將燈光 Circle 移入既有 floor-decoration layer。最終三分鐘重測是在六屋新素材下量得；速度跨過日出時長任務總數由 9 增至 10，但 FPS、p95 和 heap 均維持穩定。原始讀值見 `benchmark-before.json` 與 `benchmark-after.json`，測試頁與 4× 截圖保存在 before/after 目錄。

## 前後對照

- [comparison.html](../artifacts/art-upgrade/comparison.html)：小鎮全景、咖啡館/花房室內、居民觀看、390×844 手機版。
- `artifacts/art-upgrade/before/` 保存改前截圖與被取代的素材；`artifacts/art-upgrade/after/` 保存相同測試流程的新截圖。
- [新六屋原生比例檢視](../artifacts/town/art-exterior/native-scale-ground.png)、[素材 contact sheet](../artifacts/town/art-exterior/contact-sheet.png)、[地形 3×3 QA](../artifacts/town/art-exterior/tiles-3x3.png)。

## 驗證

| 指令 | 結果 |
|---|---|
| `npm.cmd test` | 通過：23 個檔案，191 項測試 |
| `npm.cmd run build` | 通過；JS 729.86 kB / gzip 250.77 kB；保留既有 >500 kB chunk 提示 |
| `npx.cmd oxlint` | 通過，0 warning |
| `npx.cmd playwright test --workers=1` | 通過：23 項 Chromium 測試，桌機/平板/手機皆涵蓋 |
| `python artifacts/town/art-exterior/preview_qa.py` | 通過：24 IDs、精確尺寸、hash、透明/不透明檢查；所有 PNG <150 KB |
| `python artifacts/town/art-interior/normalize.py` | 通過：19 張、6 位 NPC、13 件家具，alpha/2× 格線/比例通過 |
| `python artifacts/town/art-interior/normalize-refinements.py` | 通過：8 張 refinement、其餘 25 張舊素材 hash 保持不變 |
| `git diff --check` | 通過；只有既有 LF/CRLF 提示 |

## 未完成與風險

- 居民走路/站姿圖集、街道小物、室內家具主圖沒有本輪重畫；這些仍是第一輪/原有美術。完整第二輪美術覆蓋範圍尚未達成。
- 沒有加水面閃光或波紋；目前氛圍改動是時間色調與路燈/吊燈暖光。
- 未用實體手機驗證；Playwright 手機 viewport 390×844 通過。
- 長任務總數包含初始頁面載入；目前 observer 沒有把載入任務與運行任務分開。GPU 記憶體和 Konva 節點總數沒有取得。
