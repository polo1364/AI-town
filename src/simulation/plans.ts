import { apartmentUnits, groundFloorOf } from '../domain/townProject'
import type { ImpulseStop } from './interactions'
import type { ResidentDefinition, RoutineStop } from './residents'

/**
 * 居民自己排的一天。AI 只提出計畫；這裡負責把它檢查成模擬一定走得通的行程：
 * 地點必須存在、只能在自己的工作地點「工作」、只能在自己家「休息」、時間有上下限。
 */

export interface PlanStopInput {
  sceneId: string
  activity: RoutineStop['activity']
  action: string
  minutes: number
  /** 想在那裡碰到的居民。 */
  meetId?: string | null
  note?: string
  /** 想待在哪個家具旁（例如「噴泉」「布告欄」），比對家具上的動作文字。 */
  spot?: string | null
  /** AI 說這一站是為了這場的主題去做的。 */
  themed?: boolean
}

export interface PlanInput {
  /** 模擬裡的第幾天（從 0 起算，等於 Math.floor(timeMinutes / 1440)）。 */
  day: number
  thought: string
  stops: PlanStopInput[]
}

export interface PlannedStop extends ImpulseStop {
  note?: string
  /** 居民自己排的站：到了以後顯示自己想做的事，而不是家具上的通用動作。 */
  planned: true
  /** 為了這場的主題去做的事：到了以後算進主題的進度（跟沒開 AI 時「為主題跑腿」一樣）。 */
  themed?: true
  /** 鎮長（玩家）親自請託的事：上班時間也會去。 */
  byPlayer?: true
}

export interface ResidentPlan {
  day: number
  thought: string
  stops: PlannedStop[]
  /** 目前做到第幾站（會循環，跟固定作息一樣）。 */
  index: number
  /** false：計畫是在居民做著別的事時收到的，做完手上的事才開始第一站。 */
  started: boolean
}

/** 當下的決定：做完手上的事以後，先去做這件事，再回到原本的計畫。 */
export interface DecisionInput {
  thought: string
  stop: PlanStopInput
  /** 玩家在布告欄上點名請居民去做的事。 */
  requestedBy?: 'player'
}

/** 玩家的悄悄話：告訴某位居民一件事。 */
export interface WhisperInput { text: string; sceneId?: string | null; at?: number | null }

export type DecisionEntry =
  | { kind: 'plan'; time: number; residentId: string; input: PlanInput }
  | { kind: 'decision'; time: number; residentId: string; input: DecisionInput }
  | { kind: 'whisper'; time: number; residentId: string; input: WhisperInput }
  | { kind: 'share'; time: number; residentId: string; input: WhisperInput }
  | { kind: 'notice'; time: number; residentId: string; input: WhisperInput }

export const MIN_PLAN_STOPS = 2
export const MAX_PLAN_STOPS = 6
const MIN_MINUTES = 15
const MAX_MINUTES = 150

/** 各場所適合的互動物件關鍵字，用來挑站位。 */
export const scenePreferredActions: Record<string, readonly string[]> = {
  'cafe-interior': ['喝', '咖啡'], 'market-interior': ['採買', '貨架'], 'library-interior': ['閱讀'],
  'florist-interior': ['花'], 'home-hill': ['休息'], 'home-river': ['休息'], 'town-square': ['欣賞', '休息'],
  'home-pine': ['休息'], 'apartment-lobby': ['休息'], 'apartment-b-lobby': ['休息'],
  'bakery-interior': ['麵包', '甜點'], 'post-office': ['寄信', '包裹'],
  ...Object.fromEntries(apartmentUnits.map(({ sceneId }) => [sceneId, ['休息']])),
}

export const dayOf = (minutes: number) => Math.floor(minutes / 1440)

/** 這位居民可以「工作」的地點：固定作息裡有工作的場所。 */
export const workplacesOf = (definition: ResidentDefinition) =>
  new Set(definition.routine.filter(({ activity }) => activity === 'working').map(({ sceneId }) => sceneId))

/** 上班時間（一天裡的第幾分鐘）：早上九點到下午五點。中午照樣去吃午餐，吃完回來。 */
export const SHIFT_START = 9 * 60
export const SHIFT_END = 17 * 60
export const shiftAt = (minutes: number) => {
  const clock = ((minutes % 1440) + 1440) % 1440
  return clock >= SHIFT_START && clock < SHIFT_END
}

/**
 * 這個人上班的店或辦公的地方（室內、不是自己家）：咖啡館、花店、雜貨鋪、書屋、麵包坊、郵局、大樓櫃台、警察局、消防局。
 * 在家工作的畫家、在街上擺攤賣藝巡山的人、沒有固定工作的人沒有。
 */
export const shopsOf = (definition: ResidentDefinition, outdoorId = 'town-square') =>
  [...workplacesOf(definition)].filter((sceneId) => sceneId !== definition.homeSceneId && sceneId !== outdoorId)

/** 這一站是不是在做自己的工作：在自己工作的地方上班（警察上街巡邏、郵差沿街送信也算）。 */
export const isWorkStop = (stop: { sceneId: string; activity: string }, definition: ResidentDefinition) =>
  stop.activity === 'working' && workplacesOf(definition).has(groundFloorOf(stop.sceneId))

/**
 * 現在是不是這個人的上班時間：有店要顧、九點到五點、白天醒著。
 * 剛搬來的那一天先整理新家，隔天才開始上班。
 */
export const onShift = (resident: { phase: 'day' | 'night'; arrivedAt?: number }, definition: ResidentDefinition, now: number) =>
  resident.phase === 'day' && shiftAt(now) && shopsOf(definition).length > 0
  && !(resident.arrivedAt !== undefined && dayOf(resident.arrivedAt) === dayOf(now))

/** 上班時間輪到第 index 件事時做的工作：自己平常作息裡的工作，一件一件輪。 */
export const shiftWorkStop = (definition: ResidentDefinition, index: number) => {
  const work = definition.routine.filter((stop) => stop.activity === 'working')
  return work.length ? work[((index % work.length) + work.length) % work.length] : null
}

/** 在家（或上班的地方）做這些事就是要煮飯、吃飯。 */
const MEAL_AT_HOME = /煮|做飯|做菜|下廚|早餐|午餐|晚餐|吃飯|用餐/

/** 固定作息裡在這個地方工作時找的位置。 */
const jobWordsAt = (definition: ResidentDefinition, sceneId: string) => [...new Set(definition.routine
  .filter((stop) => stop.activity === 'working' && stop.sceneId === sceneId).flatMap(({ preferredActions }) => preferredActions))]

/** 工作位置的關鍵字裡太籠統、各行各業都會用到的字：靠這些分不出是哪一行的工作。 */
const GENERIC_JOB_WORDS = new Set(['休息', '欣賞', '逛', '小吃', '整理', '管理', '修理', '用餐', '看風景', '湖邊'])

/**
 * AI 把自己本業的工作排到別的地方（麵包師傅「去咖啡館烤可頌」）：改回自己上班的地方做。
 * 只看說是「工作」、而且做的事對得上自己某個工作地點的那一站；去別家店調查、幫忙之類的照原本的地方。
 */
const ownWorkplaceFor = (definition: ResidentDefinition, sceneId: string, activity: string, action: string) => {
  const workplaces = workplacesOf(definition)
  if (activity !== 'working' || workplaces.has(sceneId)) return sceneId
  return [...workplaces].find((place) => jobWordsAt(definition, place).some((word) => !GENERIC_JOB_WORDS.has(word) && action.includes(word))) ?? sceneId
}

const clean = (text: string, limit: number) => [...text.replace(/[\r\n\t「」"]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, limit).join('')

/** 檢查並整理一站行程；地點不存在或沒有動作就回傳 null。 */
export function validateStop(raw: PlanStopInput, definition: ResidentDefinition, sceneIds: ReadonlySet<string>, residentIds: ReadonlySet<string>): PlannedStop | null {
  if (!raw || typeof raw.sceneId !== 'string' || !sceneIds.has(raw.sceneId)) return null
  const action = clean(String(raw.action ?? ''), 10)
  if (!action) return null
  const workplaces = workplacesOf(definition)
  const sceneId = ownWorkplaceFor(definition, raw.sceneId, raw.activity, action)
  const home = sceneId === definition.homeSceneId
  let activity: RoutineStop['activity'] = raw.activity
  if (activity === 'working' && !workplaces.has(sceneId)) activity = home ? 'resting' : 'visiting'
  if (activity === 'resting' && !home) activity = 'visiting'
  if (activity !== 'working' && activity !== 'resting' && activity !== 'visiting') activity = home ? 'resting' : 'visiting'
  const minutes = Math.round(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Number(raw.minutes) || 30)))
  const meetId = raw.meetId && raw.meetId !== definition.id && residentIds.has(raw.meetId) ? raw.meetId : undefined
  const spot = typeof raw.spot === 'string' ? clean(raw.spot, 6) : ''
  // 在家或上班的地方煮飯、吃飯：先到廚房煮（煮好會坐到餐桌吃）；消防員「煮大鍋飯」不會跑去裝備架。
  const cooking = (home || activity === 'working') && MEAL_AT_HOME.test(action) ? ['準備晚餐'] : []
  const preferred = [...cooking, ...(spot ? [spot] : []), ...(scenePreferredActions[sceneId] ?? ['休息'])]
  return {
    sceneId, activity, action, durationMinutes: minutes, planned: true,
    // 上班時先找自己工作的位置（咖啡師去吧台沖咖啡），不要坐到客人的位子。
    preferredActions: activity === 'working' ? [action, ...cooking, ...jobWordsAt(definition, sceneId), ...preferred] : preferred,
    ...(meetId ? { friendId: meetId } : {}),
    ...(raw.note ? { note: clean(String(raw.note), 40) } : {}),
    ...(raw.themed === true ? { themed: true as const } : {}),
  }
}

export function validatePlan(
  input: PlanInput, definition: ResidentDefinition, sceneIds: ReadonlySet<string>, residentIds: ReadonlySet<string>,
): ResidentPlan | null {
  if (!Number.isInteger(input.day) || input.day < 0 || !Array.isArray(input.stops)) return null
  const stops = input.stops.slice(0, MAX_PLAN_STOPS)
    .map((raw) => validateStop(raw, definition, sceneIds, residentIds))
    .filter((stop): stop is PlannedStop => stop !== null)
  if (stops.length < MIN_PLAN_STOPS) return null
  return { day: input.day, thought: clean(String(input.thought ?? ''), 60), stops, index: 0, started: true }
}

export const cleanThought = (text: string) => clean(String(text ?? ''), 60)
