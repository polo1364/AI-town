/**
 * 這場遊戲的主題：開新遊戲時選一種（或自己打一句話），讓居民這幾天繞著這件事過日子。
 *
 * 主題會：
 * - 寫進每一次 AI 思考和說話的提示（排行程、改主意、內心話、聊天、睡前回想）；
 * - 開場時由鎮長貼成第一張公告；
 * - 給每位居民一個跟主題有關的小目標。
 */
import { castVersion, renameText, type ResidentRole } from './residents'

export interface ThemeChoice {
  /** 預設主題的 id，或 CUSTOM_THEME_ID（用 text）。 */
  id: string
  /** 自己輸入的主題（只有 id 是自訂時才用）。 */
  text?: string
}

/** 存進模擬裡的主題（跟著存檔走，接著玩也記得）。 */
export interface TownTheme {
  id: string
  name: string
  emoji: string
  /** 給 AI 看的描述。 */
  prompt: string
  /** 開場鎮長貼的公告。 */
  notice: string
  /** 每位居民一開始的小目標。 */
  goals: Record<string, string>
}

interface ThemePreset {
  id: string
  name: string
  emoji: string
  /** 選單上的一句話介紹。 */
  summary: string
  prompt: string
  notice: string
  /** 依身分給的目標；沒列到的身分從 generic 輪流挑。 */
  roles: Partial<Record<ResidentRole, string>>
  generic: readonly string[]
}

export const CUSTOM_THEME_ID = 'custom'
/** 自己輸入的主題最多幾個字。 */
export const CUSTOM_THEME_LIMIT = 30

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'festival', name: '籌備小鎮祭典', emoji: '🏮', summary: '週末要在噴泉廣場辦祭典，大家各自想幫忙、出點子，也有人覺得麻煩。',
    prompt: '週末要在噴泉廣場辦一場小鎮祭典。大家忙著準備：有人出點子、有人搶著幫忙、有人想在祭典上表現，也有人覺得太麻煩只想湊熱鬧。',
    notice: '週末要在噴泉廣場辦小鎮祭典，歡迎大家一起幫忙！',
    roles: {
      coffee: '祭典那天推出特製飲料', florist: '用花把祭典會場布置起來', market: '替祭典準備攤位和食材', librarian: '在祭典上辦說故事時間',
      artist: '畫一張祭典的海報', musician: '練一首祭典上要唱的歌', baker: '烤祭典要分給大家的點心', pastry: '做祭典限定的甜點',
      teacher: '帶大家一起排練祭典的節目', mayor: '把祭典辦得熱熱鬧鬧', police: '祭典那天維持好秩序', firefighter: '檢查祭典會場的安全',
      caretaker: '搭好祭典的舞台', crafter: '做祭典要用的燈籠', fisher: '釣幾條魚給祭典烤', blogger: '把祭典的準備過程記錄下來',
    },
    generic: ['找件能替祭典幫忙的事', '約好朋友一起逛祭典', '想想祭典上能表演什麼'],
  },
  {
    id: 'romance', name: '戀愛的季節', emoji: '💕', summary: '春天到了，有人暗戀、有人想告白、有人熱心牽線，也有人覺得大家太誇張。',
    prompt: '春天到了，小鎮瀰漫著戀愛的氣氛：有人偷偷喜歡上某位鄰居、有人想告白、有人熱心幫人牽線、有人在吃醋，也有人覺得大家太誇張。',
    notice: '春天到了！想認識新朋友的人，週末來噴泉邊喝杯茶吧。',
    roles: { mayor: '幫鎮上的有情人牽牽線', florist: '替想告白的人準備花束', coffee: '在咖啡館辦一場相親下午茶', blogger: '打聽鎮上誰喜歡誰' },
    generic: ['多跟在意的那個人說說話', '找機會約喜歡的人散步', '鼓起勇氣說出心裡的話', '幫好朋友打聽一下對方的心意'],
  },
  {
    id: 'mystery', name: '神秘的失竊案', emoji: '🔍', summary: '鎮上接連有東西不見，有人當起偵探、有人互相懷疑。',
    prompt: '鎮上最近接連有東西不見，大家都在猜是誰做的：有人當起偵探到處問、有人互相懷疑、有人怕自己被冤枉，真正的犯人則想辦法不被發現。',
    notice: '最近鎮上常有東西不見，請留意門窗，有線索請告訴阿正！',
    roles: { police: '查出到底是誰在偷東西', mayor: '讓大家安心、早日破案', blogger: '整理失竊案的所有線索', dealer: '別讓人發現自己的祕密', drifter: '弄清楚大家為什麼懷疑我' },
    generic: ['留意鎮上可疑的人', '問問鄰居有沒有看到什麼', '把自己的東西收好', '幫阿正找找線索'],
  },
  {
    id: 'shop', name: '雜貨鋪快倒了', emoji: '🏪', summary: '阿辰的雜貨鋪生意越來越差，大家想辦法幫忙，也有人覺得該順其自然。',
    prompt: '阿辰的山谷雜貨鋪生意越來越差，快撐不下去了。鎮上的人各有想法：有人想辦法幫忙、有人出主意、有人覺得該順其自然，也有人擔心自己的店也會這樣。',
    notice: '山谷雜貨鋪最近生意不好，大家有空多去逛逛，一起想想辦法！',
    roles: { market: '想辦法讓雜貨鋪撐下去', mayor: '找大家一起幫雜貨鋪', coffee: '跟雜貨鋪合作推新品', baker: '把麵包放到雜貨鋪寄賣', artist: '幫雜貨鋪畫新招牌', blogger: '替雜貨鋪寫一篇推薦' },
    generic: ['多去雜貨鋪買點東西', '替雜貨鋪想個好點子', '找阿辰聊聊他的打算'],
  },
  {
    id: 'election', name: '選新鎮長', emoji: '🗳️', summary: '鎮長任期快到了，有人想參選、有人在拉票，也有人完全不想管。',
    prompt: '鎮長的任期快到了，要由大家選出下一任鎮長。有人想參選、有人在拉票、有人在比較誰比較適合，也有人完全不想管。',
    notice: '我的任期快到了，下一任鎮長由大家選，想參選的請告訴我！',
    roles: { mayor: '把小鎮好好交給下一任', teacher: '想想自己要不要參選', police: '讓選舉公平順利', blogger: '訪問每位想參選的人' },
    generic: ['想清楚要選誰當鎮長', '跟鄰居聊聊想要什麼樣的鎮長', '考慮自己要不要出來參選', '問問大家心目中的人選'],
  },
  {
    id: 'storm', name: '暴風雨要來了', emoji: '🌀', summary: '聽說幾天後有大暴風雨，大家忙著準備、互相照應。',
    prompt: '聽說幾天後會有一場大暴風雨，大家忙著準備：補屋頂、囤糧食、互相照應。有人很緊張、有人不以為意，也有人趁機想幫助別人。',
    notice: '幾天後會有大暴風雨，請大家檢查門窗、備好糧食，互相照應！',
    roles: { firefighter: '幫大家檢查房子和避難路線', police: '確認每戶人家都準備好了', caretaker: '幫鄰居補好屋頂和窗戶', market: '替大家準備足夠的存糧', mayor: '讓每個人都平安度過暴風雨', fisher: '把船和漁具收好' },
    generic: ['把家裡的門窗補一補', '去雜貨鋪囤點糧食', '問問獨居的鄰居需不需要幫忙'],
  },
  {
    id: 'cooking', name: '美食大賽', emoji: '🍳', summary: '週末要辦廚藝比賽，大家搶著研究食譜、買食材，也有人只想當評審。',
    prompt: '週末要在噴泉廣場辦一場美食大賽，每個人都能端出一道拿手菜。大家忙著研究食譜、搶食材、偷看別人做什麼，也有人只想當評審吃免費的。',
    notice: '週末噴泉廣場美食大賽！帶一道拿手菜來比一比吧！',
    roles: {
      coffee: '端出一杯能得獎的特調', market: '替參賽的人準備最新鮮的食材', baker: '烤出一條冠軍麵包', pastry: '做一道讓評審驚豔的甜點',
      fisher: '用自己釣的魚做一道菜', mayor: '當個公正的評審', blogger: '幫每道菜拍美美的照片', florist: '用花做一道漂亮的料理', resident: '練好自己的拿手菜',
    },
    generic: ['想一道能參賽的拿手菜', '去雜貨鋪買比賽要用的食材', '偷偷看看別人準備了什麼'],
  },
  {
    id: 'sports', name: '小鎮運動會', emoji: '🏅', summary: '要辦運動會了，有人天天練跑、有人組隊，也有人只想在旁邊加油。',
    prompt: '小鎮要辦一場運動會，有賽跑、拔河和接力。有人天天練習、有人到處找隊友、有人好勝心大爆發，也有人只想在旁邊加油吃點心。',
    notice: '運動會要來了！想參加賽跑和拔河的，快找隊友練習！',
    roles: {
      ranger: '帶大家去山上練腳力', firefighter: '在運動會上拿下拔河冠軍', police: '當運動會的裁判', teacher: '幫大家安排比賽項目',
      mayor: '在運動會上好好致詞', drifter: '在賽跑上贏過所有人', postal: '靠送信練出的腳程拿第一', pastry: '替選手準備補充體力的點心',
    },
    generic: ['每天練習跑步', '找好拔河的隊友', '替朋友加油打氣'],
  },
  {
    id: 'fishing', name: '釣魚大賽', emoji: '🎣', summary: '溪邊要辦釣魚大賽，大家搶著找好釣點，比誰釣得大。',
    prompt: '這週溪邊要辦釣魚大賽，比誰釣到的魚最大。大家搶著找好釣點、跟阿海請教訣竅、互相吹噓，也有人根本不敢摸魚。',
    notice: '溪邊釣魚大賽開跑！比比看誰釣到的魚最大！',
    roles: { fisher: '守住釣魚冠軍的頭銜', ranger: '帶大家找溪邊的好釣點', market: '收購大賽釣到的魚', baker: '替釣魚的人準備便當', blogger: '幫最大的魚拍照' },
    generic: ['去溪邊試試手氣', '跟阿海請教釣魚的訣竅', '釣一條比別人大的魚'],
  },
  {
    id: 'art', name: '小鎮藝術展', emoji: '🎨', summary: '咖啡館要辦藝術展，人人都想展出一件作品，也有人覺得自己不懂藝術。',
    prompt: '咖啡館要辦一場小鎮藝術展，每個人都可以展出一件作品：畫、手作、照片、詩都行。有人靈感爆發、有人不敢拿出來、有人偷偷較勁，也有人覺得自己不懂藝術。',
    notice: '咖啡館要辦小鎮藝術展！畫、手作、照片都歡迎投稿！',
    roles: {
      artist: '畫出這輩子最好的一幅畫', crafter: '做一件能展出的手作', coffee: '把咖啡館布置成展場', librarian: '幫每件作品寫介紹',
      blogger: '替藝術展拍宣傳照', musician: '在開幕時演奏一曲', florist: '用花藝做一件作品',
    },
    generic: ['想想自己能展出什麼', '去咖啡館看看展場', '鼓起勇氣拿出自己的作品'],
  },
  {
    id: 'tourist', name: '雜誌要來採訪', emoji: '📸', summary: '城裡的雜誌要來採訪小鎮，大家忙著把最好的一面拿出來。',
    prompt: '城裡的旅遊雜誌下週要來採訪小鎮。大家忙著打掃門面、想推薦的景點、練習在鏡頭前說話，也有人擔心小鎮出名後就不再寧靜。',
    notice: '旅遊雜誌下週要來採訪！一起把小鎮最美的一面拿出來！',
    roles: {
      mayor: '讓雜誌看到小鎮最好的一面', blogger: '搶在雜誌前先發一篇介紹', coffee: '準備一杯招牌咖啡給記者', florist: '用花把街道布置起來',
      artist: '畫一張小鎮的風景給雜誌', caretaker: '把公寓大廳整理得亮晶晶', ranger: '推薦松風山的步道',
    },
    generic: ['想想要推薦小鎮的哪裡', '把家門口整理乾淨', '練習在鏡頭前怎麼說話'],
  },
  {
    id: 'feud', name: '為了蓋橋吵翻天', emoji: '🌉', summary: '要不要在溪上蓋新橋，鎮上分成兩派吵個不停。',
    prompt: '鎮上正在討論要不要在溪上蓋一座新橋：贊成的人說方便，反對的人說會破壞風景。大家分成兩派，有人據理力爭、有人兩邊討好、有人想辦法讓大家和好。',
    notice: '溪上要不要蓋新橋？歡迎大家說說自己的想法。',
    roles: {
      mayor: '讓兩派好好坐下來談', ranger: '保護溪邊的風景', fisher: '別讓新橋嚇跑溪裡的魚', market: '爭取蓋橋讓客人多一點',
      caretaker: '算算蓋橋要花多少', postal: '爭取一條送信的捷徑', teacher: '當兩派之間的和事佬',
    },
    generic: ['想清楚自己贊不贊成蓋橋', '說服朋友站到自己這邊', '想辦法讓吵架的人和好'],
  },
  {
    id: 'rumor', name: '謠言滿天飛', emoji: '🗣️', summary: '不知道誰開始傳的，鎮上流言四起，大家都在猜真假。',
    prompt: '最近鎮上謠言滿天飛：誰欠了錢、誰說了誰的壞話、誰其實是從別的地方逃來的。大家都在猜哪句是真的，有人愛傳、有人想澄清、有人想抓出是誰在造謠。',
    notice: '最近謠言很多，聽到的事請先求證，別再亂傳了！',
    roles: { police: '查出謠言是從誰開始的', mayor: '讓大家別再亂傳話', blogger: '搶先爆料最新的八卦', librarian: '把每個謠言的真假查清楚' },
    generic: ['別讓自己被謠言牽著走', '問清楚聽到的事是真是假', '安慰被謠言傷到的人'],
  },
  {
    id: 'ghost', name: '圖書館鬧鬼', emoji: '👻', summary: '有人說半夜在圖書館看到白影，膽小的不敢出門，好奇的想去探險。',
    prompt: '最近有人說半夜在圖書館看到白色的影子、聽到奇怪的聲音。膽小的人晚上不敢出門，好奇的人想去探險，有人說是惡作劇，也有人信誓旦旦說自己真的看到了。',
    notice: '近日傳出圖書館鬧鬼，請大家別自己嚇自己，晚上早點回家。',
    roles: { librarian: '查清楚圖書館到底發生什麼事', police: '揪出裝神弄鬼的人', blogger: '寫一篇鬧鬼的獨家報導', teacher: '告訴大家世上沒有鬼', caretaker: '檢查圖書館的門窗和電線' },
    generic: ['晚上早點回家', '找朋友一起去圖書館壯膽', '弄清楚到底有沒有鬼'],
  },
  {
    id: 'treasure', name: '傳說的寶藏', emoji: '🗺️', summary: '有人在舊書裡找到藏寶圖，全鎮都在找寶藏。',
    prompt: '有人在圖書館的舊書裡發現一張藏寶圖，傳說小鎮的開拓者把寶藏埋在鎮上某處。大家都在找：有人組隊、有人偷偷行動、有人想獨吞，也有人覺得只是個玩笑。',
    notice: '聽說有藏寶圖！找寶藏請注意安全，別挖壞別人的花圃。',
    roles: { librarian: '查出藏寶圖是誰留下的', ranger: '在山上找寶藏的線索', dealer: '搶先把寶藏弄到手', mayor: '別讓找寶藏變成吵架', fisher: '在溪邊找找看', florist: '別讓人挖壞花圃' },
    generic: ['找出藏寶圖上的線索', '約朋友一起去找寶藏', '想想找到寶藏要做什麼'],
  },
  {
    id: 'lostcat', name: '走失的貓', emoji: '🐈', summary: '大家都認識的橘貓麻糬不見了，全鎮一起幫忙找。',
    prompt: '常在噴泉邊曬太陽、大家都認識的橘貓「麻糬」不見好幾天了。大家到處幫忙找：有人貼尋貓啟事、有人帶著零食四處叫，有人擔心得睡不著，也有人說貓自己會回來。',
    notice: '橘貓麻糬走失了！看到牠的人請告訴鎮長，謝謝大家！',
    roles: { mayor: '把麻糬平安找回來', florist: '看看麻糬有沒有躲在花房', fisher: '帶小魚乾到處找麻糬', postal: '送信時順便留意麻糬', blogger: '發一篇尋貓啟事', ranger: '到山上找找麻糬' },
    generic: ['帶點零食到處找麻糬', '問問鄰居有沒有看到麻糬', '在家門口放一碗水給麻糬'],
  },
  {
    id: 'heatwave', name: '熱浪來襲', emoji: '☀️', summary: '連續好幾天熱得不得了，大家躲進室內，脾氣也變差了。',
    prompt: '小鎮遇上了好幾天的熱浪，太陽毒辣、熱到受不了。大家想辦法消暑：躲進咖啡館、互相送冰飲、擔心老人家中暑，也有人熱得脾氣變得很差。',
    notice: '熱浪來襲！記得多喝水、少在大太陽下走動，互相關心喔！',
    roles: { coffee: '推出消暑的冰飲', firefighter: '提醒大家小心中暑', pastry: '做清涼的冰甜點', caretaker: '修好大樓的電風扇', mayor: '照顧好怕熱的老人家', fisher: '一大早趁涼去釣魚' },
    generic: ['找個涼快的地方待著', '送一杯冰飲給鄰居', '關心一下怕熱的人'],
  },
  {
    id: 'cleanup', name: '小鎮大掃除', emoji: '🧹', summary: '鎮長號召大掃除，有人拚命掃、有人邊掃邊聊，也有人偷懶躲起來。',
    prompt: '鎮長號召全鎮大掃除，要把街道、公園和溪邊打掃得乾乾淨淨。有人捲起袖子拚命掃、有人一邊掃一邊聊天、有人偷懶躲起來，也有人趁機把家裡的舊東西都清出來。',
    notice: '本週全鎮大掃除！一起把小鎮打掃得乾乾淨淨吧！',
    roles: {
      caretaker: '帶大家把公寓整理乾淨', ranger: '把山上步道的垃圾撿乾淨', fisher: '清乾淨溪邊的垃圾', florist: '把公園的花圃整理好',
      mayor: '帶頭拿起掃把', police: '抓亂丟垃圾的人', firefighter: '清出消防通道',
    },
    generic: ['把家門口掃乾淨', '幫鄰居搬走大型垃圾', '把家裡不要的東西整理出來'],
  },
]

/** 選單上分組顯示用：每個預設主題只屬於一組。 */
export const THEME_GROUPS: ReadonlyArray<{ label: string; ids: readonly string[] }> = [
  { label: '熱鬧活動', ids: ['festival', 'cooking', 'sports', 'fishing', 'art', 'tourist'] },
  { label: '人與人', ids: ['romance', 'election', 'feud', 'rumor'] },
  { label: '謎團事件', ids: ['mystery', 'treasure', 'ghost', 'lostcat'] },
  { label: '小鎮考驗', ids: ['shop', 'storm', 'heatwave', 'cleanup'] },
]

const clip = (text: string, limit: number) => [...text].slice(0, limit).join('')
export const cleanThemeText = (text: string) => clip(text.replace(/[\r\n\t「」"]/g, ' ').replace(/\s+/g, ' ').trim(), CUSTOM_THEME_LIMIT)

export const themePreset = (id: string | undefined) => THEME_PRESETS.find((preset) => preset.id === id)

/** 設定裡的主題能不能用（預設主題，或有內容的自訂主題）。 */
export function isThemeChoice(value: unknown): value is ThemeChoice {
  if (!value || typeof value !== 'object') return false
  const { id, text } = value as Partial<ThemeChoice>
  if (id === CUSTOM_THEME_ID) return typeof text === 'string' && cleanThemeText(text).length > 0
  return Boolean(themePreset(id))
}

/** 把選好的主題變成模擬裡用的樣子；沒選（日常）就是 null。 */
export function townThemeFor(choice: ThemeChoice | null | undefined, residents: readonly { id: string; role: ResidentRole }[]): TownTheme | null {
  if (!isThemeChoice(choice)) return null
  const preset = themePreset(choice.id)
  if (preset) {
    let next = 0
    const goals = Object.fromEntries(residents.map(({ id, role }) => [id, preset.roles[role] ?? preset.generic[next++ % preset.generic.length]]))
    // 主題裡寫死的名字換成這場遊戲做那個職業的人。
    return {
      id: preset.id, name: renameText(preset.name), emoji: preset.emoji, prompt: renameText(preset.prompt), notice: renameText(preset.notice),
      goals: Object.fromEntries(Object.entries(goals).map(([id, goal]) => [id, renameText(goal)])),
    }
  }
  const text = cleanThemeText(choice.text ?? '')
  return {
    id: CUSTOM_THEME_ID, name: text, emoji: '✨',
    prompt: `這陣子小鎮上大家最在意的事：${text}。每個人依自己的個性和身分，對這件事有不同的看法和做法。`,
    notice: clip(`這陣子鎮上的大事：${text}`, 40),
    goals: Object.fromEntries(residents.map(({ id }) => [id, clip(`想想自己能為「${text}」做什麼`, 40)])),
  }
}

/**
 * 預設主題在沒有 AI 時也看得出來的規則調整。自己寫的主題沒有規則，只影響 AI 和內心話。
 * 全是確定性的規則，不加新的亂數來源；沒有主題的小鎮完全不受影響。
 */
export interface ThemeRules {
  /** 停下來聊天的機會乘上多少。 */
  chat?: number
  /** 聊天長交情乘上多少。 */
  warmth?: number
  /** 吵起來的機會乘上多少。 */
  quarrel?: number
  /** 這幾天一定是這種天氣（熱浪）。 */
  weather?: 'sunny'
  /** 出事的機會乘上多少。 */
  incidents?: number
  /** 失竊、惡作劇、掉東西這幾種事件的權重乘上多少。 */
  theft?: number
  /** 臨時起意時，有機會去做跟主題有關的事。sceneId 'outdoor' 是街上。 */
  errand?: { sceneId: string; action: string; journal: string; chance: number; skipRoles?: readonly ResidentRole[]; untilDay?: number }
  /** 從第幾天（0 起算）開始颳暴風雨；前一天中午起天色轉陰。 */
  stormDay?: number
  /** 聊天時有幾成會聊到主題。 */
  topicChance?: number
  topics?: ReadonlyArray<{ label: string; lines: readonly [string, string] }>
  /** 沒有 AI 時內心話會想到的。 */
  thoughts?: readonly string[]
}

/** 暴風雨颳在第幾天（第 3 天）。 */
export const STORM_DAY = 2

export const THEME_RULES: Readonly<Record<string, ThemeRules>> = {
  festival: {
    chat: 1.3,
    errand: { sceneId: 'outdoor', action: '到噴泉廣場幫忙布置祭典', journal: '想去噴泉廣場幫忙布置祭典', chance: 0.45 },
    topicChance: 0.35,
    topics: [
      { label: '聊祭典的準備', lines: ['祭典那天你打算做什麼？', '還在想耶，你呢？'] },
      { label: '聊祭典的布置', lines: ['廣場的燈籠掛好了嗎？', '還差一點，等等一起去弄吧！'] },
      { label: '聊祭典的節目', lines: ['聽說祭典上會有表演！', '好期待，我一定要去看。'] },
      { label: '抱怨祭典好忙', lines: ['為了祭典，這幾天忙到腳都酸了。', '辛苦了，辦完就能好好休息了。'] },
    ],
    thoughts: ['祭典那天會有多少人來呢？', '燈籠要掛在哪裡才好看？', '祭典還有什麼我能幫忙的？', '好久沒這麼期待一件事了。'],
  },
  romance: {
    chat: 1.2, warmth: 1.5,
    errand: { sceneId: 'florist-interior', action: '去花房挑一束花', journal: '突然想去花房挑一束花', chance: 0.35, skipRoles: ['florist'] },
    topicChance: 0.3,
    topics: [
      { label: '聊鎮上誰喜歡誰', lines: ['你有沒有覺得最近鎮上的人都怪怪的？', '春天嘛，大家心情都不一樣了。'] },
      { label: '聊喜歡的人', lines: ['如果喜歡一個人，該怎麼開口？', '直接說出來，對方會懂的。'] },
      { label: '幫人牽線', lines: ['我覺得你們兩個很配耶！', '別、別亂說啦……'] },
    ],
    thoughts: ['剛剛那個眼神，是什麼意思呢？', '如果能多跟那個人說說話就好了。', '春天的風，讓人心裡癢癢的。', '要不要鼓起勇氣說出來呢……'],
  },
  mystery: {
    incidents: 2.5, theft: 2.5,
    errand: { sceneId: 'police-station', action: '去警察局問問案情', journal: '想去警察局問問案情有沒有進展', chance: 0.25, skipRoles: ['police'] },
    topicChance: 0.35,
    topics: [
      { label: '猜誰是犯人', lines: ['你覺得最近偷東西的是誰？', '不知道，可是我晚上都把門鎖好了。'] },
      { label: '交換線索', lines: ['我昨天看到有人在店門口晃來晃去。', '真的嗎？要不要告訴阿正？'] },
      { label: '擔心失竊', lines: ['我的東西會不會也被偷？', '別擔心，阿正一定會查出來的。'] },
    ],
    thoughts: ['到底是誰在偷東西？', '剛剛那個人，是不是有點可疑？', '出門前得再檢查一次門窗。', '要是我先找到線索就好了。'],
  },
  shop: {
    errand: { sceneId: 'market-interior', action: '去雜貨鋪捧場', journal: '想去雜貨鋪買點東西捧個場', chance: 0.5, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊雜貨鋪的生意', lines: ['雜貨鋪最近客人好少。', '我們多去買點東西吧。'] },
      { label: '替雜貨鋪出主意', lines: ['雜貨鋪要不要辦個特價日？', '好主意，去跟阿辰說說看！'] },
      { label: '擔心小鎮的店', lines: ['要是雜貨鋪關了，我們去哪買菜？', '所以更要幫忙撐下去。'] },
    ],
    thoughts: ['雜貨鋪今天有客人嗎？', '要不要順路去雜貨鋪買點東西？', '阿辰最近看起來好累。', '小鎮的店，少了哪一間都不行。'],
  },
  election: {
    chat: 1.4,
    errand: { sceneId: 'outdoor', action: '到布告欄看選舉的消息', journal: '想去布告欄看看選舉有什麼新消息', chance: 0.3 },
    topicChance: 0.35,
    topics: [
      { label: '聊誰會當鎮長', lines: ['你覺得下一任鎮長會是誰？', '我心裡有個人選，不過先保密。'] },
      { label: '拉票', lines: ['如果有人參選，你會支持誰？', '要看誰真的替大家著想。'] },
      { label: '聊想要的鎮長', lines: ['我希望新鎮長多辦點活動。', '我只希望路燈晚上會亮。'] },
    ],
    thoughts: ['誰最適合當鎮長呢？', '要不要乾脆自己出來選？', '大家好像都在比較誰人緣好。', '新的鎮長，會讓小鎮變成什麼樣子？'],
  },
  storm: {
    incidents: 1.3, stormDay: STORM_DAY,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪囤糧食', journal: '想趁暴風雨來之前去雜貨鋪囤點糧食', chance: 0.45, skipRoles: ['market'], untilDay: STORM_DAY },
    topicChance: 0.3,
    topics: [
      { label: '聊暴風雨', lines: ['聽說暴風雨快來了，你準備好了嗎？', '窗戶還沒補，等等就去弄。'] },
      { label: '互相照應', lines: ['暴風雨那天，要不要來我家一起躲？', '好啊，人多比較安心。'] },
      { label: '擔心暴風雨', lines: ['溪水會不會漲上來？', '別擔心，消防局的人都準備好了。'] },
    ],
    thoughts: ['天色看起來越來越不妙了。', '家裡的糧食夠撐幾天嗎？', '窗戶得再釘牢一點。', '獨居的鄰居不知道準備好了沒。'],
  },
  cooking: {
    chat: 1.1,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪挑比賽用的食材', journal: '想去雜貨鋪挑比賽要用的食材', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊比賽要做的菜', lines: ['你比賽要做什麼菜？', '祕密！到時候你就知道了。'] },
      { label: '交換食譜', lines: ['這道菜要怎麼做才好吃？', '火候是關鍵，我教你。'] },
      { label: '猜誰會贏', lines: ['你覺得誰會拿冠軍？', '我賭小米，那個甜點太犯規了。'] },
    ],
    thoughts: ['比賽那天要做什麼菜好呢？', '醬汁的味道還差一點。', '不知道評審喜歡什麼口味。', '別人的菜好像都很厲害……'],
  },
  sports: {
    chat: 1.2, quarrel: 1.2,
    errand: { sceneId: 'outdoor', action: '在街上練跑', journal: '突然想去街上練跑', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '找隊友', lines: ['拔河要不要跟我同一隊？', '好啊，我們一定贏！'] },
      { label: '聊練習', lines: ['你今天練了多久？', '腿好痠，可是好像跑得比較快了。'] },
      { label: '互相嗆聲', lines: ['賽跑那天我不會讓你的！', '哼，到時候看誰先到終點。'] },
    ],
    thoughts: ['今天的練習還不夠。', '起跑那一下要再快一點。', '拔河的隊友要找力氣大的。', '運動會那天會不會下雨？'],
  },
  fishing: {
    errand: { sceneId: 'outdoor', action: '到溪邊釣魚', journal: '想去溪邊碰碰運氣，釣條大魚', chance: 0.4, skipRoles: ['fisher'] },
    topicChance: 0.3,
    topics: [
      { label: '吹噓釣到的魚', lines: ['我昨天釣到一條這麼大的！', '你上次說的比這個還大。'] },
      { label: '請教釣魚', lines: ['釣魚到底有什麼訣竅？', '耐心，還有一點運氣。'] },
      { label: '打聽釣點', lines: ['哪裡比較容易釣到魚？', '這是祕密，不能說。'] },
    ],
    thoughts: ['今天會不會釣到大魚？', '魚餌好像該換一種。', '那條跑掉的魚，一定是最大的。', '溪邊的風好舒服。'],
  },
  art: {
    errand: { sceneId: 'cafe-interior', action: '去咖啡館看展場布置', journal: '想去咖啡館看看藝術展準備得怎樣', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '聊要展的作品', lines: ['你要展出什麼作品？', '還在想，好怕被笑。'] },
      { label: '聊靈感', lines: ['你都從哪裡找靈感？', '散步的時候，靈感會自己跑出來。'] },
      { label: '看不懂藝術', lines: ['藝術到底要怎麼看？', '喜歡就好，不用看懂。'] },
    ],
    thoughts: ['靈感到底在哪裡？', '這樣的作品，拿得出手嗎？', '好想看看大家都做了什麼。', '也許我也有一點藝術天分？'],
  },
  tourist: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '在街上整理門面', journal: '想去街上把小鎮整理得漂亮一點', chance: 0.35 },
    topicChance: 0.3,
    topics: [
      { label: '推薦景點', lines: ['記者來了要帶他去哪？', '當然是湖邊，夕陽最美。'] },
      { label: '擔心小鎮變了', lines: ['小鎮出名以後，會不會變得很吵？', '有點擔心，但生意會變好吧。'] },
      { label: '練習上鏡頭', lines: ['如果被拍到，要說什麼才好？', '就說這裡是最好的小鎮！'] },
    ],
    thoughts: ['記者會喜歡這裡嗎？', '要穿哪件衣服上鏡頭呢？', '小鎮最美的是哪裡？', '出名了，還會是原本的小鎮嗎？'],
  },
  feud: {
    chat: 1.2, quarrel: 1.8,
    errand: { sceneId: 'outdoor', action: '到溪邊看預定蓋橋的地方', journal: '想去溪邊看看預定蓋橋的地方', chance: 0.25 },
    topicChance: 0.4,
    topics: [
      { label: '爭論蓋橋', lines: ['你贊成蓋橋嗎？', '當然反對！那片風景多美。'] },
      { label: '拉攏站邊', lines: ['你站哪一邊？', '我還在想，兩邊都有道理。'] },
      { label: '想讓大家和好', lines: ['大家為了一座橋吵成這樣，值得嗎？', '是啊，鄰居比橋重要。'] },
    ],
    thoughts: ['蓋橋到底是好是壞？', '剛剛那個人的說法，好像也有道理。', '為什麼一座橋能讓大家吵成這樣？', '再吵下去，鄰居都要變仇人了。'],
  },
  rumor: {
    chat: 1.3, quarrel: 1.3,
    errand: { sceneId: 'library-interior', action: '去圖書館查證聽到的事', journal: '想去圖書館查查聽到的事是不是真的', chance: 0.2, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '傳八卦', lines: ['你有沒有聽說那件事？', '聽了，可是真的假的？'] },
      { label: '澄清謠言', lines: ['那個謠言根本不是真的！', '我就知道，誰在亂傳啊。'] },
      { label: '猜謠言的源頭', lines: ['到底是誰開始傳的？', '我有點懷疑某個人……'] },
    ],
    thoughts: ['剛剛聽到的那件事，是真的嗎？', '我是不是也被說了什麼？', '到底是誰在傳這些話？', '聽到的事，還是先別說出去吧。'],
  },
  ghost: {
    incidents: 1.3, theft: 1.5,
    errand: { sceneId: 'library-interior', action: '去圖書館看看鬧鬼的地方', journal: '壯著膽子想去圖書館看看鬧鬼的地方', chance: 0.3, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '聊鬼故事', lines: ['你聽說圖書館的白影了嗎？', '別說了，我晚上會睡不著！'] },
      { label: '不信有鬼', lines: ['世上哪有鬼，一定是有人惡作劇。', '那你今晚敢一個人去嗎？'] },
      { label: '約去探險', lines: ['今晚要不要一起去圖書館探險？', '……你先走前面。'] },
    ],
    thoughts: ['剛剛那個聲音是什麼？', '世上真的有鬼嗎？', '晚上還是早點回家好了。', '說不定只是一隻貓。'],
  },
  treasure: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '在街上找寶藏的線索', journal: '想去街上找找藏寶圖上的線索', chance: 0.4 },
    topicChance: 0.35,
    topics: [
      { label: '交換寶藏線索', lines: ['藏寶圖上那棵樹，會不會是噴泉旁那棵？', '有可能！等等一起去看。'] },
      { label: '組隊找寶藏', lines: ['要不要一起找寶藏？找到對分。', '好，可是不准偷跑。'] },
      { label: '懷疑寶藏', lines: ['寶藏真的存在嗎？', '管它的，找的過程也很好玩。'] },
    ],
    thoughts: ['寶藏到底埋在哪裡？', '那個記號，好像在哪裡看過。', '要是被別人先找到怎麼辦？', '找到寶藏的話，第一個要告訴誰？'],
  },
  lostcat: {
    errand: { sceneId: 'outdoor', action: '在街上找麻糬', journal: '想去街上找找走失的麻糬', chance: 0.45 },
    topicChance: 0.35,
    topics: [
      { label: '問有沒有看到麻糬', lines: ['你有看到麻糬嗎？', '沒有耶，我也很擔心。'] },
      { label: '想念麻糬', lines: ['麻糬以前最愛在噴泉邊睡午覺。', '對啊，好想念牠。'] },
      { label: '互相打氣', lines: ['麻糬一定會回來的。', '嗯，我們再找找看。'] },
    ],
    thoughts: ['麻糬現在會不會肚子餓？', '剛剛那個橘色的影子是不是牠？', '今天也要多走幾條巷子找找。', '貓最後都會回家的吧。'],
  },
  heatwave: {
    weather: 'sunny', chat: 0.8, quarrel: 1.5,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館吹冷氣喝冰的', journal: '熱得受不了，想去咖啡館喝杯冰的', chance: 0.4, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '抱怨好熱', lines: ['好熱喔，熱到不想動。', '我已經融化了。'] },
      { label: '交換消暑妙招', lines: ['你都怎麼消暑？', '吃冰！一天三支。'] },
      { label: '擔心怕熱的人', lines: ['獨居的老人家還好嗎？', '等等一起去看看吧。'] },
    ],
    thoughts: ['好熱……什麼都不想做。', '冰箱裡還有冰嗎？', '這種天氣，脾氣都變差了。', '要記得多喝水。'],
  },
  cleanup: {
    errand: { sceneId: 'outdoor', action: '在街上掃地撿垃圾', journal: '捲起袖子，想去街上掃地撿垃圾', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '分工打掃', lines: ['等等你掃這邊，我掃那邊。', '好，掃完一起喝飲料！'] },
      { label: '抱怨亂丟垃圾', lines: ['怎麼會有人把垃圾丟在這裡？', '太過分了，抓到要罰他。'] },
      { label: '打掃的成就感', lines: ['掃乾淨以後，小鎮看起來好舒服。', '對啊，辛苦是值得的。'] },
    ],
    thoughts: ['那個角落還沒掃到。', '乾淨的街道，走起來就是不一樣。', '又是誰亂丟垃圾？', '掃完要好好洗個澡。'],
  },
}

const renamedRules = new Map<string, { version: number; rules: ThemeRules }>()
/** 主題的規則；聊天話題和內心話裡寫死的名字換成這場遊戲做那個職業的人。 */
export function themeRules(theme: Pick<TownTheme, 'id'> | undefined): ThemeRules | undefined {
  const rules = theme ? THEME_RULES[theme.id] : undefined
  if (!theme || !rules) return rules
  const cached = renamedRules.get(theme.id)
  if (cached?.version === castVersion()) return cached.rules
  const next: ThemeRules = {
    ...rules,
    ...(rules.topics ? { topics: rules.topics.map(({ label, lines }) => ({ label: renameText(label), lines: [renameText(lines[0]), renameText(lines[1])] as const })) } : {}),
    ...(rules.thoughts ? { thoughts: rules.thoughts.map(renameText) } : {}),
  }
  renamedRules.set(theme.id, { version: castVersion(), rules: next })
  return next
}

/** 沒有 AI 時，內心話會想到的主題句；自己寫的主題用通用的說法。 */
export function themeThoughtsFor(theme: Pick<TownTheme, 'id' | 'name'> | undefined): readonly string[] {
  if (!theme) return []
  return themeRules(theme)?.thoughts ?? [`${theme.name}……鎮上大家好像都很在意。`, `說到${theme.name}，我能做點什麼呢？`, `大家對${theme.name}的看法好像都不一樣。`]
}

/** 有主題時的天氣：暴風雨主題在那一天一定颳暴風雨，前一天下午起天色轉陰；熱浪天天大太陽。 */
export function themedWeather<W extends string>(theme: Pick<TownTheme, 'id'> | undefined, minutes: number, base: W): W | 'storm' | 'cloudy' | 'sunny' {
  const fixed = themeRules(theme)?.weather
  if (fixed) return fixed
  const day = themeRules(theme)?.stormDay
  if (day === undefined) return base
  const today = Math.floor(minutes / 1440)
  const minute = minutes % 1440
  if (today === day && minute >= 360) return 'storm'
  if ((today === day - 1 && minute >= 720) || (today === day && minute < 360)) return base === 'sunny' || base === 'fog' ? 'cloudy' : base
  return base
}
