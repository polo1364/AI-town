# 晨光小鎮第一輪：Debug 與效能整理

日期：2026-12-02

## 範圍與結果

本輪依 `README.md`、`docs/living-town.md` 與 `docs/resident-walking.md` 檢視模擬、居民步態、共用畫布和編輯器流程。保留 `schemaVersion: 1`、素材識別與占格／錨點／碰撞語意、IndexedDB 名稱與結構；未修改 `src/assets` 下的 PNG／SVG。

已完成可在本機驗證的靜態分析與單元測試修正，並降低同一素材在同一輪 React mount 中重複建立 `HTMLImageElement` 的次數。未發現可由已執行測試證實的居民作息、路徑、JSON 或 IndexedDB 行為錯誤。完整 Playwright 與手動瀏覽器流程受執行環境阻擋，相關功能不能視為本輪已完成 E2E 驗證。

## Debug 與修正

### Hook 依賴警告（5 → 0）

**重現：** 執行 `npx oxlint`，原有 3 個 `react-hooks/exhaustive-deps` 與 2 個 `react/only-export-components` warning。

**根因與修法：**

- `TownCanvas` 的取景函式依賴場景尺寸、類型及容器尺寸。改用 `useCallback` 以完整依賴清單穩定函式，再由 effect 依賴該函式，避免隱藏閉包依賴。
- `PropertyPanel` 的同步 effect 改用名稱、座標及物件存在狀態等 primitive 依賴。旋轉等無關欄位變更不會重設使用者正在編輯的欄位。
- `EditorCanvas` 的 fit effect 改依賴場景 id、尺寸與格子大小等值；effect 不再捕捉整個 `scene` 物件。
- 將座標轉換純函式移出 React 元件模組：`groupOriginToObjectPosition` 放入 `objectLayerUtils.ts`；`snapToHalfGrid` 放入 `terrainTools.ts`。保留原計算方式及單元測試。

**回歸檢查：** `npm test` 22 檔、180 項通過；`npx oxlint` 無 warning。

這些 warning 修正不是已確認的遊戲行為 bug；本輪沒有捏造無法重現的錯誤。

## 效能優化與數據

### 共用併發素材載入

`useAssetImage` 現在對相同 URL 共用尚未完成的載入 Promise，完成或失敗後即從 pending map 移除，避免長期保留所有解碼後圖片。不同 URL 和載入失敗的回傳行為不變。

| 量測 | 修改前 | 修改後 |
| --- | ---: | ---: |
| 同一 URL、同一批 2 個同時掛載呼叫所建立的 Image 物件 | 2 | 1 |
| Production JS bundle | 729.17 kB | 729.35 kB |
| Production JS gzip | 250.47 kB | 250.58 kB |

第一項由新增的回歸測試以 `createImage` 呼叫次數驗證；這代表併發載入時 Image 物件數減半，不等於網路傳輸量或 FPS 測量。bundle 數字取自前後 `npm run build` 輸出，增加 0.18 kB（gzip 增加 0.11 kB）。目前仍有超過 500 kB 的 chunk 警告，本輪沒有依據做大型拆包。

本輪未取得瀏覽器 FPS、React Profiler、Konva layer redraw 或真實網路請求數據，因 Chromium 啟動受阻；因此沒有宣稱 tick、渲染或整體 FPS 已變快。

## 瀏覽器操作驗證狀態

使用 `npx playwright test` 時，23 個測試均在啟動 Chromium 階段失敗，錯誤為 `browserType.launch: spawn EPERM`，沒有進入測試頁面。重試 `npx playwright test --workers=1 --max-failures=1` 得到相同錯誤。錯誤路徑指向已安裝的 `chromium_headless_shell-1228`，因此未執行 `npx playwright install chromium`；安裝無法修復子程序啟動權限。

另嘗試透過 CUA 使用桌面 Chrome，工具回覆「Computer Use was not approved to use Google Chrome」；瀏覽器 inventory 也回報 browser access host unavailable。故以下互動本輪未驗證：

- 點房屋進屋、點選／跟隨居民，以及跟隨時跨場景切換。
- 暫停、恢復、1×／2×／4×、全景與縮放。
- 進入「佈置小鎮」、拖曳及旋轉物件、復原／重做。
- 專案 JSON 匯入／匯出和操作過程中的主控台錯誤。
- 實際瀏覽器 FPS、每幀 React render、Konva redraw、事件監聽／計時器／RAF 清理。

Playwright 使用專案設定的 4173；未停止或修改使用者的 127.0.0.1:5173 伺服器。

## 驗證指令與結果

| 指令 | 結果 |
| --- | --- |
| `npm.cmd test` | 通過：22 檔、180 項測試 |
| `npm.cmd run build` | 通過；TS build 無錯，JS 729.32 kB、gzip 250.56 kB；仍有既有 chunk 大小提示 |
| `npx.cmd oxlint` | 通過：0 warning |
| `npx.cmd playwright test` | 未通過：Chromium `spawn EPERM`，23 項皆未進入頁面互動 |
| `npx.cmd playwright test --workers=1 --max-failures=1` | 未通過：同一 Chromium `spawn EPERM` |
| `git diff --check` | 通過；Git 顯示既有 LF／CRLF 正規化提示，無 whitespace error |

PowerShell 的 `npm.ps1`／`npx.ps1` 受執行原則封鎖，故實際使用 `npm.cmd`／`npx.cmd` 執行相同 npm 指令。

## 變更檔案

- `src/canvas/assetImage.ts`：共用併發圖片載入。
- `src/canvas/EditorCanvas.test.tsx`：驗證相同 URL 的併發載入只建一個 Image。
- `src/canvas/EditorCanvas.tsx`、`src/town/TownCanvas.tsx`、`src/panels/PropertyPanel.tsx`：以明確依賴消除 hook warnings。
- `src/canvas/ObjectLayer.tsx`、`src/canvas/terrainTools.ts`、`src/canvas/objectLayerUtils.ts`：移動純函式，消除元件模組的 Fast Refresh warnings。
- `docs/codex-round1-debug-optimize.md`：本報告。

## 未驗證項目與後續

在可啟動 Chromium 的環境重跑完整 `npx playwright test`，並實際走過居民觀看、編輯器拖曳／旋轉／undo redo 及 JSON 匯入匯出；再收集 FPS、React Profiler 與 layer redraw 數據。完成前，本報告只對單元測試、TypeScript build 與 oxlint 結果作通過聲明。
