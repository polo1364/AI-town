# 小鎮工坊視覺重製交付

> **歷史第一階段報告**：以下 141 項單元測試、10 項 E2E 與工坊範圍，是當時的交付紀錄，不代表目前最終範圍。預設入口已擴充為「晨光小鎮」，最新內容請見[晨光小鎮交付說明](living-town.md)與[小鎮畫面集](../artifacts/town/preview.html)。

驗證日期：2026-10-13。工作目錄：`.worktrees/map-editor`。

## 結果

完成奶油米色、胡桃木、苔綠與陶土橘的工坊介面，以及 24 種素材、32 張家具方向圖。桌機保留左素材庫、中央畫布、右側「物件／圖層／檢查」分頁；手機以畫布及底部三個入口為主，一次開啟一個抽屜，保留焦點循環、Escape 關閉及返回原控制項。

主畫面固定在視窗內，面板獨立捲動。繪圖與路徑預覽分組，初始畫布取景預留控制項空間。素材庫及物件縮圖直接使用實際圖檔。自動儲存提示區分等待編輯、等待儲存、儲存中、成功與失敗，失敗仍可重試。

## 比例與資料相容性

圖片顯示範圍與既有占格分開：`visualSizeByRotation` 只供繪圖及選取框使用，圖片等比例縮放後對齊既有占格的底部中央。四方向椅子維持 84 px、書櫃 156 px、收納櫃 84 px，其餘方向家具使用 96 px 高的視覺框；方桌在框內等比縮為 80%，讓桌面介於椅背及座面之間。透明補邊不會改變物件資料。

房間圖為 768×576，靠左上對齊；既有邏輯範圍仍為 768×516。補出的前方地板承接原本已位於 y=552／564 的椅子、地毯，沒有移動原場景物件。

維持 `schemaVersion: 1`、24 px 格子、整數半格座標、全部素材 ID、占格、錨點、碰撞、入口引用及 IndexedDB 名稱與結構。命令、100 筆復原／重做、拖曳結束提交、導覽及存取服務的核心實作均未修改。沒有新增第二套編輯狀態，也沒有改動預設場景資料。

## 修改範圍

| 檔案 | 內容 |
| --- | --- |
| `src/app/App.tsx`、`editor.css`、`src/index.css` | 響應式工坊布局、抽屜入口、真實儲存提示 |
| `src/app/InspectorTabs.tsx`、`WorkshopIcon.tsx` | 三頁檢查面板及共用像素圖示 |
| `src/panels/*.tsx` | 分類素材卡、物件與圖層內容、實際方向縮圖 |
| `src/canvas/EditorCanvas.tsx`、`ObjectLayer.tsx`、`objectVisualBounds.ts` | 工具分組、手機工具抽屜、等比例顯示及選取框 |
| `src/assets/manifest.ts`、`src/assets/workshop/` | 全量新美術與純視覺尺寸資料 |
| `src/assets/__fixtures__/pre-workshop.json`、相容性／畫布／面板／儲存測試 | 凍結舊版資料與行為驗證 |
| `e2e/*.ts` | 保留既有斷言，補三尺寸、真實拖曳及全方向比例測試 |

原美術保留在原資料夾；執行時 manifest 已全部切換新美術。缺失素材的 placeholder 保留原有回退用途。

## 驗證

| 檢查 | 結果 |
| --- | --- |
| `npm test` | 17 個檔案、141 項通過（原基準 126 項） |
| `npm run build` | TypeScript 與正式建置成功 |
| `npm run e2e` | Chromium 10 項通過 |
| `git diff --check` | 通過 |
| 舊版 JSON、同一操作序列 | 匯出資料、完整可行走格及路徑雜湊等價；復原／重做還原 |
| 真實指標拖曳 | 位移吸附半格、collision 不變、一次復原回到完整原資料 |
| 四方向比例 | 瀏覽器逐張解碼 32 張 PNG，原始長寬比等於繪製長寬比，各家族高度一致 |
| 資料安全 | 無效匯入不替換現況、匯入確認、儲存失敗保留資料與重試、既有備援讀取測試通過 |
| 1440×900、768×1024、390×844 | 舊 JSON 往返、編輯、旋轉、復原／重做、抽屜及無橫向／整頁縱向溢出通過 |
| 原有 100×100 格／500 物件測試 | 20 次採樣皆低於 250 ms，最高約 88.9 ms；此為本機 Chromium 測試值 |
| 美術 QA | 56 張 PNG 完整，物件透明、地形不透明、方向各異、原比例／像素格／尺寸檢查通過 |

56 張新素材共 **1,198,353 bytes**，原 56 張為 **21,725,274 bytes**，減少約 **94.5%**。最大新圖為房間 508,858 bytes；其餘均小於 35 KB。這是來源素材總量，包含 8 張與 0 度方向相同的基底圖，並非瀏覽器網路傳輸量。

最新測試摘要：[final-verification.json](../artifacts/workshop/final-verification.json)。

## 畫面與美術證據

- [三尺寸前後對照](../artifacts/workshop/comparison.html)：相同預設室內布局；舊版全頁截圖較高，是原本面板撐高頁面的結果。
- 新版：[桌機](../artifacts/workshop/after/desktop.png)、[平板](../artifacts/workshop/after/tablet.png)、[手機](../artifacts/workshop/after/mobile.png)。
- [全部 32 方向](../artifacts/workshop/art-directional/directional-native-contact.png)、[同地面家具比例](../artifacts/workshop/art-directional/furniture-scale-comparison.png)。
- [環境素材](../artifacts/workshop/art-environment/contact-sheet.png)、[地形拼接](../artifacts/workshop/art-environment/tiles-3x3.png)。
- [方向生成與 QA](../artifacts/workshop/art-directional/README.md)、[環境生成與 QA](../artifacts/workshop/art-environment/ACCEPTANCE.md)：保存提示、來源、正規化腳本與雜湊。美術由內建 imagegen 生成，再進行裁切、等比縮放及 PNG 壓縮。

## 備份與驗證邊界

外部備份目錄：`C:\Users\User\.agents\institution\archive\backups\ai-town-workshop-20261013-204801-617`。`before.zip` 為修改前；`phase-2-interface.zip` 為介面及比例整合檢查點；`phase-3-complete.zip` 為最終程式、素材與測試快照。還原前應先保留目前工作目錄，避免覆蓋後續修改。專案 JSON 另保存在 `artifacts/workshop/before/project.json`；沒有讀寫使用者既有瀏覽器資料庫。

本輪是本機 Chromium 瀏覽器及手機尺寸模擬，**未以實體手機驗證**。既有預設場景的 4 項不可達警告保留，沒有為了清空警告移動物件或更改碰撞。正式建置仍有既有的 JavaScript chunk 超過 500 kB 警告（本輪約 653.5 kB）；沒有為此升級框架或改造核心。

啟動方式與原本 `http://localhost:5173` 不變。本輪未新增啟動時自動讀回上次專案等早期文件中的未完成功能。
