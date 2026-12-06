import type { JournalKind } from '../simulation/interactions'

/** 日誌裡的一則：小鎮發生的事（模擬的日誌）或居民換了在做的事。 */
export interface TownEvent {
  id: number
  residentId: string
  residentIds: string[]
  kind: JournalKind | 'action'
  text: string
  time: string
  day: number
  chatKey?: string
  /** 同一件事的幾則共用（例如事件的通報、到場、解決）。 */
  ref?: string
}

export const EVENT_LIMIT = 300

export const kindIcons: Record<TownEvent['kind'], string> = {
  chat: '💬', greet: '👋', service: '🛍️', quarrel: '💢', thought: '💭', decision: '🔀', impulse: '✨',
  news: '📰', board: '📌', move: '🧳', event: '•', action: '🚶', weather: '🌦️', incident: '🚨', leisure: '🌿', scheme: '😈',
}

/** 每一類事情的中文名稱（畫面上的小標籤）。 */
export const kindLabels: Record<TownEvent['kind'], string> = {
  chat: '聊天', greet: '打招呼', service: '店裡', quarrel: '吵架', thought: '心裡話', decision: '改主意', impulse: '臨時起意',
  news: '消息', board: '公告', move: '搬家', event: '小事', action: '行動', weather: '天氣', incident: '事件', leisure: '休閒', scheme: '使壞',
}

/** 「今日動態」只放這幾類；打招呼、買東西、走來走去、重複的心裡話都收在完整日誌裡。 */
export const KEY_KINDS: ReadonlySet<TownEvent['kind']> = new Set(['chat', 'quarrel', 'news', 'board', 'move', 'incident', 'weather', 'leisure', 'scheme', 'decision', 'event'])

/** 整理過、可以直接顯示的一則。 */
export interface DigestItem {
  id: number
  kind: TownEvent['kind']
  icon: string
  text: string
  time: string
  day: number
  residentId: string
  residentIds: string[]
  /** 同一則消息後來又傳給了幾個人。 */
  spread?: number
  /** 事件：通報、到場、解決的時間。 */
  stages?: Array<{ label: string; time: string }>
  status?: 'reported' | 'handling' | 'resolved'
  /** 事件處理完的結果。 */
  outcome?: string
}

const LEADING_EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic}))*)\s*/u
/** 文字開頭的表情符號拿出來當圖示，避免「🚨🔎」「🌦️🌦️」重疊。 */
export function splitIcon(text: string, fallback: string): { icon: string; text: string } {
  const match = text.match(LEADING_EMOJI)
  return match ? { icon: match[1], text: text.slice(match[0].length) } : { icon: fallback, text }
}

const leisureIcon = (text: string) => /划船/.test(text) ? '🚣' : /山|風景/.test(text) ? '⛰️' : /釣魚/.test(text) ? '🎣' : /野餐/.test(text) ? '🧺' : /逛|小吃|市集/.test(text) ? '🛍️' : /散步|湖邊/.test(text) ? '🌊' : /躲雨/.test(text) ? '☂️' : '🌿'
const quoted = (text: string) => text.match(/：「(.+)」$/)?.[1]

/**
 * 把日誌整理成好讀的樣子（新的在前）：
 * - 同一件事件的通報、到場、解決合成一則，顯示處理進度；
 * - 同一天同一則消息一個傳一個，只留第一次，後面記「又傳給幾個人」；
 * - 同一個人同一天重複的心裡話只留最新一次；
 * - 開頭的表情符號變成圖示。
 */
export function digestEvents(events: readonly TownEvent[]): DigestItem[] {
  const incidents = new Map<string, TownEvent[]>()
  for (const event of events) if (event.ref) incidents.set(event.ref, [event, ...(incidents.get(event.ref) ?? [])])
  const incidentTitles = new Set<string>()
  for (const group of incidents.values()) {
    const title = splitIcon(group[0].text, '').text.split('！')[0]
    if (title) incidentTitles.add(title)
  }
  // 每則消息最早的那一次（events 是新的在前，所以最後看到的就是最早的）。
  const newsKey = (event: TownEvent) => {
    const message = event.kind === 'news' ? quoted(event.text) : undefined
    return message ? `${event.day}|${message}` : undefined
  }
  const newsGroups = new Map<string, { earliest: number; count: number }>()
  for (const event of events) {
    const key = newsKey(event)
    if (!key) continue
    const group = newsGroups.get(key) ?? { earliest: event.id, count: 0 }
    group.earliest = event.id
    group.count += 1
    newsGroups.set(key, group)
  }
  const seenThoughts = new Set<string>()
  const seenRefs = new Set<string>()
  const result: DigestItem[] = []
  for (const event of events) {
    const base = { id: event.id, kind: event.kind, time: event.time, day: event.day, residentId: event.residentId, residentIds: event.residentIds }
    if (event.ref && incidents.has(event.ref)) {
      const group = incidents.get(event.ref)!
      // 放在通報的時間點（照時間排），後面的到場、解決併進這一則。
      if (event !== group[0] || seenRefs.has(event.ref)) continue
      seenRefs.add(event.ref)
      const report = splitIcon(group[0].text, kindIcons.incident)
      const arrived = group.find(({ text }) => text.includes('開始處理'))
      const done = group.find((item, index) => index > 0 && item !== arrived && /^(✅|…)/.test(item.text))
      const stages = [{ label: '通報', time: group[0].time }]
      if (arrived) stages.push({ label: '到場', time: arrived.time })
      if (done) stages.push({ label: done.text.startsWith('✅') ? '解決' : '結束', time: done.time })
      result.push({
        ...base, residentId: group[0].residentId, residentIds: group[0].residentIds, time: group[0].time,
        icon: report.icon, text: report.text.split('！')[0], stages,
        status: done ? 'resolved' : arrived ? 'handling' : 'reported',
        ...(done ? { outcome: splitIcon(done.text, '').text } : {}),
      })
      continue
    }
    const key = newsKey(event)
    if (key) {
      const group = newsGroups.get(key)!
      // 事件的消息不另外列，事件那一則已經寫了。
      if (incidentTitles.has(quoted(event.text) ?? '') || group.earliest !== event.id) continue
      result.push({ ...base, ...splitIcon(event.text, kindIcons.news), ...(group.count > 1 ? { spread: group.count - 1 } : {}) })
      continue
    }
    if (event.kind === 'thought') {
      const thoughtKey = `${event.day}|${event.residentId}|${event.text.replace(/^.*?心想：/, '')}`
      if (seenThoughts.has(thoughtKey)) continue
      seenThoughts.add(thoughtKey)
    }
    const fallback = event.kind === 'leisure' ? leisureIcon(event.text) : kindIcons[event.kind]
    result.push({ ...base, ...splitIcon(event.text, fallback) })
  }
  return result
}

/** 今天值得一看的動態（新的在前）。 */
export function todayDigest(events: readonly TownEvent[], day: number) {
  return digestEvents(events.filter((event) => event.day === day && KEY_KINDS.has(event.kind)))
}

const headlineRank: Partial<Record<TownEvent['kind'], number>> = { incident: 6, move: 5, scheme: 4, quarrel: 4, board: 3, weather: 2, chat: 1, news: 1 }
/** 今天的頭條：最嚴重、最新的一件事（進行中的事件最優先）。 */
export function pickHeadline(items: readonly DigestItem[]): DigestItem | undefined {
  let best: DigestItem | undefined
  let bestScore = 0
  for (const item of items) {
    const score = (headlineRank[item.kind] ?? 0) + (item.kind === 'incident' && item.status !== 'resolved' ? 2 : 0)
    if (score > bestScore) { best = item; bestScore = score }
  }
  return best
}
