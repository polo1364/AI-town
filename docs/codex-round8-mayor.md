# 晨光小鎮第八輪：鎮長人物美術 — 批次 M

本輪只新增鎮長美術資產與 QA 證據，沒有修改 `src/` 下的 `.ts`、`.tsx` 或 `.css` 檔案。

## 交付檔案核對表

| 路徑 | 尺寸／格式 | QA 結果 |
|---|---:|---|
| `src/assets/town-walk/npc-mayor.png` | 768×1152，RGBA | 通過；4×4、四方向；四列腳底基準差均為 0 px；56,348 個部分透明像素；透明像素 RGB 非零數 0 |
| `src/assets/town-walk/idle-mayor.png` | 768×288，RGBA | 通過；四方向腳底基準與對應走路首格一致；13,263 個部分透明像素；透明像素 RGB 非零數 0 |
| `src/assets/town/npc-mayor.png` | 192×288，RGBA | 通過；3,870 個部分透明像素；透明像素 RGB 非零數 0 |
| `artifacts/mayor/source/mayor-atlas-source.png` | 1024×1536，RGBA | 原始生成來源圖，保留供後續重新處理 |
| `artifacts/mayor/prompts/mayor-atlas.prompt.txt` | UTF-8，無 BOM | 已保存生成提示詞 |
| `artifacts/mayor/prepare_mayor.py` | UTF-8，無 BOM | 切格、背景分離、premultiplied alpha + Lanczos 縮放、輸出人物圖與接觸表 |
| `artifacts/mayor/audit_mayor.py` | UTF-8，無 BOM | 尺寸、RGBA、部分透明 alpha、透明 RGB、腳底基準與接觸表稽核 |
| `artifacts/mayor/comparison.png` | 1040×340，RGB | 老鐵、阿柏、阿林與鎮長並排身高比例圖 |

4× 深色／淺色接觸表已輸出至 `artifacts/mayor/contact-sheets/`：`walk-dark-4x.png`、`walk-light-4x.png`、`idle-dark-4x.png`、`idle-light-4x.png`、`portrait-dark-4x.png`、`portrait-light-4x.png`。

## 驗證

| 指令 | 實際輸出 | 結果 |
|---|---|---|
| `python artifacts/mayor/prepare_mayor.py` | `Prepared mayor sprites: walk 768x1152, idle 768x288, portrait 192x288; 6 contact sheets and comparison.png` | exit 0 |
| `python artifacts/mayor/audit_mayor.py` | `Mayor audit: 3 PNGs dimensions/alpha; foot baseline [0, 0, 0, 0] (PASS); contact sheets 6 PASS; overall PASS` | exit 0 |
| `python artifacts/town/smooth/smooth_qa.py` | `Smooth QA: 97 pass, 0 pending redraw, 0 fail` | exit 0 |

文字檔以 UTF-8 讀回確認，提示詞與兩支腳本均無 BOM。`smooth_qa.py` 居民名單已加入 `mayor`。

## 目視檢查

已查看走路圖集深色及淺色 4× 接觸表、idle 深色接觸表、肖像深色接觸表及 `comparison.png`。四方向辨識清楚；正面與側面可見圓框眼鏡、短鬍子與酒紅領結，背面呈現一致的髮型與背心；白襯衫、橄欖綠背心、金色徽章與深咖啡長褲在各方向保持一致。四格行走姿勢有交替步幅與手臂擺動。深淺底上未見白塊、白邊、青色邊或缺塊。與老鐵、阿柏、阿林並排時，頭頂與腳底比例相近。

## 未驗證項

- 未啟動遊戲或伺服器，因此未驗證遊戲運行時的鎮長載入、動畫播放與實際縮放顯示。
- `smooth_qa.py` 驗證影像的尺寸、alpha 邊緣與色彩特徵；它不判斷角色設定、方向正確性或動畫流暢度，這些部分依接觸表目視檢查。
