# 地圖編輯器 Windows 啟停腳本設計

日期：2026-07-15

## 目標

在專案根目錄提供兩個可雙擊的 Windows BAT：一個啟動 Vite 地圖編輯器並開啟瀏覽器，另一個只關閉由此啟動腳本建立的服務程序。

## 檔案

- `啟動地圖編輯器.bat`
- `關閉地圖編輯器.bat`
- `.map-editor.pid`：執行期產生並由 Git 忽略。
- `.map-editor.log`：背景服務輸出並由 Git 忽略。

## 啟動流程

1. 以 `%~dp0` 切換到 BAT 所在專案，路徑含空白時仍可使用。
2. 檢查 `node` 與 `npm`；缺少時顯示繁體中文錯誤並暫停。
3. 若 PID 檔記錄的程序仍存活，只開啟 `http://localhost:5173`，不重複啟動。
4. 若缺少 `node_modules`，先執行 `npm install`；失敗則停止且不寫 PID。
5. 透過 PowerShell 隱藏視窗啟動 `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`，把程序 PID 寫入 `.map-editor.pid`，輸出寫入 `.map-editor.log`。
6. 輪詢 `http://localhost:5173`，服務成功後使用預設瀏覽器開啟；逾時時顯示 log 路徑。

## 關閉流程

1. 讀取 `.map-editor.pid`。
2. 確認 PID 存活且命令列屬於本專案 Vite/npm 啟動鏈。
3. 關閉該程序及其子程序，不掃描或關閉其他 Node.js 程序。
4. 程序不存在或成功關閉後刪除 PID 檔；保留 log 供診斷。

## 驗證

- 從含空白路徑啟動。
- 第一次缺少 `node_modules` 時可安裝依賴。
- 服務啟動後 HTTP 200，PID 與 log 存在。
- 重複執行啟動檔不建立第二個服務。
- 關閉檔只終止記錄的程序鏈，HTTP 服務停止。
- 無 PID、失效 PID 與 5173 被占用時提供明確訊息。

## 不包含

- Windows service、系統開機自啟、系統層級 Node 安裝。
- 自動關閉任何非本專案的 Node/npm/Vite 程序。
