import type { MapProject } from '../domain/mapProject'
import { befriend, friendshipOf, logJournal, random, type ImpulseStop } from './interactions'
import { createNews } from './news'
import { MAYOR_ID } from './residents'
import type { ResidentState, TownSimulationState } from './townSimulation'
import { weatherInfo } from './weather'

/** 小鎮裡不太好的事：要靠警察阿正或消防員阿勇（山上受傷時是巡山員阿森）處理。 */
export type IncidentKind = 'theft' | 'fire' | 'injury' | 'lost' | 'dispute' | 'fallen-tree'

export interface Incident {
  id: number
  kind: IncidentKind
  sceneId: string
  /** 出事的人（吵架是兩個人）。 */
  victimIds: string[]
  responderId: string
  reportedAt: number
  status: 'reported' | 'handling' | 'resolved'
  /** 給畫面與日誌用的一句話，例如「咖啡館的零錢罐不見了」。 */
  title: string
  /** 處理人要去的地方與要做的事。 */
  stop: ImpulseStop
}

export const incidentInfo: Record<IncidentKind, { emoji: string; label: string }> = {
  theft: { emoji: '🕵️', label: '失竊' },
  fire: { emoji: '🔥', label: '火警' },
  injury: { emoji: '🩹', label: '受傷' },
  lost: { emoji: '🔎', label: '東西不見' },
  dispute: { emoji: '💢', label: '鄰居糾紛' },
  'fallen-tree': { emoji: '🌳', label: '大樹倒了' },
}

/** 多久看一次有沒有事（分鐘）。 */
export const INCIDENT_CHECK_MINUTES = 30
/** 平常每次有事的機率；一天大約一兩件。 */
export const INCIDENT_CHANCE = 0.045
/** 處理的人太久沒趕到，事情就自己落幕。 */
const GIVE_UP_MINUTES = 240
const INCIDENT_LIMIT = 40

const shopNames: Record<string, string> = {
  'cafe-interior': '小麥咖啡館', 'market-interior': '山谷雜貨鋪', 'florist-interior': '花房工坊', 'library-interior': '森林書屋',
}
const shopWords: Record<string, readonly string[]> = {
  'cafe-interior': ['咖啡'], 'market-interior': ['招呼', '貨架'], 'florist-interior': ['花'], 'library-interior': ['閱讀'],
}
const homeNames: Record<string, string> = {
  'home-hill': '山坡小屋', 'home-river': '溪畔小屋', 'home-pine': '松林小屋', 'cafe-interior': '小麥咖啡館',
}
const lostThings = ['錢包', '鑰匙', '貓咪', '心愛的雨傘', '腳踏車', '眼鏡']

const dayTime = (minutes: number) => { const minute = minutes % 1440; return minute >= 420 && minute < 1230 }
const pickOne = <T>(state: TownSimulationState, items: readonly T[]): T => items[Math.floor(roll(state) * items.length) % items.length]
/** 事件用自己的亂數，開了事件也不會打亂居民日常的偶遇。 */
function roll(state: TownSimulationState): number {
  const rng = { rngState: state.incidentRngState ?? 1 } as Parameters<typeof random>[0]
  const value = random(rng)
  state.incidentRngState = rng.rngState
  return value
}

const busy = (resident: ResidentState) => !!resident.interaction || resident.phase === 'night'
const onDuty = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)

/** 每一步：開了小鎮事件就看要不要出事、派人去處理、處理完記下來（會直接修改傳入的狀態）。 */
export function serviceIncidents(state: TownSimulationState, project: MapProject, outdoorId: string) {
  if (!state.incidentsEnabled) return
  // 複製還沒結束的事件再修改，不動到上一個狀態（模擬是純函式）。
  state.incidents = (state.incidents ?? []).map((incident) => incident.status === 'resolved' ? incident : { ...incident })
  for (const incident of state.incidents) if (incident.status !== 'resolved') followUp(state, incident, outdoorId)
  const now = state.timeMinutes
  if (now < (state.nextIncidentCheck ?? 0)) return
  state.nextIncidentCheck = Math.floor(now / INCIDENT_CHECK_MINUTES + 1) * INCIDENT_CHECK_MINUTES
  if (!dayTime(now) || state.incidents.some(({ status }) => status !== 'resolved')) return
  const storm = state.weather === 'storm'
  if (roll(state) >= INCIDENT_CHANCE * (storm ? 2.5 : 1)) return
  const incident = createIncident(state, project, outdoorId, storm)
  if (!incident) return
  state.incidents = [...state.incidents, incident].slice(-INCIDENT_LIMIT)
  report(state, incident, outdoorId)
}

function createIncident(state: TownSimulationState, project: MapProject, outdoorId: string, storm: boolean): Incident | null {
  const sceneIds = new Set(project.scenes.map(({ id }) => id))
  const people = state.residents.filter((resident) => !busy(resident) && resident.id !== MAYOR_ID && resident.role !== 'police' && resident.role !== 'firefighter')
  const police = onDuty(state, 'zheng')
  const firefighter = onDuty(state, 'yong')
  const ranger = onDuty(state, 'sen')
  const id = (state.incidentSeq ?? 0) + 1
  const base = { id, reportedAt: state.timeMinutes, status: 'reported' as const }
  const options: Array<{ weight: number; make: () => Incident | null }> = []
  if (police) {
    // 店裡的東西被偷了。
    options.push({ weight: 1, make: () => {
      const worker = pickOne(state, people.filter((resident) => resident.activity === 'working' && shopNames[resident.sceneId]))
      if (!worker) return null
      const thing = pickOne(state, ['零錢罐', '一盆剛到的盆栽', '新進的書', '一籃水果'])
      return { ...base, kind: 'theft', sceneId: worker.sceneId, victimIds: [worker.id], responderId: police.id,
        title: `${shopNames[worker.sceneId]}的${thing}不見了`,
        stop: { sceneId: worker.sceneId, activity: 'working', action: `調查${shopNames[worker.sceneId]}失竊`, preferredActions: shopWords[worker.sceneId] ?? ['休息'], durationMinutes: 40, keepAction: true } }
    } })
    // 有人弄丟了東西。
    options.push({ weight: 0.7, make: () => {
      const owner = pickOne(state, people.filter(({ phase }) => phase === 'day'))
      if (!owner) return null
      const thing = pickOne(state, lostThings)
      return { ...base, kind: 'lost', sceneId: owner.sceneId, victimIds: [owner.id], responderId: police.id,
        title: `${owner.name}的${thing}不見了`,
        stop: { sceneId: owner.sceneId, activity: 'working', action: `幫${owner.name}找${thing}`, preferredActions: ['欣賞', '休息', '咖啡', '閱讀'], durationMinutes: 35, keepAction: true } }
    } })
    // 兩個處不來的人又吵起來，請警察來調解。
    options.push({ weight: 1, make: () => {
      // 今天才吵過架、交情又很差的兩個人，再碰到就可能鬧大。
      const quarreled = (a: string, b: string) => state.journal.some(({ kind, time, residentIds }) => kind === 'quarrel' && state.timeMinutes - time < 1440 && residentIds.includes(a) && residentIds.includes(b))
      const pairs = people.flatMap((a, index) => people.slice(index + 1).filter((b) => b.sceneId === a.sceneId && friendshipOf(state, a.id, b.id) < 25 && quarreled(a.id, b.id)).map((b) => [a, b] as const))
      const pair = pairs.length ? pickOne(state, pairs) : null
      if (!pair) return null
      return { ...base, kind: 'dispute', sceneId: pair[0].sceneId, victimIds: [pair[0].id, pair[1].id], responderId: police.id,
        title: `${pair[0].name}和${pair[1].name}吵得不可開交`,
        stop: { sceneId: pair[0].sceneId, activity: 'working', action: `調解${pair[0].name}和${pair[1].name}的糾紛`, preferredActions: ['欣賞', '休息', '咖啡'], durationMinutes: 30, keepAction: true } }
    } })
  }
  if (firefighter) {
    // 廚房冒煙。
    options.push({ weight: 1.4, make: () => {
      const cook = pickOne(state, people.filter((resident) => homeNames[resident.sceneId] || /^apartment-\df-[ab]$/.test(resident.sceneId)))
      if (!cook) return null
      const place = homeNames[cook.sceneId] ?? project.scenes.find(({ id: sceneId }) => sceneId === cook.sceneId)?.name ?? '家裡'
      return { ...base, kind: 'fire', sceneId: cook.sceneId, victimIds: [cook.id], responderId: firefighter.id,
        title: `${place}的廚房冒出濃煙`,
        stop: { sceneId: cook.sceneId, activity: 'working', action: `撲滅${place}的火`, preferredActions: ['準備晚餐', '咖啡', '休息'], durationMinutes: 35, keepAction: true } }
    } })
    // 暴風雨把樹吹倒在路上。
    if (storm && sceneIds.has(outdoorId)) options.push({ weight: 3, make: () => ({ ...base, kind: 'fallen-tree', sceneId: outdoorId, victimIds: [], responderId: firefighter.id,
      title: '暴風雨把一棵大樹吹倒在路上',
      stop: { sceneId: outdoorId, activity: 'working', action: '清理倒在路上的大樹', preferredActions: ['欣賞', '休息'], durationMinutes: 45, keepAction: true } }) })
  }
  // 爬山或在湖邊玩的人扭到腳：巡山員在就由巡山員去，不然找消防員。
  const rescuer = ranger ?? firefighter
  if (rescuer) {
    options.push({ weight: 1.2, make: () => {
      const hiker = pickOne(state, people.filter((resident) => resident.sceneId === outdoorId && /看風景|釣魚|野餐|湖邊/.test(resident.currentAction) && resident.id !== rescuer.id))
      if (!hiker) return null
      // 救援的人直接去受傷的人所在（或正要去）的那個地點。
      const spot = hiker.destination?.kind === 'activity' && hiker.destination.objectId ? hiker.destination.action : null
      const words = [...(spot ? [spot] : []), ...(/看風景/.test(hiker.currentAction) ? ['看風景'] : /釣魚/.test(hiker.currentAction) ? ['釣魚'] : ['湖邊', '野餐'])]
      return { ...base, kind: 'injury', sceneId: outdoorId, victimIds: [hiker.id], responderId: rescuer.id,
        title: `${hiker.name}${/看風景/.test(words.join()) ? '在山上' : '在湖邊'}扭到了腳`,
        stop: { sceneId: outdoorId, activity: 'working', action: `去救扭傷的${hiker.name}`, preferredActions: words, durationMinutes: 30, keepAction: true } }
    } })
  }
  if (!options.length) return null
  // 依權重抽一種；抽中的那種剛好沒對象就換下一種。
  const total = options.reduce((sum, { weight }) => sum + weight, 0)
  let pickRoll = roll(state) * total
  const start = Math.max(0, options.findIndex(({ weight }) => (pickRoll -= weight) < 0))
  for (let offset = 0; offset < options.length; offset += 1) {
    const incident = options[(start + offset) % options.length].make()
    if (incident) {
      state.incidentSeq = id
      return incident
    }
  }
  return null
}

/** 出事了：記在日誌、消息傳開，處理的人放下手邊的事趕過去。 */
function report(state: TownSimulationState, incident: Incident, outdoorId: string) {
  const info = incidentInfo[incident.kind]
  const responder = onDuty(state, incident.responderId)
  logJournal(state, [...incident.victimIds, incident.responderId], `${info.emoji} ${incident.title}！${responder ? `${responder.name}接到通報，馬上趕過去` : ''}`, 'incident', `incident-${incident.id}`)
  createNews(state, { text: incident.title, sceneId: incident.sceneId, origin: incident.victimIds[0] ?? incident.responderId, tellIds: [...incident.victimIds, incident.responderId] })
  for (const victimId of incident.victimIds) {
    const victim = onDuty(state, victimId)
    if (!victim || victim.interaction) continue
    if (incident.kind === 'fire') {
      // 失火的人先跑到屋外等。
      victim.impulse = { sceneId: outdoorId, activity: 'visiting', action: '跑到屋外等消防員', preferredActions: ['欣賞', '休息'], durationMinutes: 40, keepAction: true }
      victim.destination = null
      victim.path = []
      victim.activity = 'waiting'
      victim.retryAtMinutes = state.timeMinutes
    } else if (incident.kind === 'injury') {
      // 原地坐下等人來救，不再往前走。
      victim.currentAction = '扭到腳，坐在原地等人來幫忙'
      victim.destination = null
      victim.path = []
      victim.activity = 'waiting'
      victim.retryAtMinutes = state.timeMinutes + GIVE_UP_MINUTES
    } else {
      victim.speech = { text: incident.kind === 'dispute' ? '你講不講道理啊！' : '怎麼辦，東西不見了……', from: state.timeMinutes, until: state.timeMinutes + 8 }
    }
  }
  dispatch(state, incident)
}

function dispatch(state: TownSimulationState, incident: Incident) {
  const responder = onDuty(state, incident.responderId)
  if (!responder || responder.interaction) return
  responder.impulse = incident.stop
  responder.nextUp = null
  responder.destination = null
  responder.path = []
  responder.activity = 'waiting'
  responder.currentAction = `接到通報：${incident.title}`
  responder.retryAtMinutes = state.timeMinutes
  responder.speech = { text: incident.kind === 'fire' ? '火警！我馬上到！' : '交給我，馬上過去！', from: state.timeMinutes, until: state.timeMinutes + 6 }
}

function followUp(state: TownSimulationState, incident: Incident, outdoorId: string) {
  const responder = onDuty(state, incident.responderId)
  const now = state.timeMinutes
  if (!responder || now - incident.reportedAt > GIVE_UP_MINUTES) return resolve(state, incident, false, outdoorId)
  if (incident.status === 'reported') {
    // 剛好在聊天、還沒出發：聊完再派一次。
    if (responder.impulse !== incident.stop && !responder.interaction && responder.phase === 'day') dispatch(state, incident)
    if (responder.impulse === incident.stop && responder.sceneId === incident.sceneId && responder.activity === 'working') {
      incident.status = 'handling'
      logJournal(state, [responder.id, ...incident.victimIds], `${responder.name}趕到了，開始處理：${incident.title}`, 'incident', `incident-${incident.id}`)
    }
    return
  }
  // 處理的時間到了，行程結束就算處理完。
  if (responder.impulse !== incident.stop) resolve(state, incident, true, outdoorId)
}

const outcomes: Record<IncidentKind, (names: string[], responder: string, title: string) => string> = {
  theft: ([victim], responder) => `${responder}查到是路過的旅人順手拿走的，東西追回來了，${victim}鬆了一口氣`,
  lost: ([victim], responder, title) => `${responder}陪${victim}一路找，${title.replace(/不見了$/, '')}終於找到了`,
  dispute: ([a, b], responder) => `${responder}聽兩邊說完，${a}和${b}總算各退一步，握手言和`,
  fire: ([victim], responder) => `${responder}把火撲滅了，只燒焦了一個鍋子，${victim}直說謝謝`,
  injury: ([victim], responder) => `${responder}幫${victim}包紮好，扶著慢慢走回鎮上`,
  'fallen-tree': (_names, responder) => `${responder}把倒下的大樹鋸開搬走，路又通了`,
}

function resolve(state: TownSimulationState, incident: Incident, handled: boolean, outdoorId: string) {
  incident.status = 'resolved'
  const responder = onDuty(state, incident.responderId)
  const names = incident.victimIds.map((id) => onDuty(state, id)?.name ?? '鄰居')
  const text = handled && responder
    ? outcomes[incident.kind](names, responder.name, incident.title)
    : `${incident.title}的事，後來大家自己想辦法解決了`
  logJournal(state, [incident.responderId, ...incident.victimIds], `${handled ? '✅' : '…'} ${text}`, 'incident', `incident-${incident.id}`)
  if (handled && responder) {
    for (const victimId of incident.victimIds) befriend(state, victimId, responder.id, 8)
    if (incident.kind === 'dispute' && incident.victimIds.length === 2) befriend(state, incident.victimIds[0], incident.victimIds[1], 10)
    countIncident(state, responder.id)
  }
  for (const victimId of incident.victimIds) {
    const victim = onDuty(state, victimId)
    if (!victim) continue
    if (incident.kind === 'injury' && !victim.interaction) {
      victim.retryAtMinutes = state.timeMinutes
      victim.currentAction = '包紮好了，慢慢走回鎮上'
    }
    if (incident.kind === 'fire' && victim.impulse?.sceneId === outdoorId) victim.impulse = null
  }
}

function countIncident(state: TownSimulationState, responderId: string) {
  state.incidentsHandled = { ...state.incidentsHandled, [responderId]: (state.incidentsHandled?.[responderId] ?? 0) + 1 }
}

/** 還沒處理完的事。 */
export const activeIncidents = (state: Pick<TownSimulationState, 'incidents'>) => (state.incidents ?? []).filter(({ status }) => status !== 'resolved')

/** 給 AI 的小鎮現況：現在的天氣、正在處理的事件（沒開天氣或沒事時省略）。 */
export function townSituation(state: Pick<TownSimulationState, 'weatherEnabled' | 'weather' | 'incidents'>): { weather?: string; alert?: string } {
  const weather = state.weatherEnabled && state.weather ? weatherInfo[state.weather].mood : undefined
  const incident = activeIncidents(state)[0]
  const alert = incident ? `${incident.title}（${incident.status === 'handling' ? '正在處理' : '剛通報'}）`.slice(0, 40) : undefined
  return { ...(weather ? { weather } : {}), ...(alert ? { alert } : {}) }
}
