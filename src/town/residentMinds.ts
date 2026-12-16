import type { MapProject } from '../domain/mapProject'
import { townSituation } from '../simulation/incidents'
import { bondOf, memoryLine, rememberedNeighbors } from '../simulation/relationshipMemory'
import { newsKnownBy, newsTextAt } from '../simulation/news'
import { dayOf, onShift, shopsOf, type DecisionInput, type PlanInput, type WhisperInput } from '../simulation/plans'
import { allResidentDefinitions, definitionOf } from '../simulation/residents'
import { activePlan, type TownSimulationState } from '../simulation/townSimulation'
import type { AiLine } from './aiDialogue'
import { aiOf, aiPlaceScenes, personaOf, placeNames, placeUseOf, storyPlaceOf, workOf } from './personas'
import { chapterCast, chapterFor, scriptGoalOf, STORY_ORIGIN, storyStyle } from '../story/storyMode'
import { townFetch } from './townFetch'

/**
 * 居民會思考：記得自己做過、看到、聽到的事；每晚 21:00 後回想一天寫成心得與目標；
 * 每天依心得、目標與記憶替自己排行程。記憶存在瀏覽器裡，關掉再開仍記得。
 *
 * 「生活天數」(lifeDay) 跨工作階段累加：每次打開小鎮，模擬從第 1 天重新開始，
 * 但居民的記憶接續上一次的最後一天。
 */

export interface Memory { day: number; clock: string; text: string; kind: 'event' | 'chat' | 'action' | 'reflection' }

function memoriesFor(simulation: TownSimulationState, id: string, mind: ResidentMind, limit: number, length = 80) {
  // 留兩個位置給長期交情，優先回想還沒道謝或和好的鄰居。
  const priority = (other: string) => {
    const m = bondOf(simulation, id, other)
    return Number(Boolean(m?.conflict || (m?.help?.helper === other && !m.help.thanked)))
  }
  const bonds = rememberedNeighbors(simulation, id)
    .sort((a, b) => priority(b.id) - priority(a.id))
    .slice(0, 2).map(other => clip(memoryLine(simulation, id, other), length))
  const recent = mind.memories.filter(({ kind }) => kind !== 'action').slice(-(limit - bonds.length))
    .map(memory => clip(`第${memory.day}天 ${memory.clock} ${memory.text}`, length))
  return [...bonds, ...recent]
}
export interface MindPlanStop { place: string; action: string; note: string; meet: string | null }
export interface ResidentMind {
  memories: Memory[]
  reflections: Memory[]
  goals: string[]
  mood: string
  thought: string
  plan: { day: number; stops: MindPlanStop[] } | null
  /** 已經排好計畫的生活天數。 */
  planDay: number
  /** 已經回想過的生活天數。 */
  reflectDay: number
  /** 最近一次「當下的決定」。 */
  lastDecision: { day: number; clock: string; text: string; changed: boolean } | null
  /** AI 寫的最新一個念頭：想的是誰（aboutId）、下次見面想對他說什麼（say）。聊天時會帶進對話。 */
  musing?: { day: number; clock: string; text: string; aboutId: string | null; say: string } | null
  /** 已經依這場的主題給過目標（主題名稱），同一場不再給。 */
  themed?: string
}

interface Saved { version: 1; lastLifeDay: number; minds: Record<string, ResidentMind> }

/** 思考的結果怎麼放進模擬：每個函式都要先檢查，可以用才回傳 true。 */
export interface MindActions {
  applyPlan(residentId: string, input: PlanInput): boolean
  applyDecision(residentId: string, input: DecisionInput): boolean
  share(residentId: string, input: WhisperInput): boolean
  /** 把居民醞釀中的念頭寫進日誌；text 給 null 就用規則寫的那句。 */
  applyThought?(residentId: string, text: string | null): boolean
  /** 告訴模擬：內心話現在交不交給 AI 寫。 */
  setAiThoughts?(on: boolean): void
}
type Fetch = (input: string, init?: RequestInit) => Promise<Response>

const MEMORY_LIMIT = 50
const REFLECTION_LIMIT = 15
const MAX_IN_FLIGHT = 3
const RETRY_MS = 20_000
const MAX_ATTEMPTS = 3
const NIGHT = 1260
/** 太晚就不排今天的計畫了，直接等明天。 */
const LATEST_SAME_DAY_PLAN = 1140
const SAVE_INTERVAL_MS = 5000
const STORAGE_PREFIX = 'town-minds:v1:'
/** 同一位居民兩次「當下的決定」之間至少隔這麼久（模擬分鐘）。 */
const DECISION_COOLDOWN = 120
/** 手上的事剩下這麼多分鐘時，開始想接下來要做什麼。 */
const DECISION_LEAD = 15
const DECISION_EARLIEST = 450
const DECISION_LATEST = 1170

const clock = (minutes: number) => {
  const day = ((Math.floor(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`
}
const clip = (text: string, limit: number) => [...text].slice(0, limit).join('')

/** 伺服器一次最多收幾位鄰居。 */
const OTHERS_LIMIT = 8
/** 送給 AI 的鄰居：劇場裡那一天有戲的人排前面，最多 8 位。 */
function othersFor(simulation: TownSimulationState, residentId: string, day: number) {
  const onStage = new Set(chapterCast(simulation.story, day))
  const others = simulation.residents.filter(({ id }) => id !== residentId)
  return [...others.filter(({ id }) => onStage.has(id)), ...others.filter(({ id }) => !onStage.has(id))].slice(0, OTHERS_LIMIT)
}

/** 天氣、事件與主題；劇場裡的主題是那一天那一章的情境（晚上排明天的行程時就是明天那一章）。 */
function situationFor(simulation: TownSimulationState, day: number) {
  const situation = townSituation(simulation)
  const chapter = chapterFor(simulation.story, day)
  return chapter ? { ...situation, theme: clip(chapter.premise, 120), ...storyStyle(simulation.story) } : situation
}

const emptyMind = (): ResidentMind => ({ memories: [], reflections: [], goals: [], mood: '', thought: '', plan: null, planDay: 0, reflectDay: 0, lastDecision: null })

export class ResidentMinds {
  private minds = new Map<string, ResidentMind>()
  private listeners = new Set<() => void>()
  private inFlight = new Set<string>()
  private attempts = new Map<string, { count: number; nextAt: number }>()
  private lastActions = new Map<string, string>()
  private lastDecisionAt = new Map<string, number>()
  private pendingTriggers = new Map<string, string>()
  /** 每位居民已經處理過的念頭（念頭冒出來的模擬時間），同一個不問第二次。 */
  private musedAt = new Map<string, number>()
  private journalSeq = 0
  private offset = 0
  private lastLifeDay = 0
  private projectId = ''
  private dirty = false
  private lastSave = 0
  private available: boolean | null = null
  private fetcher: Fetch
  private now: () => number
  private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  private enabled: () => boolean
  generation = 0

  constructor(options: { fetch?: Fetch; now?: () => number; storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null; enabled?: () => boolean } = {}) {
    this.fetcher = options.fetch ?? townFetch
    this.now = options.now ?? (() => performance.now())
    this.storage = options.storage === undefined ? (typeof localStorage === 'undefined' ? null : localStorage) : options.storage
    this.enabled = options.enabled ?? (() => true)
  }

  setEnabledSource(enabled: () => boolean) { this.enabled = enabled }

  get isAvailable() { return this.available === true }
  private get active() { return this.available === true && this.enabled() }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private emit() { for (const listener of this.listeners) listener() }

  async checkAvailability() {
    try {
      const response = await this.fetcher('/api/mind/status')
      const body = response.ok ? await response.json() as { enabled?: boolean } : null
      this.available = Boolean(body?.enabled)
    } catch {
      this.available = false
    }
    this.emit()
  }

  /**
   * 換一座小鎮（或重新開始模擬）時載入那座小鎮居民的記憶。
   * resume 是接著玩的存檔：日子接著算，存檔裡已經發生過的事不再記一次。
   */
  load(projectId: string, resume?: TownSimulationState) {
    this.save(true)
    this.projectId = projectId
    this.minds.clear()
    this.inFlight.clear()
    this.attempts.clear()
    this.lastActions.clear()
    this.lastDecisionAt.clear()
    this.pendingTriggers.clear()
    this.musedAt.clear()
    this.journalSeq = 0
    this.generation += 1
    let saved: Saved | null = null
    try { saved = JSON.parse(this.storage?.getItem(STORAGE_PREFIX + projectId) ?? 'null') as Saved | null } catch { saved = null }
    const valid = saved?.version === 1 && saved.minds && typeof saved.minds === 'object'
    this.offset = valid ? Math.max(0, Math.floor(saved!.lastLifeDay) || 0) : 0
    this.lastLifeDay = this.offset
    if (resume) {
      // 記憶裡的天數已經算到存檔那一天；扣掉這場已經過的天數，日子才不會重複算。
      this.offset = Math.max(0, this.offset - (dayOf(resume.timeMinutes) + 1))
      this.lastLifeDay = Math.max(this.lastLifeDay, this.lifeDayAt(resume.timeMinutes))
      this.journalSeq = resume.journalSeq
      for (const resident of resume.residents) this.lastActions.set(resident.id, resident.currentAction)
    }
    for (const definition of allResidentDefinitions) {
      const restored = valid ? saved!.minds[definition.id] : undefined
      this.minds.set(definition.id, restored ? { ...emptyMind(), ...restored } : emptyMind())
    }
    this.emit()
  }

  /** 清掉所有記憶，重新認識小鎮。 */
  forget() {
    this.storage?.removeItem(STORAGE_PREFIX + this.projectId)
    const projectId = this.projectId
    this.projectId = ''
    this.load(projectId)
  }

  mindOf(residentId: string): ResidentMind | undefined { return this.minds.get(residentId) }

  lifeDayAt(timeMinutes: number) { return this.offset + dayOf(timeMinutes) + 1 }

  private remember(residentId: string, memory: Memory) {
    const mind = this.minds.get(residentId)
    if (!mind) return
    const last = mind.memories.at(-1)
    if (last && last.text === memory.text && last.day === memory.day) return
    mind.memories = [...mind.memories, memory].slice(-MEMORY_LIMIT)
    this.dirty = true
  }

  /** 聊天的 AI 台詞回來後，兩個人都記住聊了什麼。 */
  rememberChat(lines: readonly AiLine[], names: Record<string, string>, timeMinutes: number) {
    const ids = [...new Set(lines.map(({ speakerId }) => speakerId))]
    if (ids.length < 2) return
    const said = lines.map(({ speakerId, text }) => `${names[speakerId] ?? ''}：${text}`).join(' ')
    for (const id of ids) {
      const partner = ids.find((other) => other !== id)!
      this.remember(id, { day: this.lifeDayAt(timeMinutes), clock: clock(timeMinutes), kind: 'chat', text: clip(`和${names[partner] ?? ''}聊天｜${said}`, 120) })
    }
  }

  /**
   * 居民此刻心裡想的事，給聊天用：聊天對象正好是他在想的人時，連想對他說的話一起給。
   * 只算今天的念頭；隔天就淡了。
   */
  musingFor(residentId: string, partnerId: string, partnerName: string, timeMinutes: number): string {
    const musing = this.minds.get(residentId)?.musing
    if (!this.active || !musing || musing.day !== this.lifeDayAt(timeMinutes)) return ''
    return clip(musing.aboutId === partnerId && musing.say ? `${musing.text}（想對${partnerName}說：${musing.say}）` : musing.text, 100)
  }

  /** 剛聽到一件事（例如玩家的悄悄話）：盡快想想要不要改變行程。 */
  decideNow(residentId: string, trigger: string) {
    this.pendingTriggers.set(residentId, clip(trigger, 80))
  }

  /** 每次模擬更新後呼叫：記下新發生的事，並在該回想、排計畫或做決定的時候問 AI。 */
  observe(simulation: TownSimulationState, project: MapProject, actions: MindActions) {
    const lifeDay = this.lifeDayAt(simulation.timeMinutes)
    if (lifeDay > this.lastLifeDay) { this.lastLifeDay = lifeDay; this.dirty = true }
    const stamp = { day: lifeDay, clock: clock(simulation.timeMinutes) }
    for (const entry of [...simulation.journal].reverse()) {
      if (entry.seq <= this.journalSeq) continue
      this.journalSeq = entry.seq
      for (const id of entry.residentIds) this.remember(id, { day: this.lifeDayAt(entry.time), clock: clock(entry.time), kind: 'event', text: clip(entry.text, 80) })
    }
    for (const resident of simulation.residents) {
      const doing = resident.activity === 'working' || resident.activity === 'visiting' || resident.activity === 'resting'
      if (!doing || this.lastActions.get(resident.id) === resident.currentAction) continue
      this.lastActions.set(resident.id, resident.currentAction)
      const place = placeNames[resident.sceneId] ?? project.scenes.find(({ id }) => id === resident.sceneId)?.name ?? ''
      this.remember(resident.id, { ...stamp, kind: 'action', text: `在${place}${resident.currentAction}` })
    }
    // 有可用的 AI 時，模擬把內心話留給 AI 寫；沒有就照規則直接寫。
    if (Boolean(simulation.aiThoughts) !== this.active) actions.setAiThoughts?.(this.active)
    this.adoptTheme(simulation)
    if (this.active) {
      this.muse(simulation, project, actions, lifeDay)
      this.think(simulation, project, actions, lifeDay)
      this.decide(simulation, project, actions, lifeDay)
    } else this.pendingTriggers.clear()
    if (this.dirty && this.now() - this.lastSave > SAVE_INTERVAL_MS) this.save()
  }

  private ready(key: string) {
    if (this.inFlight.has(key) || this.inFlight.size >= MAX_IN_FLIGHT) return false
    const attempt = this.attempts.get(key)
    return !attempt || (attempt.count < MAX_ATTEMPTS && this.now() >= attempt.nextAt)
  }

  private failed(key: string) {
    const attempt = this.attempts.get(key) ?? { count: 0, nextAt: 0 }
    this.attempts.set(key, { count: attempt.count + 1, nextAt: this.now() + RETRY_MS })
  }

  private think(simulation: TownSimulationState, project: MapProject, actions: MindActions, lifeDay: number) {
    const time = simulation.timeMinutes % 1440
    for (const resident of simulation.residents) {
      const mind = this.minds.get(resident.id)
      if (!mind) continue
      if (time >= NIGHT && mind.reflectDay < lifeDay) {
        const today = mind.memories.filter(({ day }) => day === lifeDay)
        const key = `reflect:${resident.id}:${lifeDay}`
        if (today.length < 2 || (this.attempts.get(key)?.count ?? 0) >= MAX_ATTEMPTS) { mind.reflectDay = lifeDay; continue }
        if (this.ready(key)) this.requestReflection(resident.id, resident.name, lifeDay, today, key, actions, simulation.theme?.prompt, this.goalsFor(simulation, resident.id, dayOf(simulation.timeMinutes)), scriptGoalOf(simulation.story, resident.id, dayOf(simulation.timeMinutes)), storyStyle(simulation.story).style)
        continue
      }
      // 白天排今天；晚上回想完再排明天；半夜到清晨補排今天。
      const tomorrow = time >= NIGHT
      if (!tomorrow && time >= LATEST_SAME_DAY_PLAN) continue
      const targetLife = tomorrow ? lifeDay + 1 : lifeDay
      if (mind.planDay >= targetLife) continue
      const key = `plan:${resident.id}:${targetLife}`
      if ((this.attempts.get(key)?.count ?? 0) >= MAX_ATTEMPTS) { mind.planDay = targetLife; continue }
      if (!this.ready(key)) continue
      const simDay = dayOf(simulation.timeMinutes) + (tomorrow ? 1 : 0)
      this.requestPlan(simulation, project, resident.id, targetLife, simDay, !tomorrow, actions, key)
    }
  }

  /** 新的一場有主題：每位居民先有一個跟主題有關的小目標（之後睡前回想會自己更新）。 */
  private adoptTheme(simulation: TownSimulationState) {
    const theme = simulation.theme
    if (!theme) return
    for (const resident of simulation.residents) {
      const mind = this.minds.get(resident.id)
      const goal = theme.goals[resident.id]
      if (!mind || !goal || mind.themed === theme.name) continue
      mind.goals = [clip(goal, 40), ...mind.goals.filter((other) => other !== goal)].slice(0, 3)
      mind.themed = theme.name
      this.dirty = true
    }
  }

  /** 居民心裡冒出念頭時，請 AI 依他剛經歷的事、記得的事和身邊的人寫出來。 */
  private muse(simulation: TownSimulationState, project: MapProject, actions: MindActions, lifeDay: number) {
    if (!actions.applyThought) return
    for (const resident of simulation.residents) {
      const pending = resident.pendingThought
      if (!pending || this.musedAt.get(resident.id) === pending.at) continue
      const key = `think:${resident.id}`
      if (this.inFlight.has(key) || this.inFlight.size >= MAX_IN_FLIGHT) continue
      this.musedAt.set(resident.id, pending.at)
      this.requestThought(simulation, project, resident.id, lifeDay, actions, key)
    }
  }

  private requestThought(simulation: TownSimulationState, project: MapProject, residentId: string, lifeDay: number, actions: MindActions, key: string) {
    const mind = this.minds.get(residentId)
    const resident = simulation.residents.find(({ id }) => id === residentId)
    const definition = definitionOf(residentId)
    const pending = resident?.pendingThought
    if (!mind || !resident || !pending) return
    const plan = activePlan(resident, simulation.timeMinutes)
    const upcoming = plan ? plan.stops[(plan.index + (plan.started ? 1 : 0)) % plan.stops.length] : definition?.routine[(resident.routineIndex + 1) % definition.routine.length]
    const stamp = clock(simulation.timeMinutes)
    const generation = this.generation
    this.inFlight.add(key)
    void this.post('/api/mind/think', {
      ai: aiOf(residentId),
      resident: { id: residentId, name: resident.name, persona: personaOf(residentId) },
      others: othersFor(simulation, residentId, dayOf(simulation.timeMinutes)).map((other) => ({
        id: other.id, name: other.name, persona: personaOf(other.id),
        now: clip(`在${this.sceneName(project, other.sceneId)}${other.currentAction}`, 40),
      })),
      lifeDay, time: stamp,
      doing: clip(`在${this.sceneName(project, resident.sceneId)}${resident.currentAction}`, 40),
      next: upcoming ? clip(`${this.sceneName(project, upcoming.sceneId)}${upcoming.action}`, 40) : '',
      triggers: pending.triggers.slice(0, 4).map((text) => clip(text, 80)),
      nearby: pending.nearby.slice(0, 3).map((name) => clip(name, 8)),
      recentThoughts: (resident.recentThoughts ?? []).filter((text) => text !== pending.text).slice(-8).map((text) => clip(text, 48)),
      ...(mind.mood ? { mood: clip(mind.mood, 8) } : {}),
      news: this.newsFor(simulation, project, residentId),
      goals: this.goalsFor(simulation, residentId, dayOf(simulation.timeMinutes)),
      reflections: mind.reflections.slice(-3).map(({ text }) => clip(text, 80)),
      // 聊天的記憶裡有對方實際說的話，是念頭最重要的來源。
      memories: memoriesFor(simulation, residentId, mind, 10, 120),
      ...situationFor(simulation, dayOf(simulation.timeMinutes)),
    }).then(async (response) => {
      if (!this.settle(key, generation, response)) return
      const body = response.ok ? await response.json() as { thought?: string; aboutId?: string | null; say?: string } : null
      const thought = clip(String(body?.thought ?? '').trim(), 48)
      // AI 沒寫好：用規則寫的那句，念頭不會憑空消失。
      if (!thought) { actions.applyThought?.(residentId, null); return }
      if (!actions.applyThought?.(residentId, thought)) return
      mind.thought = thought
      mind.musing = { day: lifeDay, clock: stamp, text: thought, aboutId: typeof body?.aboutId === 'string' ? body.aboutId : null, say: clip(String(body?.say ?? ''), 30) }
      this.dirty = true
    }).catch(() => { this.inFlight.delete(key); if (generation === this.generation) actions.applyThought?.(residentId, null) })
      .finally(() => { if (generation === this.generation) this.emit() })
  }

  /** 手上的事快做完、或剛聽到一件事時，想想要不要臨時改去做別的事。 */
  private decide(simulation: TownSimulationState, project: MapProject, actions: MindActions, lifeDay: number) {
    const now = simulation.timeMinutes
    const time = now % 1440
    if (time < DECISION_EARLIEST || time > DECISION_LATEST) { this.pendingTriggers.clear(); return }
    for (const resident of simulation.residents) {
      if (resident.phase !== 'day' || resident.interaction) continue
      // 店員上班時間不會臨時改去做別的事：不必問（也省下一次 AI 呼叫）。
      const definition = definitionOf(resident.id)
      if (definition && !simulation.story && onShift(resident, definition, now)) { this.pendingTriggers.delete(resident.id); continue }
      const key = `decide:${resident.id}`
      if (this.inFlight.has(key) || this.inFlight.size >= MAX_IN_FLIGHT) continue
      let trigger = this.pendingTriggers.get(resident.id)
      if (!trigger) {
        const busy = resident.activity === 'working' || resident.activity === 'visiting' || resident.activity === 'resting'
        const left = resident.activityUntil - now
        if (!busy || left <= 0 || left > DECISION_LEAD || resident.nextUp || resident.impulse) continue
        if (now < (this.lastDecisionAt.get(resident.id) ?? -Infinity) + DECISION_COOLDOWN) continue
        trigger = '手上的事快做完了，想想接下來要做什麼'
      }
      this.pendingTriggers.delete(resident.id)
      this.lastDecisionAt.set(resident.id, now)
      this.requestDecision(simulation, project, resident.id, lifeDay, trigger, actions, key)
    }
  }

  private places(project: MapProject) {
    return aiPlaceScenes(project)
      .map(({ id, name }) => {
        const story = storyPlaceOf(id)
        return { id, name: clip(story?.name ?? (name || this.sceneName(project, id)), 16), use: clip(story?.use ?? placeUseOf(id) ?? '可以去走走', 40) }
      })
  }

  /** 送給 AI 的目標：劇場裡當天的劇本目標固定放第一個，後面才是居民自己的（重複的拿掉）。 */
  private goalsFor(simulation: TownSimulationState, residentId: string, day: number) {
    const script = scriptGoalOf(simulation.story, residentId, day)
    const own = this.minds.get(residentId)?.goals ?? []
    return [...(script ? [script] : []), ...own.filter((goal) => goal !== script)].slice(0, 3).map((goal) => clip(goal, 40))
  }

  private sceneName(project: MapProject, sceneId: string) {
    return storyPlaceOf(sceneId)?.name ?? placeNames[sceneId] ?? project.scenes.find(({ id }) => id === sceneId)?.name ?? sceneId
  }

  /** 居民知道的消息，寫成給 AI 看的句子。 */
  private newsFor(simulation: TownSimulationState, project: MapProject, residentId: string) {
    const names = Object.fromEntries(simulation.residents.map(({ id, name }) => [id, name]))
    return newsKnownBy(simulation, residentId, simulation.timeMinutes).slice(0, 5).map((item) => {
      const source = item.heard[residentId]?.from
      const where = item.sceneId ? `地點：${this.sceneName(project, item.sceneId)}；` : ''
      const when = item.at !== null ? `時間：第${this.lifeDayAt(item.at)}天 ${clock(item.at)}；` : ''
      return clip(`${newsTextAt(item, simulation.timeMinutes)}（${where}${when}${source === 'player' ? '有人悄悄告訴我' : source === STORY_ORIGIN ? '我自己得知的祕密，不會隨便說出去' : `聽${names[source ?? ''] ?? '鄰居'}說的`}）`, 80)
    })
  }

  private requestDecision(simulation: TownSimulationState, project: MapProject, residentId: string, lifeDay: number, trigger: string, actions: MindActions, key: string) {
    const mind = this.minds.get(residentId)
    const resident = simulation.residents.find(({ id }) => id === residentId)
    const definition = definitionOf(residentId)
    if (!mind || !resident || !definition) return
    const plan = activePlan(resident, simulation.timeMinutes)
    const upcoming = plan ? plan.stops[(plan.index + (plan.started ? 1 : 0)) % plan.stops.length] : definition.routine[(resident.routineIndex + 1) % definition.routine.length]
    const stamp = clock(simulation.timeMinutes)
    const generation = this.generation
    this.inFlight.add(key)
    void this.post('/api/mind/decide', {
      ai: aiOf(residentId),
      resident: { id: residentId, name: resident.name, persona: personaOf(residentId) },
      places: this.places(project),
      others: othersFor(simulation, residentId, dayOf(simulation.timeMinutes)).map((other) => ({
        id: other.id, name: other.name, persona: personaOf(other.id),
        now: clip(`在${this.sceneName(project, other.sceneId)}${other.currentAction}`, 40),
      })),
      lifeDay, time: stamp,
      doing: clip(`在${this.sceneName(project, resident.sceneId)}${resident.currentAction}`, 40),
      next: clip(`${this.sceneName(project, upcoming.sceneId)}${upcoming.action}`, 40),
      trigger,
      news: this.newsFor(simulation, project, residentId),
      goals: this.goalsFor(simulation, residentId, dayOf(simulation.timeMinutes)),
      reflections: mind.reflections.slice(-3).map(({ text }) => clip(text, 80)),
      memories: memoriesFor(simulation, residentId, mind, 8),
      ...situationFor(simulation, dayOf(simulation.timeMinutes)),
    }).then(async (response) => {
      if (!this.settle(key, generation, response)) return
      const body = response.ok ? await response.json() as { change?: boolean; thought?: string; stop?: { sceneId: string; activity: 'working' | 'visiting' | 'resting'; action: string; minutes: number; meetId: string | null; note: string; themed?: boolean } | null } : null
      if (!body) return
      const thought = clip(String(body.thought ?? ''), 40)
      const changed = Boolean(body.change && body.stop && actions.applyDecision(residentId, { thought, stop: body.stop }))
      mind.lastDecision = { day: lifeDay, clock: stamp, text: thought || (changed ? body.stop!.action : '照原本的安排'), changed }
      this.dirty = true
    }).catch(() => { this.inFlight.delete(key) })
      .finally(() => { if (generation === this.generation) this.emit() })
  }

  private post(path: string, body: unknown) {
    return this.fetcher(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  }

  private settle(key: string, generation: number, response: Response | null) {
    this.inFlight.delete(key)
    if (generation !== this.generation) return false
    if (response?.status === 503) this.available = false
    return true
  }

  private requestReflection(residentId: string, name: string, lifeDay: number, today: Memory[], key: string, actions: MindActions, theme: string | undefined, goals: string[], scriptGoal: string | undefined, style: string | undefined) {
    const mind = this.minds.get(residentId)!
    const generation = this.generation
    this.inFlight.add(key)
    void this.post('/api/mind/reflect', {
      ai: aiOf(residentId),
      resident: { id: residentId, name, persona: personaOf(residentId) },
      lifeDay,
      memories: today.slice(-20).map((memory) => clip(`${memory.clock} ${memory.text}`, 80)),
      previous: mind.reflections.slice(-5).map(({ text }) => clip(text, 80)),
      goals,
      ...(theme ? { theme: clip(theme, 120) } : {}),
      ...(style ? { style } : {}),
    }).then(async (response) => {
      if (!this.settle(key, generation, response)) return
      const body = response.ok ? await response.json() as { reflections?: string[]; goals?: string[]; mood?: string; share?: string } : null
      if (!body?.reflections?.length) { this.failed(key); return }
      mind.reflections = [...mind.reflections, ...body.reflections.slice(0, 3).map((text) => ({ day: lifeDay, clock: '21:00', kind: 'reflection' as const, text: clip(String(text), 40) }))].slice(-REFLECTION_LIMIT)
      // 劇本目標不存進心裡（每天由劇本給）；AI 照抄回來的就拿掉。
      mind.goals = (body.goals ?? []).map((goal) => String(goal)).filter((goal) => goal !== scriptGoal).slice(0, 2).map((goal) => clip(goal, 24))
      mind.mood = clip(String(body.mood ?? ''), 8)
      mind.reflectDay = lifeDay
      // 想讓大家知道的事，明天聊天時就會傳出去。
      if (body.share) actions.share(residentId, { text: String(body.share) })
      this.save(true)
    }).catch(() => { this.inFlight.delete(key); this.failed(key) })
      .finally(() => { if (generation === this.generation) this.emit() })
  }

  private requestPlan(simulation: TownSimulationState, project: MapProject, residentId: string, lifeDay: number, simDay: number, forToday: boolean, actions: MindActions, key: string) {
    const mind = this.minds.get(residentId)!
    const definition = definitionOf(residentId)
    const resident = simulation.residents.find(({ id }) => id === residentId)
    if (!definition || !resident) return
    const sceneName = (sceneId: string) => this.sceneName(project, sceneId)
    const places = this.places(project)
    const names = Object.fromEntries(simulation.residents.map(({ id, name }) => [id, name]))
    const generation = this.generation
    this.inFlight.add(key)
    void this.post('/api/mind/plan', {
      ai: aiOf(residentId),
      resident: { id: residentId, name: resident.name, persona: personaOf(residentId), work: workOf(residentId) },
      places,
      others: othersFor(simulation, residentId, simDay).map(({ id, name }) => ({ id, name, persona: personaOf(id) })),
      lifeDay, forToday,
      time: clock(simulation.timeMinutes),
      reflections: mind.reflections.slice(-5).map(({ text }) => clip(text, 80)),
      // 晚上排明天的行程：用明天那一章的劇本目標與情境。
      goals: this.goalsFor(simulation, residentId, simDay),
      memories: memoriesFor(simulation, residentId, mind, 12),
      usual: definition.routine.slice(0, 6).map((stop) => clip(`${sceneName(stop.sceneId)}${stop.action}`, 40)),
      ...(!simulation.story && shopsOf(definition).length ? { shift: clip(sceneName(shopsOf(definition)[0]), 16) } : {}),
      news: this.newsFor(simulation, project, residentId),
      ...situationFor(simulation, simDay),
    }).then(async (response) => {
      if (!this.settle(key, generation, response)) return
      const body = response.ok ? await response.json() as { thought?: string; stops?: { sceneId: string; activity: 'working' | 'visiting' | 'resting'; action: string; minutes: number; meetId: string | null; note: string; themed?: boolean }[] } : null
      if (!body?.stops?.length) { this.failed(key); return }
      const input: PlanInput = {
        day: simDay, thought: String(body.thought ?? ''),
        stops: body.stops.map((stop) => ({ sceneId: stop.sceneId, activity: stop.activity, action: stop.action, minutes: stop.minutes, meetId: stop.meetId, note: stop.note, ...(stop.themed === true ? { themed: true } : {}) })),
      }
      if (!actions.applyPlan(residentId, input)) { this.failed(key); return }
      mind.thought = clip(input.thought, 40)
      mind.plan = {
        day: lifeDay,
        stops: input.stops.slice(0, 6).map((stop) => ({
          place: sceneName(stop.sceneId), action: clip(stop.action, 10), note: clip(stop.note ?? '', 40),
          meet: stop.meetId ? names[stop.meetId] ?? null : null,
        })),
      }
      mind.planDay = lifeDay
      this.save(true)
    }).catch(() => { this.inFlight.delete(key); this.failed(key) })
      .finally(() => { if (generation === this.generation) this.emit() })
  }

  save(force = false) {
    if (!this.projectId || !this.storage || (!this.dirty && !force)) return
    const saved: Saved = { version: 1, lastLifeDay: this.lastLifeDay, minds: Object.fromEntries(this.minds) }
    try { this.storage.setItem(STORAGE_PREFIX + this.projectId, JSON.stringify(saved)) } catch { /* 儲存空間滿了：這次先不存 */ }
    this.dirty = false
    this.lastSave = this.now()
  }
}

export const residentMinds = new ResidentMinds()
