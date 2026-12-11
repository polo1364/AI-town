/**
 * 小鎮裡流傳的消息：可能是玩家悄悄告訴某位居民的，也可能是居民自己想分享的事。
 * 居民聊天時，會把對方還不知道的最新消息說出來，消息就這樣一個傳一個。
 * 這裡全是確定性的規則（不擲骰子），同樣的聊天順序一定傳出同樣的結果。
 */

export interface NewsItem {
  id: number
  text: string
  /** 跟消息有關的地點（可省略）。 */
  sceneId: string | null
  /** 跟消息有關的模擬時間（絕對分鐘，可省略）。 */
  at: number | null
  /** 最早說出這件事的人：居民 id、'player'（玩家的悄悄話）或 'board'（貼在布告欄上的公告）。 */
  origin: string
  createdAt: number
  /** 誰知道這件事、從誰那裡聽來、什麼時候聽到。 */
  heard: Record<string, { from: string; at: number }>
  /** 消息說的是哪位居民（例如新搬來的鄰居）。 */
  aboutId?: string
  /** 壞心眼的人編出來的謠言（說的是 aboutId 那個人的壞話）。 */
  rumor?: boolean
  /** 祕密：知道的人放在心裡，聊天時不會傳出去（小說劇場裡劇本告訴某個角色的事）。 */
  secret?: boolean
}

export interface NewsState {
  timeMinutes: number
  news: NewsItem[]
  newsSeq: number
}

export const NEWS_LIMIT = 12
/** 消息流傳兩天後就沒人再提了。 */
export const NEWS_LIFETIME = 2 * 1440
/** 有時間的消息，過了那個時間兩小時後也不再提。 */
const EVENT_AFTERGLOW = 120
export const NEWS_TEXT_LIMIT = 40
/** 貼在布告欄上的公告：一開始沒人知道，居民路過看到才知道。 */
export const BOARD_ORIGIN = 'board'

export const cleanNewsText = (text: string) => [...text.replace(/[\r\n\t「」"]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, NEWS_TEXT_LIMIT).join('')

export function isFresh(item: NewsItem, now: number) {
  return now < item.createdAt + NEWS_LIFETIME && (item.at === null || now < item.at + EVENT_AFTERGLOW)
}

const DAY_WORDS: Record<string, readonly [number, string]> = {
  大後天: [3, ''], 後天: [2, ''], 明天: [1, ''], 明日: [1, ''], 明早: [1, '早上'], 明晚: [1, '晚上'],
  今天: [0, ''], 今日: [0, ''], 今早: [0, '早上'], 今晚: [0, '晚上'], 昨天: [-1, ''], 昨日: [-1, ''], 昨晚: [-1, '晚上'], 前天: [-2, ''],
}
const DAY_NAMES: Record<number, string> = { 3: '大後天', 2: '後天', 1: '明天', 0: '今天', [-1]: '昨天', [-2]: '前天' }
const DAY_WORD = /(?<!聰)(?:大後天|後天|明天|明日|明早|明晚|今天|今日|今早|今晚|昨天|昨日|昨晚|前天)/g

/**
 * 消息裡的「今天、明天、後天」是照說出口那天寫的；過了幾天再看、再轉述，要換成當天的說法
 * （第一天貼的「明天休市」，第二天看是「今天休市」）。
 */
export function newsTextAt(item: Pick<NewsItem, 'text' | 'createdAt'>, now: number): string {
  const passed = Math.floor(now / 1440) - Math.floor(item.createdAt / 1440)
  if (passed <= 0) return item.text
  return item.text.replace(DAY_WORD, (word) => {
    const [offset, part] = DAY_WORDS[word]
    const day = offset - passed
    return `${DAY_NAMES[day] ?? `${-day} 天前`}${part}`
  })
}

/** 某位居民知道、而且還新鮮的消息，最新的在前面。 */
export function newsKnownBy(state: Pick<NewsState, 'news'>, residentId: string, now: number): NewsItem[] {
  return state.news.filter((item) => item.heard[residentId] && isFresh(item, now)).sort((left, right) => right.id - left.id)
}

/** 新增一則消息（會直接修改傳入的狀態，呼叫端負責先複製）。 */
export function createNews(state: NewsState, input: { text: string; sceneId?: string | null; at?: number | null; origin: string; tellIds: readonly string[]; aboutId?: string; rumor?: boolean; secret?: boolean }): NewsItem | null {
  const text = cleanNewsText(input.text)
  if (!text || (!input.tellIds.length && input.origin !== BOARD_ORIGIN)) return null
  state.newsSeq += 1
  const heard = Object.fromEntries(input.tellIds.map((id) => [id, { from: input.origin, at: state.timeMinutes }]))
  const item: NewsItem = {
    id: state.newsSeq, text, sceneId: input.sceneId ?? null, at: input.at ?? null,
    origin: input.origin, createdAt: state.timeMinutes, heard,
    ...(input.aboutId ? { aboutId: input.aboutId } : {}),
    ...(input.rumor ? { rumor: true } : {}),
    ...(input.secret ? { secret: true } : {}),
  }
  state.news = [...state.news.filter((other) => isFresh(other, state.timeMinutes)), item].slice(-NEWS_LIMIT)
  return item
}

/** 說話的人把對方還不知道的最新消息告訴對方（祕密不說）；沒有可說的就回傳 null。 */
export function shareNews(state: NewsState, tellerId: string, listenerId: string): NewsItem | null {
  const item = newsKnownBy(state, tellerId, state.timeMinutes).find((candidate) => !candidate.secret && !candidate.heard[listenerId])
  if (!item) return null
  const updated: NewsItem = { ...item, heard: { ...item.heard, [listenerId]: { from: tellerId, at: state.timeMinutes } } }
  state.news = state.news.map((other) => other.id === item.id ? updated : other)
  return updated
}
