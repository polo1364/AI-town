# 地圖編輯器 Windows 啟停腳本設計

日期：2026-07-15

## 目標

在專案根目錄提供無黑窗的 VBS 入口：一個啟動 Vite 地圖編輯器並開啟瀏覽器，另一個只關閉由此啟動器建立的服務程序。BAT 保留為內部／診斷入口，VBS 以隱藏視窗呼叫 BAT。

## 檔案

- `start-map-editor.bat`：ASCII 內部啟動入口，避免 Windows Script Host 編碼差異。
- `stop-map-editor.bat`：ASCII 內部關閉入口。
- `開啟地圖編輯器.vbs`
- `關閉地圖編輯器.vbs`
- `scripts/map-editor-launcher.ps1`：集中處理啟動、停止、PID 驗證與 readiness。
- `.map-editor.pid`：執行期產生並由 Git 忽略。
- `.map-editor.log`：背景服務輸出並由 Git 忽略。

## 啟動流程

1. 使用者雙擊 `開啟地圖編輯器.vbs`；VBS 以 window style `0` 隱藏執行 `start-map-editor.bat`。
2. BAT 以 `%~dp0` 切換到所在專案並呼叫 PowerShell helper，路徑含空白時仍可使用。
3. 檢查 `node` 與 `npm`；缺少時用 Windows 訊息框顯示明確錯誤。
4. 若 PID 檔記錄的程序仍存活，只開啟 `http://localhost:5173`，不重複啟動。
5. 若缺少 `node_modules`，先執行 `npm install`；失敗則停止且不寫 PID。
6. 隱藏視窗啟動 Vite，把程序 PID 寫入 `.map-editor.pid`，輸出寫入 log。
7. 輪詢 URL，服務成功後使用預設瀏覽器開啟；逾時時用訊息框顯示 log 路徑。

## 關閉流程

1. 使用者雙擊 `關閉地圖編輯器.vbs`；VBS 隱藏執行 `stop-map-editor.bat`。
2. 讀取 `.map-editor.pid`。
3. 確認 PID 存活且命令列屬於本專案 Vite/npm 啟動鏈。
4. 關閉該程序及其子程序，不掃描或關閉其他 Node.js 程序。
5. 程序不存在或成功關閉後刪除 PID 檔；保留 log 供診斷。

## 驗證

- 從含空白路徑啟動。
- 第一次缺少 `node_modules` 時可安裝依賴。
- 服務啟動後 HTTP 200，PID 與 log 存在。
- 重複執行啟動檔不建立第二個服務。
- 關閉檔只終止記錄的程序鏈，HTTP 服務停止。
- 無 PID、失效 PID 與 5173 被占用時提供明確訊息。
- 雙擊兩個 VBS 時不顯示 cmd 或 PowerShell 小黑窗。

## 不包含

- Windows service、系統開機自啟、系統層級 Node 安裝。
- 自動關閉任何非本專案的 Node/npm/Vite 程序。
