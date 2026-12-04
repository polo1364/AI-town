# 晨光小鎮美術比例升級紀錄

比例唯一依據：室外 21.176 px/m、室內 42.353 px/m；地面深度乘 0.5，不另加誇張係數，量測允差 ±10%。PNG 為顯示尺寸 2 倍，使用 nearest-neighbor。

## 批次 A：六棟室外建築

此節整份重寫自目前 scale-targets 登記與正式 PNG alpha 量測。

| ID | 狀態 | 目標框 (px) | 實測 alpha 框 (px) | QA |
|---|---|---:|---:|---|
| `town-cafe` | 完成 | 130 × 203 | 128 × 201 | 通過 |
| `town-market` | 完成 | 185 × 192 | 183 × 190 | 通過 |
| `town-library` | 完成 | 166 × 140 | 164 × 133 | 通過 |
| `town-florist` | 完成 | 165 × 89 | 170 × 92 | 通過 |
| `town-home-river` | 完成 | 172 × 114 | 170 × 112 | 通過 |
| `town-home-hill` | 完成 | 148 × 134 | 148 × 134 | 通過 |

## 批次 B：室外道具

| ID | 狀態 | 目標框 (px) | 實測 alpha 框 (px) | QA |
|---|---|---:|---:|---|
| `town-tree` | 完成 | 127 × 159 | 127 × 158 | 通過 |
| `town-shrub` | 完成 | 47 × 29 | 47 × 27 | 通過 |
| `town-flowerbed` | 完成 | 72 × 22 | 71 × 22 | 通過 |
| `town-bench` | 完成 | 34 × 19 | 33 × 19 | 通過 |
| `town-fountain` | 完成 | 74 × 62 | 74 × 62 | 通過 |
| `town-fence` | 完成 | 64 × 21 | 63 × 21 | 通過 |
| `town-market-stall` | 完成 | 57 × 72 | 57 × 67 | 通過 |
| `town-street-lamp` | 完成 | 21 × 83 | 21 × 82 | 通過 |
| `town-mailbox` | 完成 | 11 × 25 | 11 × 25 | 通過 |
| `town-signpost` | 完成 | 17 × 49 | 17 × 45 | 通過 |
| `town-crates` | 完成 | 25 × 24 | 25 × 24 | 通過 |
| `town-garden-bed` | 完成 | 51 × 26 | 49 × 26 | 通過 |
| `town-patio-table` | 完成 | 44 × 64 | 43 × 63 | 通過 |

## 批次 C：21 件室內家具

以室內居民 72 px、42.353 px/m 登記。地毯深度使用 ×0.5 投影；目標框及實測框逐件由登記檔和正式 PNG alpha 核對。

| ID | 狀態 | 目標框 (px) | 實測 alpha 框 (px) | QA |
|---|---|---:|---:|---|
| `town-bed` | 完成 | 61 × 65 | 61 × 65 | 通過 |
| `town-kitchen` | 完成 | 97 × 51 | 97 × 51 | 通過 |
| `town-dining-table` | 完成 | 61 × 49 | 61 × 49 | 通過 |
| `town-stool` | 完成 | 28 × 32 | 28 × 32 | 通過 |
| `town-flower-workbench` | 完成 | 60 × 53 | 60 × 53 | 通過 |
| `town-grocery-shelf` | 完成 | 65 × 95 | 65 × 95 | 通過 |
| `town-reading-desk` | 完成 | 52 × 47 | 52 × 47 | 通過 |
| `town-bookcase` | 完成 | 55 × 96 | 55 × 96 | 通過 |
| `town-couch` | 完成 | 76 × 43 | 76 × 43 | 通過 |
| `town-easel` | 完成 | 40 × 85 | 40 × 85 | 通過 |
| `town-coffee-counter` | 完成 | 231 × 56 | 231 × 56 | 通過 |
| `town-coffee-machine` | 完成 | 17 × 29 | 17 × 29 | 通過 |
| `town-pastry-case` | 完成 | 40 × 50 | 40 × 50 | 通過 |
| `town-sideboard` | 完成 | 57 × 48 | 57 × 48 | 通過 |
| `town-cafe-chair` | 完成 | 24 × 46 | 24 × 46 | 通過 |
| `town-window` | 完成 | 44 × 51 | 44 × 51 | 通過 |
| `town-rug` | 完成 | 72 × 50 | 72 × 50 | 通過 |
| `town-round-rug` | 完成 | 31 × 32 | 31 × 32 | 通過 |
| `town-pendant` | 完成 | 24 × 38 | 24 × 38 | 通過 |
| `town-wall-art` | 完成 | 36 × 38 | 36 × 38 | 通過 |
| `town-room-plant` | 完成 | 56 × 70 | 56 × 70 | 通過 |

### C 批次 manifest 變更前後

| ID | 類別 | 可視尺寸前 → 後 (px) | PNG 前 → 後 (px) | sizeInHalfGrid 前 → 後 | anchor / defaultCollision |
|---|---|---:|---:|---:|---|
| `town-bed` | furniture | 120×132 → 61×65 | 240×264 → 122×130 | 10×11 → 6×6 | anchor (0,0) 保留；solid[0,9,10,2] → solid[0,4,6,2] |
| `town-kitchen` | furniture | 144×108 → 97×51 | 288×216 → 194×102 | 12×9 → 9×5 | anchor (0,0) 保留；solid[0,7,12,2] → solid[0,3,9,2] |
| `town-dining-table` | furniture | 96×84 → 61×49 | 192×168 → 122×98 | 8×7 → 6×5 | anchor (0,0) 保留；solid[0,5,8,2] → solid[0,3,6,2] |
| `town-stool` | furniture | 48×60 → 28×32 | 96×120 → 56×64 | 4×5 → 3×3 | anchor (0,0) 保留；solid[0,3,4,2] → solid[0,1,3,2] |
| `town-flower-workbench` | furniture | 144×96 → 60×53 | 288×192 → 120×106 | 12×8 → 5×5 | anchor (0,0) 保留；solid[0,6,12,2] → solid[0,3,5,2] |
| `town-grocery-shelf` | furniture | 144×132 → 65×95 | 288×264 → 130×190 | 12×11 → 6×8 | anchor (0,0) 保留；solid[0,9,12,2] → solid[0,6,6,2] |
| `town-reading-desk` | furniture | 108×96 → 52×47 | 216×192 → 104×94 | 9×8 → 5×4 | anchor (0,0) 保留；solid[0,6,9,2] → solid[0,2,5,2] |
| `town-bookcase` | furniture | 108×144 → 55×96 | 216×288 → 110×192 | 9×12 → 5×8 | anchor (0,0) 保留；solid[0,10,9,2] → solid[0,6,5,2] |
| `town-couch` | furniture | 144×96 → 76×43 | 288×192 → 152×86 | 12×8 → 7×4 | anchor (0,0) 保留；solid[0,6,12,2] → solid[0,2,7,2] |
| `town-easel` | furniture | 72×108 → 40×85 | 144×216 → 80×170 | 6×9 → 4×8 | anchor (0,0) 保留；solid[0,7,6,2] → solid[0,6,4,2] |
| `town-coffee-counter` | furniture | 192×84 → 231×56 | 384×168 → 462×112 | 16×7 → 20×5 | anchor (0,0) 保留；solid[0,5,16,2] → solid[0,3,20,2] |
| `town-coffee-machine` | furniture | 96×84 → 17×29 | 192×168 → 34×58 | 8×7 → 2×3 | anchor (0,0) 保留；solid[0,5,8,2] → solid[0,1,2,2] |
| `town-pastry-case` | furniture | 120×84 → 40×50 | 240×168 → 80×100 | 10×7 → 4×5 | anchor (0,0) 保留；solid[0,5,10,2] → solid[0,3,4,2] |
| `town-sideboard` | furniture | 120×84 → 57×48 | 240×168 → 114×96 | 10×7 → 5×4 | anchor (0,0) 保留；solid[0,5,10,2] → solid[0,2,5,2] |
| `town-cafe-chair` | furniture | 48×60 → 24×46 | 96×120 → 48×92 | 4×5 → 2×4 | anchor (0,0) 保留；solid[0,3,4,2] → solid[0,2,2,2] |
| `town-window` | decor | 96×72 → 44×51 | 192×144 → 88×102 | 8×6 → 8×6 | anchor (0,0) 保留；無碰撞保留 |
| `town-rug` | decor | 144×96 → 72×50 | 288×192 → 144×100 | 12×8 → 12×8 | anchor (0,0) 保留；無碰撞保留 |
| `town-round-rug` | decor | 108×72 → 31×32 | 216×144 → 62×64 | 9×6 → 9×6 | anchor (0,0) 保留；無碰撞保留 |
| `town-pendant` | decor | 48×72 → 24×38 | 96×144 → 48×76 | 4×6 → 4×6 | anchor (0,0) 保留；無碰撞保留 |
| `town-wall-art` | decor | 72×60 → 36×38 | 144×120 → 72×76 | 6×5 → 6×5 | anchor (0,0) 保留；無碰撞保留 |
| `town-room-plant` | decor | 60×72 → 56×70 | 120×144 → 112×140 | 5×6 → 5×6 | anchor (0,0) 保留；solid(5×6) 保留 |

ID、category、anchor 與 schemaVersion 1 保留。家具碰撞 footprint 改為整數 half-grid 並向上取整，防止小數列造成 walk grid 寫入錯誤；實際繪圖尺寸記於 visualSizeByRotation。六件牆掛/地面裝飾 footprint 保留；盆栽碰撞維持 solid(5×6)。src/domain/townProject.ts 未改，現有居民路線與導航測試通過。

### 生成、正規化與風格檢視

21 件逐件使用內建 image_gen 產生原創圖。提示、來源及尺寸紀錄：artifacts/town/art-interior/round3-c-generation.json；來源 PNG：round3-c-sources/。

normalize-round3-c.py 沿用 alpha >16 裁切、nearest-neighbor 正規化、底線對齊與 2 倍輸出；round3-c-asset-qa.json 保存輸入/輸出尺寸、透明像素與 SHA-256。生成圖有半透明邊緣，normalize 保留來源 alpha；未宣稱二值透明。

比例圖：[C-scale.png](../artifacts/art-upgrade/round3/C-scale.png)。六個 Chromium 室內畫面：[C-interiors.png](../artifacts/art-upgrade/round3/C-interiors.png)；原截圖位於 artifacts/art-upgrade/round3/C-interiors/。接觸表目視確認物件完整、正面三分之四視角、可見頂面、水平底線及無烘焙背景。

town 素材內未找到本批物件的 directions/ 版本，無方向圖需同步。

### 驗證指令與結果

- npm test：通過，23 個測試檔、193 項。
- npx tsc -b：通過。
- npx oxlint：通過，0 warning。
- npx playwright test --workers=1：通過，23 項 Chromium 測試；桌機、平板、手機及六間室內皆完成。
- python artifacts/town/scale_qa.py：通過，40 件已完成；另有 11 件批次外素材維持 pending。
- python artifacts/town/art-interior/normalize.py：通過，19 張（含 6 位居民）。
- python artifacts/town/art-interior/normalize-refinements.py：通過，8 張，17 張舊圖 hash 維持不變；guard 依 A/B/C 已備份替換名單更新。
- python artifacts/town/art-interior/normalize-round3-c.py：通過，21 件均為 2 倍 nearest-neighbor 格線。
- git diff --check：通過。
- UTF-8 無 BOM 寫入；以 Python 重新讀取確認中文與章節文字。

### 批次外 pending 素材

`npc-an`, `npc-chen`, `npc-lin`, `npc-mu`, `npc-xia`, `npc-yu`

### 未驗證項目

尚未以實體裝置檢查畫面。Playwright 覆蓋 Chromium 桌機、平板及手機 viewport。PNG 保留半透明來源邊緣；目視未見烘焙底色，但未對所有 alpha=0 像素的 RGB 值作清零處理。

## 批次 D：地形與水面動態

### 素材核對與比例 QA

五種地形維持 24×24 顯示框、48×48 PNG；戶外 tile 目標依 21.176 px/m，室內 tile 依 42.353 px/m，均在 ±10% 允差內。最終 PNG 是不透明、邊到邊紋理，量測框以 alpha ≥8 計算。

| ID | 狀態 | 真實尺寸 / 比例 | 目標框 (px) | 實測框 (px) | PNG | QA |
|---|---|---|---:|---:|---:|---|
| `town-grass` | 完成 | 1.13×1.13 m / 戶外 | 24×24 | 24×24 | 48×48 | 通過 |
| `town-path` | 完成 | 1.13×1.13 m / 戶外 | 24×24 | 24×24 | 48×48 | 通過 |
| `town-water` | 完成 | 1.13×1.13 m / 戶外 | 24×24 | 24×24 | 48×48 | 通過 |
| `town-room-floor` | 完成 | 0.57×0.57 m / 室內 | 24×24 | 24×24 | 48×48 | 通過 |
| `town-room-wall` | 完成 | 0.57×0.57 m / 室內 | 24×24 | 24×24 | 48×48 | 通過 |

### Manifest 變更前後

本批未調整 manifest 幾何或語意；五個 ID 的類別及格線資料前後一致。舊圖與新圖均為 48×48 PNG。

| ID | category 前→後 | sizeInHalfGrid 前→後 | visualSize 前→後 | anchor 前→後 | defaultCollision 前→後 |
|---|---|---:|---:|---|---|
| `town-grass` | terrain→terrain | 2×2→2×2 | 24×24→24×24 | (0,0)→(0,0) | []→[] |
| `town-path` | terrain→terrain | 2×2→2×2 | 24×24→24×24 | (0,0)→(0,0) | []→[] |
| `town-water` | terrain→terrain | 2×2→2×2 | 24×24→24×24 | (0,0)→(0,0) | []→[] |
| `town-room-floor` | terrain→terrain | 2×2→2×2 | 24×24→24×24 | (0,0)→(0,0) | []→[] |
| `town-room-wall` | terrain→terrain | 2×2→2×2 | 24×24→24×24 | (0,0)→(0,0) | []→[] |

五筆 `scale-targets.json` 狀態由 pending 改為 complete；框尺寸不變。沒有新增 manifest ID，也未修改 `schemaVersion: 1`、`src/domain/townProject.ts` 或居民路徑邏輯。

### 生成、正規化與水面動畫

五張紋理與兩張水面影格、三張變化磚分別由內建 image_gen 生成，套用現有 `normalize.py` 以最近鄰縮至 24×24 再放大為 48×48。image_gen 未能穩定產生週期邊界，因此正規化器只在紋理最外側四個顯示像素做對邊平均與漸層接邊；preview QA 逐像素核對上下及左右邊界相等。這項接邊不改變紋理主體，並保留原始生成圖於 `generation-input/`。

`town-grass-variant-1.png`、`town-path-variant-1.png`、`town-room-floor-variant-1.png` 由格座標與素材 ID 的穩定雜湊選擇；水面三影格（基礎圖及 `town-water-frame-1/2.png`）同樣按座標錯開相位。每 600 ms 切換影格，直接更新專用 water layer 的 Konva image 並一次 batchDraw；React 樹及靜態地形不會跟著逐格重繪。為保持 Konva 總層數為 5，建築標籤合併到既有主繪製層，標籤仍在物件及居民上方。`TownCanvas` 的 fit effect 仍保留 `scene.id` 依賴。

### 比例圖與平鋪圖

- [D-scale.png](../artifacts/art-upgrade/round3/D-scale.png)：居民剪影、公尺尺標及五種紋理依戶外／室內比例並排；全圖均勻放大 4×方便檢視。戶外居民 36 px、室外 1 m 為 21.2 px，地面深度 10.6 px；室內居民 72 px、室內 1 m 為 42.4 px。
- [D-tiles.png](../artifacts/art-upgrade/round3/D-tiles.png)：五種紋理各自以穩定變化磚選擇組成 3×3 平鋪檢查圖。已目視檢查材質、接邊與像素群組。
- [D-town.png](../artifacts/art-upgrade/round3/D-town.png)：Playwright Chromium 桌機小鎮截圖，包含新草地、石路與動態溪面。
- 五種正式 tile 的水平及垂直邊界均通過逐像素循環檢查；瀏覽器讀取水面節點亦觀察到三張不同影格。

### 驗證指令與實際結果

- `npm test`：通過，23 個測試檔、193 項測試。
- `npx tsc -b`：通過。
- `npx oxlint`：通過，0 warning。
- `npx playwright test --workers=1`：通過，23 項 Chromium 測試；涵蓋桌機、平板、手機、小鎮、居民行走及室內流程。
- `python artifacts/town/art-exterior/normalize.py town-grass town-path town-water town-room-floor town-room-wall town-water-frame-1 town-water-frame-2`：通過，26 筆正式圖 QA；包含本批 5 種 tile 及 2 張水面影格。
- `python artifacts/town/art-exterior/normalize.py town-grass-variant-1 town-path-variant-1 town-room-floor-variant-1`：通過，29 筆總圖 QA；另含 3 張座標變化磚。
- `python artifacts/town/art-exterior/preview_qa.py`：通過，29 張 PNG 尺寸、hash、透明／不透明狀態及循環邊界檢查。
- `python artifacts/town/scale_qa.py town-grass town-path town-water town-room-floor town-room-wall`：通過，5 件已檢查；比例表內另 6 位居民仍為批次外 pending。
- `python artifacts/town/round3_d_evidence.py`：產出 D-scale.png。
- `artifacts/art-upgrade/benchmark.mjs`：4×、每次 180 秒，執行兩次；無 browser error/warning，Konva canvas layer 數為 5。前次 baseline 六個 30 秒 FPS 樣本均為 61，p95 約 16.7–16.8 ms，heap 77.6 MB，long task 7 次、最高 240 ms。D 批兩次樣本都呈現間歇性波動：FPS 於第 30/90/180 秒分別為 10/14/12 與 9/10/10，其餘樣本為 61；D 最終 run heap 51 MB、long task 613 次、最高 298 ms。水層 8 秒剖析只記到 14 次 draw、合計 4.2 ms（單次最高 0.5 ms）；30 秒同鐘 A/B 在停用 water layer batchDraw 時取得 726 次 requestAnimationFrame callbacks、p95 183.2 ms，正常時 709 次、p95 183.3 ms。該診斷沒有顯示波動由水層繪製造成，但整體 4× FPS 未達 baseline 穩定度，根因仍未能由本批資料確認；量測記錄保存在 `artifacts/art-upgrade/benchmark-after.json`。

### 未驗證項目與備份

未在實體裝置檢查畫面。現有五種 tile 的 manifest 幾何、居民路徑、資料 schema 均維持原值；舊版五張正式 PNG 備份於 `artifacts/art-upgrade/round3-before/`。整體 4× benchmark 間歇低 FPS 的根因尚未確認，水層 A/B 則顯示停用水層 redraw 未改善量測結果。

## 批次 E：六位居民

六位居民 id、名字、職業及 routine 保留：Lin／咖啡師、Yu／花藝師、Chen／市集店員、An／圖書員、Mu／畫家、Xia／居民。walk atlas 列序為 down / left / right / up，欄序為 contact A / passing A / contact B / passing B；idle 列序為 down / left / right / up。每格皆為 96×144 PNG，顯示框 48×72；所有走路和站姿格腳底基準 y=141。輸出由 `artifacts/town/walking/round3-e/normalize.py` 等比裁切、nearest-neighbor 縮放和底部對齊，不鏡射或程式補畫姿勢。

### 素材核對表

walk／idle 目標為每格 PNG 96×144（48×72 顯示框）；表中 alpha 範圍為 PNG 格像素，寬高分別列出。肖像的成人高度依室內 42.353 px/m、真實高 1.7 m；各肖像 alpha 目標框依各自自然剪影登記，PNG 96×144，容差 ±10%。

| ID | 狀態 | 目標框 | 實測 alpha 框 | QA |
|---|---|---:|---:|---|
| `npc-lin` 肖像 | 完成 | 16×69 px | 16.5×69 px | 通過 |
| `npc-lin-walk` | 完成 | cell 96×144 | 43–67×126–138；y=141 | 格線／比例通過 |
| `idle-lin` | 完成 | cell 96×144 | 45–47×137–138；y=141 | 格線／站姿通過 |
| `npc-yu` 肖像 | 完成 | 21×69 px | 21×69 px | 通過 |
| `npc-yu-walk` | 完成 | cell 96×144 | 49–76×129–138；y=141 | 格線／比例通過 |
| `idle-yu` | 完成 | cell 96×144 | 43–48×136–138；y=141 | 格線／站姿通過 |
| `npc-chen` 肖像 | 完成 | 24×69 px | 24.5×69 px | 通過 |
| `npc-chen-walk` | 完成 | cell 96×144 | 48–72×130–138；y=141 | 格線／比例通過 |
| `idle-chen` | 完成 | cell 96×144 | 32–50×137–138；y=141 | 格線／站姿通過 |
| `npc-an` 肖像 | 完成 | 20×69 px | 20×69 px | 通過 |
| `npc-an-walk` | 完成 | cell 96×144 | 52–74×134–138；y=141 | 格線／比例通過 |
| `idle-an` | 完成 | cell 96×144 | 38–45×137–138；y=141 | 格線／站姿通過 |
| `npc-mu` 肖像 | 完成 | 22×69 px | 22×69 px | 通過 |
| `npc-mu-walk` | 完成 | cell 96×144 | 48–75×128–138；y=141 | 格線／比例通過 |
| `idle-mu` | 完成 | cell 96×144 | 34–49×137–138；y=141 | 格線／站姿通過 |
| `npc-xia` 肖像 | 完成 | 20×69 px | 20.5×69 px | 通過 |
| `npc-xia-walk` | 完成 | cell 96×144 | 44–69×126–138；y=141 | 格線／比例通過 |
| `idle-xia` | 完成 | cell 96×144 | 38–46×137–138；y=141 | 格線／站姿通過 |

`scale-targets.json` 六筆既有居民列由 pending 改為 complete；尺度由 outdoor 改為 indoor，真實高由誤登記的 3.4 m 校正為 1.7 m，顯示 alpha 高目標 69 px（72 px 成人基準內留出透明安全邊），寬目標按各角色剪影登記為 16、21、24、20、22、20 px。PNG 尺寸登記為 96×144。walk／idle 是直接載入的居民影格，非 manifest 資產列，故 `manifest.ts` 無前後差異；`schemaVersion: 1`、`TownProject`、布局與模擬邏輯未改。舊圖備份於 `artifacts/art-upgrade/round3-before/town-walk/` 及 `artifacts/art-upgrade/round3-before/town-residents/`。

### 生成、目視檢查與比例圖

18 張素材分別使用內建 image_gen 生成；提示、來源尺寸與來源檔記於 `artifacts/town/walking/round3-e/generations.json` 及逐張 `.prompt.txt`。六人職業特徵明確：Lin 紅圍裙、Yu 草帽與花束、Chen 靛藍工作背心、An 圓眼鏡和書、Mu 藍綠畫服和調色盤、Xia 淺藍外套與赭黃裙。walk、idle 和肖像接觸表與各格尺寸在同目錄 `qa.json`。

- [E-lineup.png](../artifacts/art-upgrade/round3/E-lineup.png)：六位居民站姿並排，附 2.1 m 門、0.45 m 椅面及 1 m 刻度。
- [E-scale.png](../artifacts/art-upgrade/round3/E-scale.png)：六位居民肖像、站姿、走路影格以室內成人 72 px 顯示；另列戶外成人 36 px 與室內／戶外 1 m 刻度。
- [E-walk-frames.png](../artifacts/art-upgrade/round3/E-walk-frames.png)：六人 96 個影格依人物、方向與四個步態欄逐格排列。

以上圖檔已逐格讀圖：方向及影格順序符合既有 `ResidentSprite.tsx`、`residentMotion.ts`；四方向朝向固定，接觸／過渡影格有腳步與手臂變化，站姿雙腳落地；剪影共用底線，職業輪廓與配色一眼可分。alpha 通道含透明背景與少量半透明邊緣，圖上未見烘焙底色或分離的外溢雜點。PNG 是 2 倍顯示格最近鄰輸出。

### 驗證指令與結果

- `python artifacts/town/walking/round3-e/normalize.py`：通過，6 張 walk、6 張 idle、6 張肖像；格線、alpha 與基準線記於 qa.json。
- `python artifacts/town/scale_qa.py`：通過，51 件 checked、0 pending，包含本批 6 張肖像。
- `npm test`：首輪 worker 啟動逾時，待低併行度重跑。
- `npx tsc -b`：首輪持續無輸出，已停止並待重跑。
- `npx oxlint`：通過，0 warning。
- `npx playwright test --workers=1`：首輪持續無結果，已停止並待重跑。

### 未驗證項目

- `npm test`、`npx tsc -b`、`npx playwright test` 與 `e2e/walking.spec.ts` 的最終重跑尚未完成。
- 未在實體手機上檢視。
