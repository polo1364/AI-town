# 晨光小鎮第五輪：全畫面平滑插畫改版紀錄

## 共通契約

- `town-*` 美術以顯示尺寸 4 倍輸出，Konva 平滑縮放；舊 cafe/workshop 範例保留 pixel 渲染旗標。
- 居民走路圖集 4 欄 × 4 列，每格 192×288、總尺寸 768×1152；站姿 768×288；肖像 192×288。方向與影格順序不變。
- 去背保留柔和 alpha，使用 premultiplied alpha 與 Lanczos 重採樣，並去除透明色邊。
- scene schemaVersion 維持 1；居民模擬演算法不變。置換舊圖先備份至 `artifacts/art-upgrade/round5-before/`。

## S 批次：平滑渲染、地形與橋

- 新增 per-asset `rendering: 'smooth' | 'pixel'`；town 素材平滑，舊 cafe/workshop 素材像素顯示。Konva DPR 上限 4。
- 地形改為合併格網邊界並以平滑曲線填色；地形資料與碰撞仍以原格子為準。五款地面材質由 2× 升至 4×，新增木橋 `town-bridge`。
- 平滑正規化與 QA 工具新增於 `artifacts/town/smooth/`；5 款地形與橋均 pass。

## H 批次：戶外素材

- 完成 6 間房屋與 13 件戶外道具，共 19 件 4× 插畫素材。PNG 視覺尺寸依既有 scale-targets 乘 4；manifest 占格、錨點、碰撞與視覺框不變。
- 新素材：`town-cafe`, `town-market`, `town-library`, `town-florist`, `town-home-hill`, `town-home-river`, `town-tree`, `town-shrub`, `town-flowerbed`, `town-bench`, `town-fountain`, `town-fence`, `town-market-stall`, `town-street-lamp`, `town-mailbox`, `town-signpost`, `town-crates`, `town-garden-bed`, `town-patio-table`。

## F 批次：室內家具

- 完成 21 件室內家具 4× 重繪：`town-bed`, `town-bookcase`, `town-cafe-chair`, `town-coffee-counter`, `town-coffee-machine`, `town-couch`, `town-dining-table`, `town-easel`, `town-flower-workbench`, `town-grocery-shelf`, `town-kitchen`, `town-pastry-case`, `town-pendant`, `town-reading-desk`, `town-room-plant`, `town-round-rug`, `town-rug`, `town-sideboard`, `town-stool`, `town-wall-art`, `town-window`。
- `town-round-rug` 調整為 85×85 px（約 2 m 圓毯），占格同步改為 8×8；其他素材的占格、碰撞、錨點與視覺框依比例檢查更新。六間室內畫面及 21 件 4× 裁切存於 `artifacts/art-upgrade/round5/F-*`。

## R 批次：六位居民

- 重繪 an、chen、lin、mu、xia、yu 的走路圖集、站姿圖集及肖像，共 18 張 PNG。圖集尺寸符合契約，肖像 `scale-targets.json` 為 4×。
- 六位角色接觸表及 4× 圖集裁切存於 `artifacts/art-upgrade/round5/R-*`；manifest 未變。

## V 批次：全畫面總驗收

### 修正與視覺證據

- `src/canvas/TerrainLayer.tsx`：河心水光原使用 `setAttr('lineDash', ...)`，實際渲染成連續白線。改用 Konva Context `setLineDash`；production 重建及重截後確認顯示短段虛線，橋、河岸與水面輪廓正常。
- `artifacts/art-upgrade/round5/capture-V.mjs` 產生 DPR 1/2 下的小鎮三段縮放、六間室內與編輯器截圖；另有 DPR 4 的桌機、手機、河橋與居民截圖。已讀取檢查小鎮桌機、DPR 2 zoom 3、咖啡館室內、編輯器與河橋 4× 裁切。
- `artifacts/art-upgrade/round5/comparison.html` 提供 Round 4/5 同場景並排對照。
- 尚未逐張人工檢視每一張 DPR/縮放組合及其所有 4× 裁切；手機為 Playwright 390×844 模擬，未做實體手機檢查。

### 素材 QA 核對表

| 類別 | 完成素材 | 結果 |
|---|---|---|
| 地形與橋 | `town-grass`, `town-path`, `town-water`, `town-room-floor`, `town-room-wall`, `town-bridge` | 6 pass |
| 戶外房屋 | `town-cafe`, `town-market`, `town-library`, `town-florist`, `town-home-river`, `town-home-hill` | 6 pass |
| 戶外道具 | `town-tree`, `town-shrub`, `town-flowerbed`, `town-bench`, `town-fountain`, `town-fence`, `town-market-stall`, `town-street-lamp`, `town-mailbox`, `town-signpost`, `town-crates`, `town-garden-bed`, `town-patio-table` | 13 pass |
| 室內家具 | `town-bed`, `town-bookcase`, `town-cafe-chair`, `town-coffee-counter`, `town-coffee-machine`, `town-couch`, `town-dining-table`, `town-easel`, `town-flower-workbench`, `town-grocery-shelf`, `town-kitchen`, `town-pastry-case`, `town-pendant`, `town-reading-desk`, `town-room-plant`, `town-round-rug`, `town-rug`, `town-sideboard`, `town-stool`, `town-wall-art`, `town-window` | 21 pass |
| 居民 | `npc-{an,chen,lin,mu,xia,yu}`, `idle-{an,chen,lin,mu,xia,yu}` 與 6 張 `npc-*` 肖像 | 18 pass |
| 總計 | 46 件 town 素材 + 18 張居民素材 | smooth QA 64 pass、0 pending、0 fail |

V 未更改 manifest 欄位、圖片尺寸、素材 ID、占格、錨點或碰撞設定；唯一程式修正為水光虛線 API。`python artifacts/town/scale_qa.py` 為 52 checked、0 pending。

### 效能比較

| 基準 | FPS | p95 | heap | 比較 |
|---|---:|---:|---:|---|
| Round 4 (`round4-final-benchmark.json`) | 61 | 16.7–16.8 ms | 31.6 MB | 基準 |
| Round 5 V (`round5-V.json`, production preview、4×、180 秒) | 61 | 16.7–16.8 ms | 23.4 MB | heap 0.74×，FPS/frame time 持平 |

六個 30 秒採樣點皆為 61 FPS，heap 23.4 MB，console errors/warnings 為 0；最大 long task 222 ms。門檻為 FPS ≥55、heap ≤47.4 MB，通過。

### 驗證結果

- `npm test`：24 檔、197/197 通過。
- `npx tsc -b`：通過。
- `npx oxlint`：通過。
- `npx playwright test`（預設 5 workers）：23/23 通過。
- `npx playwright test --workers=1`：23/23 通過。
- `python artifacts/town/scale_qa.py`：52 checked、0 pending。
- `python artifacts/town/smooth/smooth_qa.py`：64 pass、0 pending redraw、0 fail。
- `python artifacts/town/smooth/preview_qa.py`：46 件 town 4× 素材與 6 張居民圖集檢查通過。
- `npm run build`：通過；715.99 kB JS chunk 仍高於 Vite 500 kB 建議值。
- `git diff --check`：通過；Git 顯示工作樹 LF 文字檔未來可能轉 CRLF 的提醒。

### 未驗證項與風險

- 自動 smooth QA 檢查 alpha、色彩分布與尺寸，不是完整的逐像素視覺證明。已抽查居民接觸表、實際角色卡片與居民裁切，未逐格人工審核全部 16 個走路影格。
- DPR 1/2 各縮放截圖、六間室內與編輯器截圖已產生，尚未全部逐張人工檢視；Round 4/5 對照圖的 viewport 取自各輪既有截圖，非完全一致的相機參數。
- 尚未在實體手機、不同 GPU/瀏覽器或高 DPI 外接螢幕驗證。
