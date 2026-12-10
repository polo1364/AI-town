# 小說劇場模式設計

日期：2026-12-10。狀態：草案，待使用者確認後才實作。工作目錄：`.worktrees/map-editor`。

## 一句話

把「AI 小說工坊」寫好的小說，轉成一份「劇本包」，讓小鎮居民扮演書中角色，一天演一章：每章的情境、各角色的目標、關鍵事件由劇本給，台詞與細節交給居民即興。

## 目標與非目標

**目標**

1. 不改動小說專案任何檔案，就能從小說成品產生劇本包。
2. 小鎮開新遊戲時可以選一本劇本包，居民換成書中角色的名字與人設，劇本用到的角色開局就在鎮上。
3. 每天換成下一章的情境與目標；章節中的關鍵事件按時發生。
4. 劇本目標在當章內不會被居民睡前回想洗掉。
5. 演出的語氣可以跟著書走（例如懸疑、奇幻），不再一律是「溫馨小鎮」。
6. 沒選劇本包時，小鎮行為與現在完全相同。

**非目標（這一版不做）**

- 逐句重現原著對白。小鎮對話設計就是每次 2 到 4 句、每句二十幾字的閒聊，不適合長篇台詞。
- 新增地圖、場景或造型圖。書中地點對應到現有地點並改名，角色沿用現有造型。
- 在小鎮裡直接呼叫小說工坊或修改它的資料。
- 平行宇宙模式（同一章只給人物不給劇情，比較兩種發展）：列在第四期，本版只預留欄位。

## 兩邊的現況（已核對程式碼與檔案）

### 小說工坊（`D:\Download\github\NovelGenerator`，唯讀）

- 成品在 `novels\`，以 `manifest.json` 列出每本書的 `id`、`title`、`file`、`updatedAt`、`volumes`；`id` 可當穩定鍵。目前三部：《隋唐書院祭》（3 集）、《血月獻祭》（2 集）、《業火糖心》（1 集），共約 27 萬字，繁體中文。資料夾裡另有一個不在清單中的《業火糖心》重複檔，轉換工具只認清單。
- 檔案是 CRLF 換行的純文字。格式不統一：
  - 集標：`═══ 《隋唐書院祭》第一集 ═══`；《血月獻祭》是 `═══ 《血月獻祭》上集 ═══`、`下集`；《業火糖心》沒有集標，第一行是 `《業火糖心》`。
  - 章標四種：`### 第1章：標題`、`## 第2章：標題`、`# 第4章：標題`、沒有井號的 `第1章：標題`。每集章號從 1 重新開始。
  - 章尾或集尾標記：`（第1章完）`、`（本集完）`、`（第一集完）`、`（全文完）`，前面可能有全形空白。
  - 場景分隔：獨立一行的 `---`，《隋唐書院祭》35 處、《血月獻祭》8 處、《業火糖心》沒有。
  - 對白用「」，說話者寫在旁白裡。
  - 一章不含空白約 3.9 千到 1.17 萬字，多數 4.5 千到 7 千字。
  - 《業火糖心》第 9、10 章章名相同、開頭段落逐字相同，疑似重複生成。
- 角色卡、人物關係、設定詞典、伏筆與因果帳本存在瀏覽器 localStorage。工坊的「匯出完整備份」產生的 JSON 含 `workspace`，但：
  - `workspace` 的值是 localStorage 的原始字串，要再 `JSON.parse` 一次；鍵是 `novelGeneratorSettings`、`storySeries`、`novelStoryStateLedger`、`novelGeneratorNamePool`。
  - 角色卡只對應匯出當時工坊開著的那一本書；書櫃存在 IndexedDB，不帶角色設定。

### 晨光小鎮（本專案）

| 需要的能力 | 現有機制 | 位置 |
| --- | --- | --- |
| 居民槽位 | 一般 7 人、新居民 12 人、警消與修車 3 人，共 22 個槽位；4 個固定職業（鎮長、警察、消防員、修車師傅）只能改名 | `src/simulation/residents.ts:61`、`:144`、`:284`、`:337` |
| 開局在鎮上的人 | 只有一般 7 人加警消修車 3 人，共 10 人；警消修車只在 `incidents: true` 時出現 | `src/simulation/townSimulation.ts:311-315` |
| 新居民搬入 | 每天 10:00 隨機挑一位候選搬入（第一位必來，之後每天 40%，連兩天沒來第三天必來）；另有 `moveInResident()` 可指定 | `src/simulation/townSimulation.ts:833`、`:824` |
| 改名、換職業 | `Cast` / `setCast`，名字上限 6 字；只改名時作息不變 | `src/simulation/residents.ts:338`、`:376`、`:395` |
| 人設 | `personaOf()`：身分＋性格，截到 80 字 | `src/town/personas.ts:33` |
| 地點清單（給 AI） | `places()` 取專案前 10 個場景，名稱優先用 `scene.name`，空的才查 `placeNames` | `src/town/residentMinds.ts:372` |
| 整場情境 | `TownTheme`（id、name、emoji、prompt、notice、每人 goals）；`theme.id` 會拿去查規則、天氣、裝飾、結局 | `src/simulation/themes.ts:21` |
| 開局套用 | `startTown()` 依序 `setPersonaChoices`、`setCast`、`townThemeFor`；`createTownSimulation` 會把主題公告交給鎮長 | `src/town/TownApp.tsx:80`；`src/simulation/townSimulation.ts:331` |
| 主題目標寫進心裡 | `adoptTheme()` 以 `mind.themed === theme.name` 判斷只套一次，把目標接在舊目標前面再取前 3 個 | `src/town/residentMinds.ts:278` |
| 一天的時序 | 跨日 lifeDay 加一；06:00 片頭；10:00 搬入；21:00 睡前回想，接著排**明天**行程；22:00 收成一集；最後一天 22:00 結局 | `residentMinds.ts:216`、`:253-272`；`TownApp.tsx:380`；`episodes.ts:151`；`endings.ts:50` |
| 睡前回想 | 回想結果直接取代 `mind.goals`（最多 2 個、每個 24 字） | `src/town/residentMinds.ts:461` |
| 鎮長公告、悄悄話 | `queueMayorNotice`、`postNotice`、`tellResident`；文字都經 `cleanNewsText` 截到 40 字、「」換成空白 | `townSimulation.ts:705`、`:660`、`:628`；`src/simulation/news.ts:36` |
| 讓某人立刻重想行程 | `decideNow(id, trigger)` 只放進待辦；07:30–19:30 且有開 AI 才處理，否則清掉 | `src/town/residentMinds.ts:209`、`:68-69` |
| 影集 | 標題 `episodeTitle`（第 1 集用 `theme.name`）、預告 `teaserFor`；旁白 AI 請求在 TownApp | `src/simulation/episodes.ts:106`、`:118`；`TownApp.tsx:393-412` |
| 遊戲天數 | 設定只認 3、5、7、14 天，其他值讀檔後變回 7 天 | `src/town/gameSetup.ts:139`；`src/simulation/endings.ts:15` |
| 寫死「溫馨」語氣 | `PLAN_SYSTEM`、`DECIDE_SYSTEM`、`EPISODE_SYSTEM`、`THINK_SYSTEM`、`REFLECT_SYSTEM`；對話的 `TALK_SYSTEM`、`TALK_TURN_SYSTEM` | `server/townMind.ts:120`、`:133`、`:143`、`:173`、`:185`；`server/townTalk.ts:56`、`:59`、`:68`、`:70` |
| 請求欄位上限 | theme 120、persona 80、名字 8、goal 40、decide 觸發句 80、others 8 人、places 10 處；對話請求沒有 goals 欄位，只有 minds（100 字） | `server/townMind.ts:15-102`；`server/townTalk.ts:16-43` |

瀏覽器版 `src/town/browserAi.ts` 直接引用伺服器端的 service 與 schema，改伺服器端的提示與 schema 會一併生效。

## 架構總覽

```
小說工坊 novels\*.txt（唯讀）
   │  （可選）工坊匯出的備份 JSON
   ▼
轉換工具 tools/story-pack/（Node 腳本，在本專案執行）
   切集切章切場景 → LLM 抽取 → 對應到小鎮 → 壓到欄位上限 → schema 驗證
   ▼
public/story-packs/<id>.json ＋ public/story-packs/index.json
   ▼
小鎮「小說劇場」模式
   開局選角、人設、指定角色入住 → 每天一章（主題＋劇本目標）→ 按時觸發事件 → 影集
```

轉換在開發機上離線做一次，小鎮只讀產出的 JSON。這樣網頁版（GitHub Pages，沒有伺服器）也能用同一份劇本包。

## 第一部分：轉換工具

### 唯讀保證

- 工具只用讀取模式開啟來源檔，不寫任何東西到來源資料夾。
- 輸出路徑經 `path.resolve` 後，若落在來源資料夾之內就直接中止。
- 中間結果（切好的章節、LLM 抽取快取）放在本專案的 `.story-cache/`（加入 `.gitignore`），以來源檔的 SHA-256 當鍵，來源沒變就不重新呼叫 LLM。
- 劇本包記下來源的 manifest `id`、檔名與 SHA-256，日後能確認是哪個版本轉的。

### 步驟

1. **讀清單**：讀 `manifest.json`，使用者以參數指定書與集數，例如 `npm run story-pack -- --source <小說工坊資料夾> --book 隋唐書院祭 --volume 1`；加 `--split-only` 只切分、不呼叫 AI。
2. **切分**（純程式，不用 LLM）：
   - 一律以 `/\r?\n/` 切行。
   - 集：`^═══ 《(.+)》(?:第(.+)集|([上中下])集) ═══$`；沒有集標的檔案整本視為第 1 集，略過開頭的 `《書名》` 行。
   - 章：`^(#{1,3}\s*)?第(\d+)章[：:]\s*(.+)$`
   - 去掉尾標：`^\s*（(第.+?章|本集|第.+?集|全文)完）\s*$`
   - 場景：獨立一行的 `---`；沒有分隔符號的章，整章視為一段，交給下一步的 LLM 切場景。
   - 偵測章名相同或開頭段落相同的章節，列進轉換報告，由使用者決定保留哪一章。
3. **抽取全書角色卡**（LLM，一次）：輸入前幾章與各章摘要，輸出姓名、性別、定位、個性、說話習慣、目標、彼此關係、重要度。若有提供工坊備份 JSON，且其中的書名與這本書相同，就以其中的角色欄位（name、gender、role、personality、goal、voice、relation 等）為準，LLM 只補空缺。
4. **抽取每章劇本**（LLM，一章一次，結構化輸出）：情境前提、登場角色、出現地點、2 到 6 個關鍵事件（含大約發生時段、涉及誰）、每位登場角色在本章想做的事。
5. **對應到小鎮**：
   - 角色 → 居民槽位：依重要度排序，再依性別挑造型相近的居民 id。鎮長槽位由玩家扮演，不分配給書中角色。警察、消防員、修車師傅只能改名，優先給配角。可用槽位共 21 個（22 個扣掉鎮長）；超過的角色不出場，並列入報告。
   - 地點 → 小鎮地點 id：只能對到 AI 看得到的 10 個場景（小鎮街道、咖啡館、雜貨鋪、書屋、花房、山坡小屋、溪畔小屋、松林小屋、警察局、消防局）。LLM 依用途提出對照（例如書院 → 書屋、社辦 → 咖啡館），工具輸出對照表，使用者確認後才寫入劇本包。
6. **確認對照表**：第一次執行把角色與地點對照寫到 `.story-cache/<id>/mapping.json`（`confirmed: false`）就停下；使用者檢查、可手動改槽位與地點，把 `confirmed` 改成 `true` 再執行一次。AI 的回答都已快取，第二次不再花錢。
7. **壓縮與驗證**：所有文字截到下方格式的上限，用 zod schema 驗證；超出、缺漏、id 不存在的項目都列在 `.story-cache/<id>/report.md`，不靜默丟棄。

### LLM 使用

- 沿用本專案已設定的提供者（`server/aiRouter.ts`），預設用較便宜的模型（例如 `claude-haiku-5-5` 或 DeepSeek），金鑰照現有方式從 `.env.local` 讀。
- 規模估計：一章約 4 千到 1.2 萬字，一集 4 到 10 章；一集約十幾次呼叫，每次輸入在數萬 token 內。實際費用待試點後依 `server/aiPricing.ts` 記錄回填。

## 第二部分：劇本包格式

檔案：`public/story-packs/<id>.json`，另有 `public/story-packs/index.json` 列出 id、書名、集數、章數。

```ts
interface StoryPack {
  version: 1
  id: string                      // 例如 suitang-v1
  title: string                   // 書名
  emoji: string                   // 主題圖示，預設 📖
  source: { manifestId: string; file: string; sha256: string; volume: number }
  style: {
    tone: string                  // ≤ 60 字，例如「奇幻懸疑的校園故事，語氣緊張但不血腥」
  }
  cast: StoryCastMember[]
  places: StoryPlace[]
  chapters: StoryChapter[]
}

interface StoryCastMember {
  slot: string                    // 小鎮居民 id，例如 'an'；不可為鎮長
  name: string                    // ≤ 6 字
  persona: string                 // ≤ 80 字，直接取代 personaOf() 的結果（說話習慣也寫在這裡）
  card?: Record<string, string>   // 完整角色卡，只供畫面顯示，不送 AI
}

interface StoryPlace {
  placeId: string                 // 上述 10 個場景之一
  name: string                    // ≤ 16 字，書中名稱
  use: string                     // ≤ 40 字
}

interface StoryChapter {
  index: number                   // 從 1 起，跨集連續編號
  title: string                   // 原章名
  premise: string                 // ≤ 120 字，當天的主題說明
  notice: string                  // ≤ 40 字，當天鎮長公告
  goals: Record<string, string>   // slot → ≤ 40 字的劇本目標
  beats: StoryBeat[]
}

interface StoryBeat {
  id: string                      // 例如 c1-2，依時間排序後編號，讀檔時用來避免重複觸發
  at: string                      // 'HH:MM'；decide 限 07:30–19:30，其他限 07:00–21:00
  kind: 'notice' | 'whisper' | 'decide'
  to?: string                     // whisper、decide 的對象 slot
  text: string                    // ≤ 40 字（公告與悄悄話會被截到 40 字）
}
```

## 第三部分：小鎮端改動

### 1. 開新遊戲：選劇本包

- 開新遊戲畫面的主題分頁旁加一個「小說劇場」選項，列出 `index.json` 的劇本包。
- `GameSetup` 新增 `story: { packId: string } | null`。選了劇本包時：
  - 主題由劇本決定，選角畫面帶入劇本的名字（仍可手動改）。
  - 遊戲天數固定為章數。設定的天數驗證（目前只認 3、5、7、14）要為劇場模式放寬。

### 2. 選角、人設與入住

- 開局時把劇本 `cast` 轉成 `Cast`（只改 name，不改 role，讓居民保留原本的作息與工作地點），走現有的 `setCast`。
- `personas.ts` 新增 `setStoryPersonas(map)`；`personaOf()` 先查劇本人設，沒有才走原本「身分＋性格」。
- 地點：`residentMinds.ts` 的 `places()` 與 `personas.ts` 的 `placeNames` / `placeUses` 都要先查劇本地點覆寫，AI 看到的才會是書中名稱。
- 入住：劇本用到的新居民槽位，開局時直接放進起始居民名單（和原本的 7 位一起建立友誼）；劇場模式關掉每天 10:00 的隨機搬入，避免沒寫進劇本的人搬來。
- 接著玩：整份劇本包存在 `simulation.story.pack` 裡，`resumeTown()` 驗證格式後呼叫 `setStory(pack)`，不必再讀檔案；網頁版沒有劇本包檔案也能接著演。

### 3. 每天一章（以「目標日」查章節）

行程是前一晚 21:00 回想完就排好的，所以「哪一章」不能只看現在時刻，要看請求所針對的那一天：

- 模擬狀態新增 `story: { pack: StoryPack; startDay: number; firedBeats: string[]; noticed?: number }`，跟著存檔走（整份劇本包約 10 KB）。第 N 天（從 `startDay` 算起）演第 N 章；`noticed` 記錄已貼過第幾章的公告，讀檔後不重貼。
- 新增 `chapterFor(day)`。排行程的請求用「目標日」的章節，其他請求（改主意、念頭、回想、對話）用「今天」的章節。這樣 21:00 排明天行程時，用的就是下一章的情境與目標。
- `simulation.theme` 在每天 00:00 換成當天章節轉出的 `TownTheme`，給畫面、對話與影集使用：
  - `id` 用 `story:<packId>`，避開預設主題的 id，不會誤套預設主題的規則、天氣、裝飾與結局。
  - `name` 用「書名・第 N 章」，`emoji` 用劇本的 emoji，`prompt` ← `premise`，`notice` ← `notice`，`goals` 留空（目標改由下一節處理）。
- 公告：第 1 章的公告沿用 `createTownSimulation` 開局時貼的那一張；第 2 章起在 07:00（`STORY_NOTICE_MINUTE`）由 `queueMayorNotice` 貼出。
- 劇終：最後一天 22:00 改用劇場模式自己的結局內容（例如「全劇終」加上各角色的一句心得），不走 `endings.ts` 的通用結局。

### 4. 劇本目標不被洗掉

劇本目標不存進 `mind.goals`，改成送請求時才依章節算出：

- 新增 `scriptGoalOf(residentId, day)`，回傳該章節給這個角色的目標。
- 新增共用的 `goalsFor(residentId, day)`：第一項放劇本目標，其餘是 `mind.goals` 去掉與劇本目標重複的項目，最多 3 個。plan、decide、think、reflect 四處目前各自寫 `mind.goals.slice(0, 3)`（`residentMinds.ts:330`、`:417`、`:454`、`:489`），都改用它。
- 劇場模式下 `adoptTheme()` 不動作。睡前回想照舊覆寫 `mind.goals`，但劇本目標不在裡面，所以不會被洗掉；回想結果若照抄劇本目標，寫回前去重。
- 對話請求目前沒有 goals 欄位：`server/townTalk.ts` 的 schema 與提示新增每位說話者可選的 `goal`（≤ 40 字），`src/town/aiDialogue.ts` 組請求時帶入。
- 居民面板顯示目標的地方（`TownApp.tsx:609`）也改用 `goalsFor`，並標出哪一項是劇本目標。

### 5. 按時觸發事件

- 觸發放在模擬裡（`townSimulation.ts` 的 `advanceStory()` → `playBeat()`）：每一步檢查當天章節的 `beats`（`dueBeats()`），時間到且 id 不在 `story.firedBeats` 就執行一次並寫回 `firedBeats`，讀檔後不會重複。中途開局時，當天早上已過的事件會補上。
  - `notice` → `queueMayorNotice`
  - `whisper` → 建立一則來源為 `story`、標成祕密（`secret`）的消息給 `to`，生活紀錄寫「某某得知一件事」；居民心智把來源寫成「我自己得知的祕密，不會隨便說出去」。祕密不會在聊天時被規則傳出去；AI 在對話或念頭裡要不要提，由角色自己決定。
  - `decide` → 只記進 `firedBeats`。`TownApp` 的 effect 用 `storyCues()` 找出今天已觸發的悄悄話與改主意，每個只呼叫一次 `decideNow(to, text)`；只在 07:30–19:30 呼叫，劇本包格式也擋下這個時段外的 decide。
- 對象還沒在鎮上（理論上第 2 節的入住已排除）時，該 beat 記為略過並寫進生活紀錄。

### 6. 語氣跟著書走

- `server/townMind.ts` 與 `server/townTalk.ts` 的請求 schema 新增可選欄位 `style`（≤ 60 字），瀏覽器端由 `storyStyle()` 從劇本包的 `style.tone` 帶入。
- 有 `style` 時，`server/storyStyle.ts` 的 `withStyle()` 把各系統提示裡「溫馨小鎮」「語氣溫暖」的句子換成中性說法，再加一行「故事基調：…」；沒有時維持原字串。共用規則（台灣繁中、不提遊戲／AI／真人品牌）保留。
- 題材較黑暗的書（如《血月獻祭》）在 `tone` 裡寫明「不寫血腥細節」，避免模型拒答或產出不適內容。

### 7. 影集

- `episodes.ts` 的 `episodeTitle` 在劇場模式改用當天章名（AI 取的下一集名字不採用）；`teaserFor` 的預告第一句是「下一章「章名」……」，最後一集前改成「最終章，故事就要落幕。」
- 旁白請求（`TownApp.tsx:393-412`）已送 `theme.prompt`，換章後自然帶入當章前提，不需另改。

### 8. 隨機事件

- 目前 `incidents` 同時控制「警消修車三人在不在鎮上」和「小偷、火警等隨機事件」（`townSimulation.ts:314`）。
- 劇場模式要保留這三個槽位給角色，但隨機事件可能打亂劇情。新增 `randomIncidents`：為 `false` 時警消照樣在鎮上、處理完還沒結束的事，但不會再隨機出事。劇場模式預設關閉，開新遊戲的劇場選單有勾選框可以打開（存在 `GameSetup.story.incidents`）。

## 先處理的既有問題

`src/town/residentMinds.ts:408`（decide）與 `:485`（plan）送出的 `others` 沒有截斷，但 `server/townMind.ts` 的 schema 限制 `others` 最多 8 人（plan `:21`、decide `:43`、think `:64`）；只有 think（`:318`）有 `.slice(0, 8)`。開局就有 10 人，`others` 是 9 人，所以依程式碼判斷，目前每一局從第 1 天起 plan 與 decide 都會被 schema 擋下（伺服器與瀏覽器版都是）；重試 3 次後放棄，居民退回固定作息，表面看不出錯。劇場模式人更多，影響更大。

**第三期已完成（2026-12-10）**：事件節拍、故事基調、影集章名與隨機事件開關都已接上。驗證：新增的劇場、語氣與影集測試通過，全部 375 個測試與 `tsc -b` 通過；瀏覽器以 4 倍速實跑《隋唐書院祭》第一集第 1 天：09:00 公告貼出、13:30 悄悄話讓梁佳雯得知並在聊天中傳開、16:00 梁佳雯照劇本改行程去探暗門，片頭集名是章名，整天沒有隨機事件；伺服器確認會擋下超過 60 字的 `style`。觀察到的問題：試點劇本第 1 章的開場公告和 09:00 的公告事件內容幾乎一樣，布告欄出現兩張相近的公告（已修正：轉換工具用 `sameNotice()` 比對，和該章公告或同章較早公告的相似度達 0.5 就略過並寫進報告；小鎮貼公告事件前也比對一次，保護舊的劇本包）；悄悄話會被居民傳給所有人（包括反派）（已修正：劇本悄悄話改成祕密，`shareNews` 不會傳出祕密）。

**第二期已完成（2026-12-10）**：模擬層在 `src/story/storyMode.ts` 與 `townSimulation.ts` 的 `advanceStory()`；心智層的 `goalsFor`、`othersFor`、`situationFor` 在 `residentMinds.ts`；對話新增每位說話者的 `goal`；開新遊戲的「小說劇場」選單在 `src/town/StoryPicker.tsx`。驗證：新增的劇場、心智與對話測試通過，全部 368 個測試與 `tsc -b` 通過；瀏覽器實跑《隋唐書院祭》第一集：13 位居民的名字照劇本、遊戲天數為 4、第 1 章公告貼出、AI 排的行程使用劇中地點名並繞著劇本目標、居民卡顯示劇本目標、重新整理後劇本仍在。已知限制：地點改名對所有人生效，所以沒入戲的居民也會在「茶道社社辦」（原咖啡館）照常煮咖啡；選了劇本後「玩幾天」的設定不生效，以章數為準。

**第一期已完成（2026-12-10）**：轉換工具在 `tools/story-pack/`，劇本包格式與檢查在 `src/story/storyPack.ts`。三本書六集都能正確切分（共 42 章）；試跑前後來源資料夾的檔案大小、修改時間與雜湊都相同。試點《隋唐書院祭》第一集已用 Haiku 產生劇本包（4 章、7 個角色、3 個地點，每章 4 到 5 個事件），通過格式與小鎮對應檢查。試點中發現原著高潮多在深夜，已在提示詞要求把夜間情節壓進 07:00–21:00；居民只換名不換工作，所以對照時要讓角色的身分配合居民的工作地點。

**第零期已處理（2026-12-10）**：`src/town/residentMinds.test.ts` 新增測試，以 11 人的小鎮檢查 plan 與 decide 請求能通過伺服器 schema；修正前失敗，兩處加上 `.slice(0, 8)` 後通過，全部 346 個測試與 `tsc -b` 都通過。尚未實際開 AI 跑小鎮。目前取的是居民清單的前 8 人，不是最相關的 8 人；劇場模式要改成優先放同章登場的角色，列入第二期。

## 分期與驗收

| 期 | 內容 | 驗收 |
| --- | --- | --- |
| 0 | 驗證並修正 `others` 超過 8 人的問題 | 單元測試：開局 10 人時 plan 與 decide 請求通過 schema；實跑小鎮，行程請求沒有 400 |
| 1 | 轉換工具＋《隋唐書院祭》第一集試點包 | 單元測試：三本書的集標、章標、尾標寫法都切得對（用自寫的短範例，不複製原文）；試點切出 4 章，劇本包通過 schema；人工檢查角色與地點對照；來源資料夾的檔案雜湊與修改時間在執行前後相同 |
| 2 | 劇場模式：選劇本包、選角、人設、入住、每天一章、劇本目標 | 單元測試：`chapterFor` 依目標日回傳章節、21:00 排明天行程用下一章、回想後劇本目標仍在、存讀檔保留劇本狀態；瀏覽器實跑一天，名字、人設、公告符合第 1 章，劇本角色開局都在鎮上 |
| 3 | 事件節拍、語氣、影集標題、隨機事件開關 | 單元測試：beat 準時觸發一次、讀檔不重複、時段外的 decide 被轉換工具擋下；`style` 有無兩種系統提示快照；實跑看到公告、悄悄話、改行程 |
| 4 | 平行宇宙模式（延後） | 另寫設計 |

## 待決問題

1. 角色比可用槽位（21 個）多時，次要角色是不出場，還是合併成「路人」？本設計先選不出場。
2. 一天一章還是一章多天？本設計先選一天一章；章節很長時可在轉換時把一章拆成多天。
3. 劇本包要不要進 git？內容是小說摘要與角色設定。本設計先選不進 git（放進 `.gitignore`），只提交一份自寫的範例包。
4. 轉換用哪家 LLM 當預設？Claude 與 DeepSeek 都已接好，待試點比較品質。
5. 要不要讓工坊備份 JSON 成為主要來源？有的話角色卡更準，但需要使用者先在工坊開著該書時手動匯出一次。
6. 地點只能對到 10 個場景，夠不夠？不夠的話，要先改 `places()` 的挑選方式（例如依劇本需要挑），再擴大對照範圍。
