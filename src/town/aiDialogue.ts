import { friendshipLabel, friendshipOf, pairKey } from '../simulation/interactions'
import { townSituation } from '../simulation/incidents'
import { newsTextAt } from '../simulation/news'
import { dayOf } from '../simulation/plans'
import { scriptGoalOf, storyStyle } from '../story/storyMode'
import type { TownSimulationState } from '../simulation/townSimulation'
import { aiOf, personaOf, placeNames, storyPlaceOf } from './personas'
import { townFetch } from './townFetch'

/**
 * 居民閒聊的 AI 台詞。模擬本身仍然決定誰、何時、在哪裡聊天（可重現）；
 * 這裡只在聊天開始時向本機 /api/talk 要一段對話，回來後依真實時間逐句播放。
 * 沒有金鑰、離線或回應太慢時，自動退回模擬內建的台詞。
 */

export interface AiLine { speakerId: string; text: string }
export type AiDialogueMode = 'checking' | 'on' | 'off' | 'unavailable'

interface Conversation {
  key: string
  residentIds: [string, string]
  firstSpeakerId: string
  requestedAt: number
  status: 'pending' | 'ready' | 'failed'
  lines: AiLine[]
  readyAt: number
  chatActive: boolean
}

/** 等 AI 回應的上限；超過就改用內建台詞。 */
export const PENDING_TIMEOUT_MS = 6000
const MAX_PENDING = 2
const STORAGE_KEY = 'town-ai-dialogue'

export const lineDuration = (text: string) => Math.min(4200, Math.max(2200, 1400 + [...text].length * 110))

const clock = (minutes: number) => {
  const day = ((Math.floor(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`
}

export const chatKey = (left: string, right: string, startedAt: number) => `${pairKey(left, right)}@${startedAt}`

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export class AiDialogueDirector {
  private conversations = new Map<string, Conversation>()
  private latestByResident = new Map<string, string>()
  private listeners = new Set<() => void>()
  private enabledByUser: boolean
  private available: boolean | null = null
  private fetcher: Fetch
  private clock: () => number
  /** 小鎮暫停時 AI 台詞的時間也停住：暫停開始的時刻，以及到目前為止總共停了多久。 */
  private pausedAt: number | null = null
  private pausedTotal = 0
  private storage: Pick<Storage, 'getItem' | 'setItem'> | null
  generation = 0
  /** AI 台詞回來時通知（居民會記住聊了什麼）。 */
  onLines: ((lines: AiLine[]) => void) | null = null
  /** 居民此刻心裡想的事（由居民的「腦」提供），聊天時帶進對話，讓想法和對話互相接得上。 */
  mindSource: ((residentId: string, partnerId: string, partnerName: string, timeMinutes: number) => string) | null = null

  constructor(options: { fetch?: Fetch; now?: () => number; storage?: Pick<Storage, 'getItem' | 'setItem'> | null } = {}) {
    this.fetcher = options.fetch ?? townFetch
    this.clock = options.now ?? (() => performance.now())
    this.storage = options.storage === undefined ? (typeof localStorage === 'undefined' ? null : localStorage) : options.storage
    this.enabledByUser = this.storage?.getItem(STORAGE_KEY) !== 'off'
  }

  get mode(): AiDialogueMode {
    if (this.available === null) return 'checking'
    if (!this.available) return 'unavailable'
    return this.enabledByUser ? 'on' : 'off'
  }

  private get active() { return this.available === true && this.enabledByUser }

  /** 台詞用的時間：小鎮暫停的那段不算，暫停時泡泡停在同一句。 */
  private now() { return (this.pausedAt ?? this.clock()) - this.pausedTotal }

  setPaused(paused: boolean) {
    if (paused && this.pausedAt === null) this.pausedAt = this.clock()
    else if (!paused && this.pausedAt !== null) { this.pausedTotal += this.clock() - this.pausedAt; this.pausedAt = null }
  }

  /** 玩家有沒有打開 AI 開關（居民思考也跟著這個開關）。 */
  get userEnabled() { return this.enabledByUser }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit() { for (const listener of this.listeners) listener() }

  /** 問本機伺服器有沒有設定好 AI；正式打包（沒有伺服器）時會得到 404，視為不可用。 */
  async checkAvailability() {
    try {
      const response = await this.fetcher('/api/talk/status')
      const body = response.ok ? await response.json() as { enabled?: boolean } : null
      this.available = Boolean(body?.enabled)
    } catch {
      this.available = false
    }
    this.emit()
  }

  setEnabled(enabled: boolean) {
    this.enabledByUser = enabled
    this.storage?.setItem(STORAGE_KEY, enabled ? 'on' : 'off')
    if (!enabled) this.reset()
    this.emit()
  }

  reset() {
    this.conversations.clear()
    this.latestByResident.clear()
    this.generation += 1
  }

  has(key: string) { return this.conversations.has(key) }

  lineFor(key: string): AiLine | undefined {
    const conversation = this.conversations.get(key)
    return conversation?.status === 'ready' ? conversation.lines[0] : undefined
  }

  /** 每次模擬更新後呼叫：替新開始的聊天要台詞，並記下哪些聊天已經結束。 */
  observe(simulation: TownSimulationState) {
    const activeKeys = new Set<string>()
    for (const resident of simulation.residents) {
      const interaction = resident.interaction
      if (interaction?.kind !== 'chat' || resident.id > interaction.partnerId) continue
      const key = chatKey(resident.id, interaction.partnerId, interaction.startedAt)
      activeKeys.add(key)
      if (!this.active || this.conversations.has(key)) continue
      const partner = simulation.residents.find(({ id }) => id === interaction.partnerId)
      if (!partner) continue
      const pending = [...this.conversations.values()].filter(({ status }) => status === 'pending').length
      if (pending >= MAX_PENDING) continue
      this.request(simulation, resident, partner, key)
    }
    for (const conversation of this.conversations.values()) {
      conversation.chatActive = activeKeys.has(conversation.key)
      if (!conversation.chatActive && this.finished(conversation)) this.forget(conversation)
    }
  }

  private finished(conversation: Conversation) {
    const now = this.now()
    if (conversation.status === 'failed') return true
    if (conversation.status === 'pending') return now - conversation.requestedAt > PENDING_TIMEOUT_MS
    return now >= conversation.readyAt + conversation.lines.reduce((total, { text }) => total + lineDuration(text), 0)
  }

  private forget(conversation: Conversation) {
    this.conversations.delete(conversation.key)
    for (const id of conversation.residentIds) {
      if (this.latestByResident.get(id) === conversation.key) this.latestByResident.delete(id)
    }
  }

  private request(simulation: TownSimulationState, a: TownSimulationState['residents'][number], b: TownSimulationState['residents'][number], key: string) {
    // 模擬的內建台詞決定誰先開口，AI 版本沿用同一個順序。
    const [first, second] = [a, b].sort((left, right) => (left.speech?.from ?? 0) - (right.speech?.from ?? 0))
    const conversation: Conversation = {
      key, residentIds: [first.id, second.id], firstSpeakerId: first.id, requestedAt: this.now(),
      status: 'pending', lines: [], readyAt: 0, chatActive: true,
    }
    this.conversations.set(key, conversation)
    this.latestByResident.set(first.id, key)
    this.latestByResident.set(second.id, key)
    const value = friendshipOf(simulation, first.id, second.id)
    const newsId = first.interaction?.newsId
    const newsItem = newsId === undefined ? undefined : simulation.news.find(({ id }) => id === newsId)
    const newsText = newsItem ? newsTextAt(newsItem, simulation.timeMinutes) : null
    const recent = simulation.journal
      .filter(({ residentIds }) => residentIds.includes(first.id) || residentIds.includes(second.id))
      .slice(1, 5)
      .map(({ text }) => text.slice(0, 80))
    if (first.interaction?.sharedHistory) {
      recent.unshift(`${first.name}記得：${first.interaction.sharedHistory}`.slice(0, 80))
      recent.splice(4)
    }
    const minds = [this.mindSource?.(first.id, second.id, second.name, simulation.timeMinutes) ?? '', this.mindSource?.(second.id, first.id, first.name, simulation.timeMinutes) ?? '']
    const body = {
      speakers: [first, second].map(({ id, name }) => {
        // 小說劇場：今天的劇本目標也讓聊天知道。
        const goal = scriptGoalOf(simulation.story, id, dayOf(simulation.timeMinutes))
        return { id, name, persona: personaOf(id), ...(goal ? { goal: goal.slice(0, 40) } : {}) }
      }),
      // 兩位各自的 AI：不同家時，每家只替自己的居民說話。
      ais: [aiOf(first.id), aiOf(second.id)],
      place: (storyPlaceOf(first.sceneId)?.name ?? placeNames[first.sceneId] ?? '小鎮').slice(0, 16),
      time: clock(simulation.timeMinutes),
      topic: (first.interaction?.topic ?? '閒聊').slice(0, 16),
      friendship: { value, label: friendshipLabel(value) },
      recent,
      example: [first.speech?.text ?? '你好呀。', second.speech?.text ?? '你好！'].map((text) => text.slice(0, 40)),
      // 這段聊天在傳消息：讓 AI 寫的對話也講到這件事。
      ...(newsText ? { news: newsText.slice(0, 60) } : {}),
      // 兩個人各自心裡正在想的事：想了什麼，見面就可能說出口。
      ...(minds.some(Boolean) ? { minds: minds.map((text) => text.slice(0, 100)) } : {}),
      // 天氣與小鎮正在發生的事：下雨天會聊到雨，出事時會關心一下。
      ...townSituation(simulation),
      // 小說劇場：聊天的語氣照書走。
      ...storyStyle(simulation.story),
    }
    const generation = this.generation
    void this.fetcher('/api/talk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(async (response) => {
        if (generation !== this.generation) return
        if (response.status === 503) this.available = false
        const data = response.ok ? await response.json() as { lines?: AiLine[] } : null
        const lines = (data?.lines ?? []).filter((line) => conversation.residentIds.includes(line.speakerId) && typeof line.text === 'string')
        if (lines.length < 2 || this.now() - conversation.requestedAt > PENDING_TIMEOUT_MS) conversation.status = 'failed'
        else {
          Object.assign(conversation, { status: 'ready', lines, readyAt: this.now() })
          this.onLines?.(lines)
        }
      })
      .catch(() => { conversation.status = 'failed' })
      .finally(() => { if (generation === this.generation) this.emit() })
  }

  /**
   * 居民現在頭上要顯示的 AI 台詞。
   * 回傳 undefined 表示沒有 AI 對話，照用模擬的內建台詞；null 表示這時候不說話。
   */
  speechFor(residentId: string, now = this.now()): string | null | undefined {
    const key = this.latestByResident.get(residentId)
    const conversation = key ? this.conversations.get(key) : undefined
    if (!conversation) return undefined
    if (conversation.status === 'failed') return undefined
    if (conversation.status === 'pending') {
      if (now - conversation.requestedAt > PENDING_TIMEOUT_MS) return undefined
      return residentId === conversation.firstSpeakerId ? '…' : null
    }
    let start = conversation.readyAt
    for (const line of conversation.lines) {
      const end = start + lineDuration(line.text)
      if (now < end) return line.speakerId === residentId ? line.text : null
      start = end
    }
    // 台詞播完但模擬裡的聊天還沒結束：安靜站著，不再跳回內建台詞。
    return conversation.chatActive ? null : undefined
  }
}

export const aiDialogue = new AiDialogueDirector()
