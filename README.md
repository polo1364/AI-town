# 晨光小鎮：獨立生活模擬與地圖工坊

**直接在網頁上玩：<https://polo1364.github.io/AI-town/>**（想讓居民用 AI 思考與聊天，在右上角「AI 設定」貼上自己的 Claude API 金鑰；金鑰只存在你自己的瀏覽器裡。）

預設入口現在是「晨光小鎮」：一座可觀看居民日常的小鎮，包含六棟可進入的房屋、各自的室內擺設，以及六位會工作、採買、訪店、休息和夜間回家的居民。右上角「佈置小鎮」可切回原有地圖編輯器。

- [完整交付與相容性說明](docs/living-town.md)
- [居民步態與高 DPI 顯示](docs/resident-walking.md)及[動態預覽](artifacts/town/walking/preview.html)
- [前一階段小鎮與室內畫面集](artifacts/town/preview.html)
- [第一階段工坊重製報告](docs/workshop-remaster.md)與[原咖啡館同場景前後對照](artifacts/workshop/comparison.html)

## 本機啟動

```powershell
npm install
npm run dev
```

開啟 Vite 印出的網址，預設顯示晨光小鎮。在相同網址加入 `?example=cafe`，可開啟原本的雙場景咖啡館範例，供舊版相容性檢查。

點地圖上的房屋可進入室內；點居民或「居民簿」可跟隨居民跨場景活動。時間提供暫停、繼續及 1×／2×／4× 速度。「佈置小鎮」沿用素材庫、地形繪製、物件編輯、旋轉、復原／重做、JSON 匯入匯出及本機自動儲存。

居民使用本機規則與路徑搜尋，沒有串接 LLM 或後端。模擬時間與居民狀態只存在本次工作階段；重新整理會重新開始。啟動時仍不會自動讀回上次專案，因此需要跨工作階段保留編輯成果時，請使用 JSON 匯出／匯入。

## 驗證指令

```powershell
npm test
npm run build
npx playwright install chromium
npm run e2e
```

測試涵蓋舊專案行為、匯入匯出與儲存失敗重試、居民路徑與日夜作息、房屋入口、真實點擊居民、三種視窗尺寸，以及原有 100×100 格／500 物件 Chromium 效能情境。另有走路影格、停止站姿、暫停及 1×／3× 螢幕像素密度檢查。手機驗證使用瀏覽器尺寸模擬，未以實體手機驗證。最新結果見[居民步態與顯示驗證](docs/resident-walking.md)，前一階段結果保留於[小鎮交付文件](docs/living-town.md)。

## 專案 JSON 與相容性

資料仍使用 `schemaVersion: 1`、24 px 格子及整數半格座標；原有素材 ID、占格、錨點、碰撞、入口引用與 IndexedDB 名稱／結構保持相容。每個場景保存地形、物件、出生點及入口。

場景驗證已由「恰好一個室外＋一個室內」放寬為「一個室外＋一個以上室內」。舊版雙場景 JSON 可由新版讀取；新版晨光小鎮包含七個場景，**舊版僅接受兩個場景的編輯器無法讀取這類新專案**。無效資料仍會在替換、儲存或匯出前被拒絕。

## 美術替換契約

`src/assets/manifest.ts` 是單一素材入口。替換既有美術時，保留素材的 `id`、`category`、`sizeInHalfGrid`、`anchor` 與 `defaultCollision` 意義；不要重用既有 ID 表示不同物件。新增素材使用新的穩定 ID。缺失素材保留明確 placeholder 與驗證提示。

`visualSizeByRotation` 與 `visualAlignment` 僅控制等比例顯示及選取範圍，不序列化進專案，也不改變碰撞、導航或拖曳錨點。像素素材以等比縮放、透明補邊及共同地面基準維持人物、家具與房屋比例。

晨光小鎮 `town-*` 美術使用平滑手繪插畫風，PNG 輸出為顯示尺寸 4 倍並以高品質重採樣，透明物件保留柔和 alpha 與乾淨去色邊；Konva 平滑繪製。`cafe` 與 `workshop` 舊素材仍使用 pixel 渲染旗標。素材比例與裁切以 alpha 範圍／圖集實際尺寸量測，地形繪製仍逐格編輯，平滑外觀不改變碰撞資料。

## 網頁版（GitHub Pages）

推到 `main` 後，`.github/workflows/pages.yml` 會自動打包並發布到 <https://polo1364.github.io/AI-town/>。

- 網頁版沒有伺服器：誰想讓居民用 AI，就在右上角貼自己的金鑰。金鑰只存在那個人的瀏覽器（localStorage），由瀏覽器直接連到 Anthropic，別人看不到，也不會花到別人的額度。
- 沒貼金鑰也能玩，居民用內建台詞與固定作息。
- 注意：同一個 `polo1364.github.io` 網域下的其他 GitHub Pages 網頁也讀得到這個瀏覽器存的資料，所以請用專門給小鎮、在 Anthropic Console 設好花費上限的金鑰。

## 放到網路上，用你的金鑰給大家玩（Render）

專案附了 Render 的一鍵部署設定 `render.yaml`：

1. 打開 <https://render.com/deploy?repo=https://github.com/polo1364/AI-town>，用 GitHub 帳號登入 Render。
2. 在表單裡填兩個值（只填在 Render 上，不要貼到任何對話或程式碼裡）：
   - `ANTHROPIC_API_KEY`：Claude API 金鑰。建議在 Anthropic Console 另開一個工作區和金鑰給小鎮，並設定每月花費上限。
   - `TOWN_ADMIN_PASSWORD`：自己訂的管理密碼。
3. 按 Deploy，等幾分鐘就會拿到 `https://….onrender.com` 的網址。

線上版和本機版的差別：

- 金鑰只認主機的環境變數，網頁上不能貼或清除；右上角「AI 設定」大家都能看，輸入管理密碼後才能改模型與花費上限。
- 每位訪客每 10 分鐘最多讓居民用 40 次 AI（`TOWN_VISITOR_LIMIT`），全部訪客加起來對話每分鐘 10 次、思考每分鐘 20 次；超過就先用內建台詞。
- 花費上限預設 5 美金（`TOWN_BUDGET_USD`）。免費方案的主機閒置會休眠、重新部署會清空檔案，估算的花費會跟著歸零，所以真正的保險是 Console 的花費上限。
- 每位訪客玩的是存在自己瀏覽器裡的小鎮，彼此不會互相影響。

自己在電腦上試跑線上版：`npm run build` 之後執行 `npm start`（預設 http://localhost:8080）。
