/**
 * 這場遊戲的主題：開新遊戲時選一種（或自己打一句話），讓居民這幾天繞著這件事過日子。
 *
 * 主題會：
 * - 寫進每一次 AI 思考和說話的提示（排行程、改主意、內心話、聊天、睡前回想）；
 * - 開場時由鎮長貼成第一張公告；
 * - 給每位居民一個跟主題有關的小目標。
 */
import type { ResidentRole } from './residents'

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
    return { id: preset.id, name: preset.name, emoji: preset.emoji, prompt: preset.prompt, notice: preset.notice, goals }
  }
  const text = cleanThemeText(choice.text ?? '')
  return {
    id: CUSTOM_THEME_ID, name: text, emoji: '✨',
    prompt: `這陣子小鎮上大家最在意的事：${text}。每個人依自己的個性和身分，對這件事有不同的看法和做法。`,
    notice: clip(`這陣子鎮上的大事：${text}`, 40),
    goals: Object.fromEntries(residents.map(({ id }) => [id, clip(`想想自己能為「${text}」做什麼`, 40)])),
  }
}
