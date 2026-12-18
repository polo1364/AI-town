import type { MapProject } from '../domain/mapProject'
import { groundFloorOf, isHomeScene } from '../domain/townProject'
import { befriend, bumpTheme, countStat, friendshipOf, logJournal, random, type ImpulseStop } from './interactions'
import { remember } from './relationshipMemory'
import { createNews } from './news'
import { maliceOf } from './personalities'
import { MAYOR_ID } from './residents'
import { themeRules } from './themes'
import type { ResidentState, TownSimulationState } from './townSimulation'
import { weatherInfo } from './weather'

/** 小鎮裡不太好的事：要靠警察阿正或消防員阿勇（山上受傷時是巡山員阿森）處理。 */
export type IncidentKind = 'theft' | 'fire' | 'injury' | 'lost' | 'dispute' | 'fallen-tree' | 'prank'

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
  /** 幹壞事的人（壞心眼的居民偷東西、惡作劇時才有）。警察處理完就會查出來。 */
  culpritId?: string
  /** 趁屋主不在溜進別人家偷東西（只有小偷不用敲門）。 */
  burglary?: boolean
}

export const incidentInfo: Record<IncidentKind, { emoji: string; label: string }> = {
  theft: { emoji: '🕵️', label: '失竊' },
  fire: { emoji: '🔥', label: '火警' },
  injury: { emoji: '🩹', label: '受傷' },
  lost: { emoji: '🔎', label: '東西不見' },
  dispute: { emoji: '💢', label: '鄰居糾紛' },
  'fallen-tree': { emoji: '🌳', label: '大樹倒了' },
  prank: { emoji: '😈', label: '惡作劇' },
}

/** 多久看一次有沒有事（分鐘）。 */
export const INCIDENT_CHECK_MINUTES = 30
/** 平常每次有事的機率；一天大約一兩件。 */
export const INCIDENT_CHANCE = 0.045
const FIRE_EVACUATION = '跑到屋外等消防員'
/** 處理的人太久沒趕到，事情就自己落幕。 */
const GIVE_UP_MINUTES = 240
const INCIDENT_LIMIT = 40

const shopNames: Record<string, string> = {
  'cafe-interior': '小麥咖啡館', 'market-interior': '山谷雜貨鋪', 'florist-interior': '花房工坊', 'library-interior': '森林書屋',
  'bakery-interior': '晨光麵包坊', 'post-office': '小鎮郵局',
}
const shopWords: Record<string, readonly string[]> = {
  'cafe-interior': ['咖啡'], 'market-interior': ['招呼', '貨架'], 'florist-interior': ['花'], 'library-interior': ['閱讀'],
  'bakery-interior': ['麵包', '甜點'], 'post-office': ['信件', '包裹'],
}
const homeNames: Record<string, string> = {
  'home-hill': '山坡小屋', 'home-river': '溪畔小屋', 'home-pine': '松林小屋', 'cafe-interior': '小麥咖啡館', 'bakery-interior': '晨光麵包坊',
}
const lostThings = ['錢包', '鑰匙', '貓咪', '心愛的雨傘', '腳踏車', '眼鏡', '手錶', '日記本', '帽子', '小狗', '耳機', '相機']
const stolenThings = ['零錢罐', '一盆剛到的盆栽', '新進的書', '一籃水果', '店門口的招牌', '一盒剛烤好的餅乾', '收銀台上的筆', '一袋咖啡豆']
/** 壞心眼的人對別人做的惡作劇：（受害的人的名字）＿＿＿。 */
const pranks: ReadonlyArray<{ title: (name: string) => string; action: (name: string) => string }> = [
  { title: (name) => `${name}的腳踏車輪胎被人放了氣`, action: (name) => `調查${name}的腳踏車被放氣` },
  { title: (name) => `有人在${name}家門口亂塗鴉`, action: (name) => `調查${name}家門口的塗鴉` },
  { title: (name) => `${name}晾的衣服被人丟進了溪裡`, action: (name) => `幫${name}撈衣服、找犯人` },
  { title: (name) => `有人把${name}的鞋子藏起來了`, action: (name) => `幫${name}找鞋子` },
  { title: (name) => `${name}的信箱被塞滿了惡作劇紙條`, action: (name) => `調查${name}信箱裡的紙條` },
  { title: (name) => `有人在${name}的咖啡裡加了鹽`, action: (name) => `調查${name}的咖啡被加鹽` },
]

const dayTime = (minutes: number) => { const minute = minutes % 1440; return minute >= 420 && minute < 1230 }
const pickOne = <T>(state: TownSimulationState, items: readonly T[]): T => items[Math.floor(roll(state) * items.length) % items.length]
/** 事件用自己的亂數，開了事件也不會打亂居民日常的偶遇。 */
function roll(state: TownSimulationState): number {
  const rng = { rngState: state.incidentRngState ?? 1 } as Parameters<typeof random>[0]
  const value = random(rng)
  state.incidentRngState = rng.rngState
  return value
}

const busy = (resident: ResidentState) => !!resident.interaction || resident.phase === 'night' || (resident.travel?.stage === 'boarding' || resident.travel?.stage === 'riding')
const onDuty = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)
/** 這個人現在是不是正趕去（或正在）處理這件事。用編號認，存檔再讀回來也認得。 */
const onCase = (responder: ResidentState, incident: Incident) => responder.impulse?.incidentId === incident.id
export const awaitingRescue = (state: TownSimulationState, id: string) => state.incidentsEnabled &&
  state.incidents?.some(event => event.kind === 'injury' && event.status !== 'resolved' && event.victimIds.includes(id))

/** 每一步：開了小鎮事件就看要不要出事、派人去處理、處理完記下來（會直接修改傳入的狀態）。 */
export function serviceIncidents(state: TownSimulationState, project: MapProject, outdoorId: string) {
  if (!state.incidentsEnabled) return
  // 複製還沒結束的事件再修改，不動到上一個狀態（模擬是純函式）。
  state.incidents = (state.incidents ?? []).map((incident) => incident.status === 'resolved' ? incident : { ...incident })
  for (const incident of state.incidents) if (incident.status !== 'resolved') followUp(state, incident, outdoorId)
  // 關掉隨機事件（小說劇場預設）：警消還在，只是不會再出事。
  if (state.randomIncidents === false) return
  const now = state.timeMinutes
  if (now < (state.nextIncidentCheck ?? 0)) return
  state.nextIncidentCheck = Math.floor(now / INCIDENT_CHECK_MINUTES + 1) * INCIDENT_CHECK_MINUTES
  if (!dayTime(now) || state.incidents.some(({ status }) => status !== 'resolved')) return
  const storm = state.weather === 'storm'
  if (roll(state) >= INCIDENT_CHANCE * (storm ? 2.5 : 1) * (themeRules(state.theme)?.incidents ?? 1)) return
  const incident = createIncident(state, project, outdoorId, storm)
  if (!incident) return
  state.incidents = [...state.incidents, incident].slice(-INCIDENT_LIMIT)
  if (TRACKED_CASES.has(incident.kind)) bumpTheme(state, 'cases')
  report(state, incident, outdoorId)
}

function createIncident(state: TownSimulationState, project: MapProject, outdoorId: string, storm: boolean): Incident | null {
  const sceneIds = new Set(project.scenes.map(({ id }) => id))
  const people = state.residents.filter((resident) => !busy(resident) && resident.id !== MAYOR_ID && resident.role !== 'police' && resident.role !== 'firefighter')
  const police = onDuty(state, 'zheng')
  const firefighter = onDuty(state, 'yong')
  const ranger = state.residents.find((resident) => resident.role === 'ranger')
  const id = (state.incidentSeq ?? 0) + 1
  const base = { id, reportedAt: state.timeMinutes, status: 'reported' as const }
  const options: Array<{ weight: number; make: () => Incident | null }> = []
  // 失竊案主題：偷東西、惡作劇、掉東西的事比較常發生。
  const theft = themeRules(state.theme)?.theft ?? 1
  // 鎮上壞心眼的人（反派性格）：會偷東西、惡作劇。沒有反派時不多擲骰子，原本的事件順序不變。
  const villains = people.filter((resident) => maliceOf(state.traits?.[resident.id]) > 0)
  if (police) {
    // 店裡的東西被偷了。
    options.push({ weight: theft, make: () => {
      const worker = pickOne(state, people.filter((resident) => resident.activity === 'working' && shopNames[resident.sceneId]))
      if (!worker) return null
      const thing = pickOne(state, stolenThings)
      const suspects = villains.filter((resident) => resident.id !== worker.id)
      const culprit = suspects.length && roll(state) < 0.6 ? pickOne(state, suspects) : undefined
      return { ...base, kind: 'theft', sceneId: worker.sceneId, victimIds: [worker.id], responderId: police.id,
        title: `${shopNames[worker.sceneId]}的${thing}不見了`,
        stop: { sceneId: worker.sceneId, activity: 'working', action: `調查${shopNames[worker.sceneId]}失竊`, preferredActions: shopWords[worker.sceneId] ?? ['休息'], durationMinutes: 40, keepAction: true },
        ...(culprit ? { culpritId: culprit.id } : {}) }
    } })
    // 壞心眼的人惡作劇。
    if (villains.length) options.push({ weight: Math.min(2, 0.8 * villains.length) * theft, make: () => {
      const culprit = pickOne(state, villains)
      const victim = pickOne(state, people.filter((resident) => resident.id !== culprit.id && resident.phase === 'day'))
      if (!victim) return null
      const prank = pickOne(state, pranks)
      return { ...base, kind: 'prank', sceneId: victim.sceneId, victimIds: [victim.id], responderId: police.id, culpritId: culprit.id,
        title: prank.title(victim.name),
        stop: { sceneId: victim.sceneId, activity: 'working', action: prank.action(victim.name), preferredActions: ['欣賞', '休息', '咖啡', '閱讀'], durationMinutes: 30, keepAction: true } }
    } })
    // 小偷趁屋主出門，溜進別人家偷東西：小偷不敲門，警察再到那戶調查。
    if (villains.length) options.push({ weight: 0.6 * theft, make: () => {
      const culprit = pickOne(state, villains)
      const victim = pickOne(state, people.filter((resident) => resident.id !== culprit.id && resident.phase === 'day'
        && groundFloorOf(resident.sceneId) !== resident.homeSceneId && isHomeScene(resident.homeSceneId) && sceneIds.has(resident.homeSceneId)))
      if (!victim) return null
      const thing = pickOne(state, stolenThings)
      return { ...base, kind: 'theft', sceneId: victim.homeSceneId, victimIds: [victim.id], responderId: police.id, culpritId: culprit.id, burglary: true,
        title: `${victim.name}家遭小偷，${thing}不見了`,
        stop: { sceneId: victim.homeSceneId, activity: 'working', action: `到${victim.name}家調查失竊`, preferredActions: ['休息', '閱讀', '用餐'], durationMinutes: 40, keepAction: true } }
    } })
    // 有人弄丟了東西。
    options.push({ weight: 0.7 * theft, make: () => {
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
      const cook = pickOne(state, people.filter((resident) => homeNames[resident.sceneId] || isHomeScene(resident.sceneId)))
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
      // 途中也可能扭傷，使用當下的站位，不用原本的目的地。
      const place = hiker.activity === 'walking' || hiker.travel ? '途中'
        : /看風景|山頂/.test(hiker.currentAction) ? '山上' : /溪邊/.test(hiker.currentAction) ? '溪邊' : '湖邊'
      return { ...base, kind: 'injury', sceneId: outdoorId, victimIds: [hiker.id], responderId: rescuer.id,
        title: `${hiker.name}在${place}扭到了腳`,
        stop: { sceneId: outdoorId, activity: 'working', action: `去救扭傷的${hiker.name}`, standAt: { ...hiker.position }, preferredActions: [], durationMinutes: 30, keepAction: true } }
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
      incident.stop = { ...incident.stop, incidentId: id }
      state.incidentSeq = id
      if (incident.culpritId) countStat(state, incident.culpritId, 'schemes')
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
      victim.impulse = { sceneId: outdoorId, activity: 'visiting', action: FIRE_EVACUATION, preferredActions: ['欣賞', '休息'], durationMinutes: 40, keepAction: true }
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
      victim.speech = { text: incident.kind === 'dispute' ? '你講不講道理啊！' : incident.kind === 'prank' ? '到底是誰幹的好事！' : '怎麼辦，東西不見了……', from: state.timeMinutes, until: state.timeMinutes + 8 }
    }
  }
  // 小偷撬開門鎖溜進去翻東西（只有小偷可以不敲門就進別人家）。
  const culprit = incident.burglary && incident.culpritId ? onDuty(state, incident.culpritId) : undefined
  if (culprit && !culprit.interaction) {
    culprit.impulse = { sceneId: incident.sceneId, activity: 'visiting', action: '趁沒人在家，溜進去翻東西', preferredActions: ['休息', '閱讀'], durationMinutes: 12, keepAction: true, sneak: true }
    culprit.nextUp = null
    culprit.destination = null
    culprit.path = []
    culprit.activity = 'waiting'
    culprit.retryAtMinutes = state.timeMinutes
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
    // 舊存檔可能仍指向景點；重派到傷者所在位置後才能開始處理。
    if (incident.kind === 'injury') {
      const victim = onDuty(state, incident.victimIds[0])
      if (!victim || victim.sceneId !== incident.sceneId) return resolve(state, incident, false, outdoorId)
      const { x, y } = victim.position
      if (incident.stop.standAt?.x !== x || incident.stop.standAt.y !== y) {
        incident.stop = { ...incident.stop, standAt: { x, y } }
        dispatch(state, incident)
        return
      }
      if (onCase(responder, incident) && responder.activity === 'working' &&
          (responder.position.x !== x || responder.position.y !== y)) {
        dispatch(state, incident)
        return
      }
    }
    // 剛好在聊天、還沒出發：聊完再派一次。
    if (!onCase(responder, incident) && !responder.interaction && responder.phase === 'day') dispatch(state, incident)
    if (onCase(responder, incident) && responder.sceneId === incident.sceneId && responder.activity === 'working') {
      incident.status = 'handling'
      logJournal(state, [responder.id, ...incident.victimIds], `${responder.name}趕到了，開始處理：${incident.title}`, 'incident', `incident-${incident.id}`)
    }
    return
  }
  // 處理的時間到了，行程結束就算處理完。
  if (!onCase(responder, incident)) resolve(state, incident, true, outdoorId)
}

const outcomes: Record<IncidentKind, (names: string[], responder: string, title: string, culprit?: string) => string> = {
  theft: ([victim], responder, _title, culprit) => culprit
    ? `${responder}查到是${culprit}偷偷拿走的，東西追回來了，${culprit}被狠狠訓了一頓`
    : `${responder}查到是路過的旅人順手拿走的，東西追回來了，${victim}鬆了一口氣`,
  prank: ([victim], responder, _title, culprit) => culprit
    ? `${responder}查出是${culprit}幹的好事，要${culprit}向${victim}道歉`
    : `${responder}查了半天，還是不知道是誰對${victim}惡作劇`,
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
  const culprit = incident.culpritId ? onDuty(state, incident.culpritId) : undefined
  const text = handled && responder
    ? outcomes[incident.kind](names, responder.name, incident.title, culprit?.name)
    : incident.culpritId ? `${incident.title}的事不了了之，大家都在猜是誰幹的` : `${incident.title}的事，後來大家自己想辦法解決了`
  logJournal(state, [incident.responderId, ...incident.victimIds], `${handled ? '✅' : '…'} ${text}`, 'incident', `incident-${incident.id}`)
  if (handled && responder) {
    for (const victimId of incident.victimIds) {
      befriend(state, victimId, responder.id, 8)
      remember(state, responder.id, victimId, 'help')
    }
    if (incident.kind === 'dispute' && incident.victimIds.length === 2) {
      befriend(state, incident.victimIds[0], incident.victimIds[1], 10)
      remember(state, incident.victimIds[0], incident.victimIds[1], 'reconcile')
    }
    countIncident(state, responder.id)
    if (TRACKED_CASES.has(incident.kind)) bumpTheme(state, 'solved')
    if (culprit) { caught(state, incident, culprit, responder); bumpTheme(state, 'caught') }
  }
  for (const victimId of incident.victimIds) {
    const victim = onDuty(state, victimId)
    if (!victim) continue
    if (incident.kind === 'injury' && !victim.interaction) {
      victim.retryAtMinutes = state.timeMinutes
      victim.currentAction = '包紮好了，慢慢走回鎮上'
    }
    // 等候結束後可能已在前往另一個戶外活動，結案只取消原本的疏散行程。
    if (incident.kind === 'fire' && victim.impulse?.sceneId === outdoorId && victim.impulse.action === FIRE_EVACUATION) victim.impulse = null
  }
}

/** 壞事被查出來了：受害的人和警察都對他印象變差，這件事也會在鎮上傳開。 */
function caught(state: TownSimulationState, incident: Incident, culprit: ResidentState, responder: ResidentState) {
  for (const victimId of incident.victimIds) {
    // 爛好人、聖母心（壞心眼是 -2）的人不記仇，還會原諒對方。
    const forgiving = maliceOf(state.traits?.[victimId]) <= -2
    befriend(state, victimId, culprit.id, forgiving ? 2 : -12)
    remember(state, culprit.id, victimId, forgiving ? 'reconcile' : 'harm')
    const victim = onDuty(state, victimId)
    if (forgiving && victim) {
      logJournal(state, [victimId, culprit.id], `${victim.name}原諒了${culprit.name}：「沒關係，我相信你下次不會再這樣了。」`, 'scheme')
      if (!victim.interaction) victim.speech = { text: '沒關係，我原諒你。', from: state.timeMinutes, until: state.timeMinutes + 8 }
    }
  }
  befriend(state, responder.id, culprit.id, -5)
  createNews(state, { text: `${culprit.name}${incident.kind === 'theft' ? '偷東西' : '惡作劇'}被${responder.name}抓到了`, origin: responder.id, tellIds: [responder.id, ...incident.victimIds], aboutId: culprit.id })
  if (!culprit.interaction) culprit.speech = { text: pickOne(state, ['我、我只是開個玩笑嘛……', '哼，算你厲害。', '下次不會被抓到的。']), from: state.timeMinutes, until: state.timeMinutes + 8 }
}

/** 失竊案主題算進「案子」的事件。 */
const TRACKED_CASES: ReadonlySet<IncidentKind> = new Set(['theft', 'prank', 'lost'])

function countIncident(state: TownSimulationState, responderId: string) {
  state.incidentsHandled = { ...state.incidentsHandled, [responderId]: (state.incidentsHandled?.[responderId] ?? 0) + 1 }
}

/** 還沒處理完的事。 */
export const activeIncidents = (state: Pick<TownSimulationState, 'incidents'>) => (state.incidents ?? []).filter(({ status }) => status !== 'resolved')

/** 給 AI 的小鎮現況：現在的天氣、正在處理的事件（沒開天氣或沒事時省略）。 */
export function townSituation(state: Pick<TownSimulationState, 'weatherEnabled' | 'weather' | 'incidents' | 'theme'>): { weather?: string; alert?: string; theme?: string } {
  const weather = state.weatherEnabled && state.weather ? weatherInfo[state.weather].mood : undefined
  const incident = activeIncidents(state)[0]
  const alert = incident ? `${incident.title}（${incident.status === 'handling' ? '正在處理' : '剛通報'}）`.slice(0, 40) : undefined
  // 這場遊戲的主題：AI 思考和說話時都記得小鎮這陣子在忙什麼。
  const theme = state.theme?.prompt.slice(0, 120)
  return { ...(weather ? { weather } : {}), ...(alert ? { alert } : {}), ...(theme ? { theme } : {}) }
}
