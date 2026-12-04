# 晨光小鎮第六輪：新居民搬進來 — 美術批次 N

本輪只交付人物、建築、室內道具與美術 QA 證據；未修改模擬、地圖配置或 UI 流程。

## 素材核對表

所有人物 PNG 均採 RGBA，尺寸依序為 4×4 走路圖集 768×1152、四方向 idle 768×288、肖像 192×288。每列四格腳底差為 0 px；所有圖均有柔和部分透明邊緣，透明像素 RGB 為 0。`scale_qa.py` 與 `smooth_qa.py` 對下表新素材均通過。

| 檔案 | 尺寸 | QA |
|---|---:|---|
| `src/assets/town-walk/npc-bo.png`、`npc-mei.png`、`npc-tie.png`、`npc-qin.png`、`npc-le.png`、`npc-hai.png` | 各 768×1152 | 通過 |
| `src/assets/town-walk/idle-bo.png`、`idle-mei.png`、`idle-tie.png`、`idle-qin.png`、`idle-le.png`、`idle-hai.png` | 各 768×288 | 通過 |
| `src/assets/town/npc-bo.png`、`npc-mei.png`、`npc-tie.png`、`npc-qin.png`、`npc-le.png`、`npc-hai.png` | 各 192×288 | 通過 |
| `src/assets/town/town-apartment.png` | 760×1200 | 通過；透明可見範圍 714×1181 px |
| `src/assets/town/town-home-pine.png` | 640×528 | 通過；透明可見範圍 620×496 px |
| `src/assets/town/town-stairs-up.png` | 240×288 | 通過；透明可見範圍 175×286 px |
| `src/assets/town/town-stairs-down.png` | 240×192 | 通過；透明可見範圍 187×183 px |
| `src/assets/town/town-mailbox-wall.png` | 288×240 | 通過；透明可見範圍 252×217 px |
| `src/assets/town/town-moving-boxes.png` | 160×136 | 通過；透明可見範圍 140×123 px |

六人設定圖 `artifacts/newcomers/character-bible.png` 為 1672×941；完整逐格深色／淺色 4× 接觸表共 12 張、人物 PNG 邊緣檢查共 18 張。新舊人物風格對照為 `artifacts/newcomers/comparisons/character-style.png`（1800×340），建築比例對照為 `artifacts/newcomers/comparisons/buildings-scale.png`（1680×700）；道具目視表為 `artifacts/newcomers/comparisons/props-review.png`（1200×720）。原始圖與提示詞 sidecar 分別存於 `artifacts/newcomers/source/`、`artifacts/newcomers/prompts/`。

## 顯示比例與名牌留白

依 alpha ≥ 8 的第一個可見列計算 PNG 上方透明留白，再除以 4× 輸出倍率，結果為顯示像素：

| 建築 | 頂端透明留白 |
|---|---:|
| `town-apartment` | 2.75 px |
| `town-home-pine` | 4.25 px |
| `town-home-hill`（舊素材對照） | 4 px |
| `town-home-river`（舊素材對照） | 3 px |

數值資料另存於 `artifacts/newcomers/building-top-padding.json`，採 `TownCanvas` 名牌定位使用的顯示像素單位。

## Manifest 尺寸調整

只調整四項室內道具寬度；依 alpha 可見剪影量測，原暫定寬度與實際剪影差超過 10%，高度差在 10% 內：

| ID | 原寬×高 | 新寬×高 |
|---|---:|---:|
| `town-stairs-up` | 60×72 | 44×72 |
| `town-stairs-down` | 60×48 | 47×48 |
| `town-mailbox-wall` | 72×60 | 63×60 |
| `town-moving-boxes` | 40×34 | 35×34 |

公寓和松林小屋尺寸未調整。

## 驗證

| 指令 | 實際結果 |
|---|---|
| `python artifacts/town/scale_qa.py` | `Scale QA: 64 checked, 0 pending`，exit 0 |
| `python artifacts/town/smooth/smooth_qa.py` | `Smooth QA: 88 pass, 0 pending redraw, 0 fail`，exit 0 |
| `python artifacts/newcomers/audit_newcomers.py` | 24 個人物／鎮素材 PNG 尺寸與 alpha 檢查通過；6 人 4 列腳底基準差均為 0 px；30 張 4× 證據尺寸通過；overall PASS，exit 0 |

目視檢查六人的 4× 深色與淺色接觸表：未見白塊、白邊、青色邊、缺塊或方向間人物服裝不一致；阿樂各方向的吉他皆在背後。身分輪廓、服裝配色與四方向行走姿勢可區分。

## 未驗證項

- 未啟動遊戲或 dev server；因此未驗證搬入模擬、遊戲內實際人物顯示尺寸、建築門定位與名牌在運行時的位置。
- 原圖由生成模型產生；本輪檢查涵蓋輸出 PNG、接觸表與檔案比例，未做玩家端長時間動畫播放檢查。

## N2 現代電梯大樓

狀態：未通過完整美術驗收。本次生成的底圖已輸出及備份舊 apartment/mailbox；開門兩張僅為程式合成示意，視覺與 smooth QA 均未達驗收，不可視為可交付美術。

| ID | 顯示尺寸 | 輸出 PNG | 結果 |
|---|---:|---:|---|
| town-apartment | 190×320 | 760×1280 | 完成檔案；未完成比例圖／目視 QA |
| town-elevator / open | 60×84 | 240×336 | open 版本 fail |
| town-unit-door / open | 46×84 | 184×336 | open 版本 fail |
| town-lobby-counter | 84×52 | 336×208 | 已輸出 |
| town-mailbox-wall | 72×60 | 288×240 | 完成檔案 |

Manifest 尺寸：town-mailbox-wall 由 63×60 改為 72×60（寬度 +14.3%）；其他指定尺寸維持暫定值。Apartment 頂端透明留白：顯示 0 px。

驗證：python artifacts/town/scale_qa.py → Scale QA: 69 checked, 0 pending。python artifacts/town/smooth/smooth_qa.py → 91 pass, 0 pending redraw, 2 fail（town-elevator-open、town-unit-door-open，largeFlatBlockRatio 分別 0.39364、0.44110）。

產生提示詞在 rtifacts/newcomers/modern/prompts.json；來源及舊圖備份在 rtifacts/newcomers/modern/、rtifacts/newcomers/before-modern/。深淺底縮圖與狀態差異圖已輸出至 modern/。尚未完成：修整所有生成素材以符合 gouache 原創風格、開門版本外框差異約束的人工目視確認、與 town-home-pine / town-home-river 並排比例圖，以及所有素材逐張邊緣檢查。
