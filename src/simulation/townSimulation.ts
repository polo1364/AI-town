import { assets } from '../assets/manifest'
import { approach, bondOf, remember, type Relationships } from './relationshipMemory'
import { BIKE_DOCKS, eastActivities, elevatorMinutes, groundFloorOf, homeCapacity, isHomeScene, isTowerScene, LAKE_STROLL_WORDS, NOTICE_BOARD_ID, TOWN_GATE_SPAWN, towerLevelOf, upstairsActivities } from '../domain/townProject'
import type { HalfGridPoint, MapObject, MapProject, MapScene } from '../domain/mapProject'
import { buildWalkGrid, findPath, isReachable, type WalkGrid } from '../preview/navigation'
import {
  befriend, bumpTheme, DEFAULT_SEED, eastOuting, finishInteractions, friendshipOf, initialFriendships, logJournal, pairKey, random, rollImpulse, sceneNames, startInteractions, themeErrand, traitsOf,
  type ImpulseStop, type JournalEntry, type ResidentInteraction, type ResidentStats, type Speech,
} from './interactions'
import { personalityFor, traitsFrom, type Traits } from './personalities'
import { isRainy, weatherAt, weatherInfo, type WeatherKind } from './weather'
import { clearSky } from './weatherSense'
import {
  BOARDING_MINUTES, bikeAvailability, bikeDropFor, HALF_GRID_STEPS_PER_MINUTE, doorSideOf, bikeStation, curbNear, RIDE_SPEED, routeBetween, EMERGENCY_MIN_WALK, initialBikes, initialVehicles, planBikeTrip, rideSpeedOf, roadGridOf, VEHICLE_HOMES,
  type Travel, type Vehicle,
} from './vehicles'
import { awaitingRescue, serviceIncidents, type Incident } from './incidents'
import { maybeBreakBike, rentableBikes, serviceRepairs, type RepairJob } from './repairs'
import { BOARD_ORIGIN, cleanNewsText, createNews, isFresh, newsKnownBy, newsTextAt, type NewsItem } from './news'
import { themedWeather, themeRules, themeThoughtsFor, type TownTheme } from './themes'
import { sameNotice, type StoryPack } from '../story/storyPack'
import { chapterFor, createStory, dueBeats, STORY_ORIGIN, storyCast, storyResidentIds, storyThemeFor, type StoryBeat, type TownStory } from '../story/storyMode'
import { closeEpisode, noteEpisode, type EpisodeNotes, type EpisodeRecord } from './episodes'
import { asleepAt, nightHabitOf, nightOf, nightStopsAt, quietHours, type NightHabit } from './nightHabits'
import { describeExperience, PATTERN_MEMORY, pickThought, THOUGHT_MEMORY, type Experience } from './thoughts'
import {
  cleanThought, dayOf, isWorkStop, onShift, shiftWorkStop, shopsOf, validatePlan, validateStop,
  type DecisionEntry, type DecisionInput, type PlanInput, type PlannedStop, type ResidentPlan, type WhisperInput,
} from './plans'
import {
  cleanCast, definitionOf, MAYOR_ID, newcomerDefinitions, setCast, type Cast, newcomerOf, residentDefinitions, serviceDefinitions,
  type ResidentActivity, type ResidentDefinition, type ResidentRole, type RoutineStop,
} from './residents'

type Facing = NonNullable<MapObject['interaction']>['facing']
type Destination = {
  kind: 'portal'
  position: HalfGridPoint
  portalId: string
  targetSceneId: string
  targetSpawnId: string
} | {
  kind: 'activity'
  position: HalfGridPoint
  objectId: string | null
  boatSlot?: 0 | 1
  action: string
  facing: Facing
}

export interface ResidentState {
  id: string
  name: string
  role: ResidentRole
  spriteId: string
  homeSceneId: string
  sceneId: string
  position: HalfGridPoint
  activity: ResidentActivity
  currentAction: string
  targetSceneId: string | null
  facing: Facing
  routineIndex: number
  /** 每天在工作地點、公共場所和家裡各安排至多一次二樓活動。 */
  upstairsDays?: Partial<Record<'staff' | 'guest' | 'home', number>>
  phase: 'day' | 'night'
  path: HalfGridPoint[]
  destination: Destination | null
  activityUntil: number
  retryAtMinutes: number
  movementCredit: number
  /** 正在進行的閒聊；聊完會回到 resume 記錄的活動。 */
  interaction: ResidentInteraction | null
  /** 頭上對話泡泡的文字與顯示時段（模擬分鐘）。 */
  speech: Speech | null
  /** 臨時起意插入的行程，完成後回到原本的作息。 */
  impulse: ImpulseStop | null
  lastInvitationAt?: number
  /** 晚上醒著（夜貓子、失眠）的事已經記進生活紀錄的那一晚（nightOf）。 */
  nightNoted?: number
  /** 大家睡了還醒著（21:00–07:00 之間醒著）。換成晚上的作息時用。 */
  lateNight?: boolean
  /** 現在是上班時間、要待在店裡（店員才有）。上班、下班那一刻換安排時用。 */
  onShift?: boolean
  /** 上一次坐下來吃東西（吃飯、吃早點、吃麵包）的時間：到了午餐、晚餐時間還沒吃就會去吃。 */
  ateAt?: number
  socialCooldownUntil: number
  /** 居民自己排的今天計畫；沒有或不是今天的就照固定作息。 */
  plan: ResidentPlan | null
  /** 這一站想碰到的居民（計畫或臨時起意指定）。 */
  seekingId: string | null
  /** 當下決定要做的事：手上的事做完就去做，然後回到原本的計畫。 */
  nextUp: PlannedStop | null
  /** 從外地搬來的居民：搬進小鎮的模擬時間。原本就住在這裡的居民沒有。 */
  arrivedAt?: number
  /** 站在電梯前等電梯：電梯到的時間。 */
  elevatorAt?: number
  /** 這趟路騎腳踏車或開警車、消防車（見 vehicles.ts）。 */
  travel?: Travel
  /** 剛走出電梯的時間（電梯門會開一下）。 */
  leftElevatorAt?: number
  /** 站在住家門口：自己家是拿鑰匙開門，別人家是敲門或按門鈴等人來開，到這個時間才有結果。 */
  doorAt?: number
  /** 剛開過的住家大門（在哪個場景、門的位置），開到 until 這個時間。 */
  doorOpen?: { sceneId: string; position: HalfGridPoint; until: number }
  /** 最近想過的內心話，短時間內不重複。 */
  recentThoughts?: string[]
  /** 正在醞釀的念頭：開著 AI 時先交給 AI 寫，等不到就用 text 這句規則寫的。 */
  pendingThought?: PendingThought
  /** 最近用過的內心話句型，換了名字也先不用。 */
  recentPatterns?: string[]
  /** 已經想過的經歷（日誌流水號）。 */
  thoughtSeq?: number
}

export interface TownSimulationState {
  /** Absolute simulation minutes: 480 is day one at 08:00. */
  timeMinutes: number
  minutesPerSecond: number
  remainderMinutes: number
  residents: ResidentState[]
  /** 是否啟用居民之間的隨機互動與臨時行程。 */
  interactionsEnabled: boolean
  rngState: number
  friendships: Record<string, number>
  relationships?: Relationships
  pairCooldowns: Record<string, number>
  journal: JournalEntry[]
  journalSeq: number
  /** 外部（AI）送進來的計畫，依收到的模擬時間記錄；照順序重放可得到同一段生活。 */
  decisionLog: DecisionEntry[]
  /** 小鎮裡流傳的消息。 */
  news: NewsItem[]
  newsSeq: number
  /** 是否會有新居民隨機從外地搬來。 */
  newcomersEnabled: boolean
  /** 搬家用的亂數（和居民日常的亂數分開，搬家不會打亂其他人的偶遇）。 */
  moveInRngState: number
  /** 上一次看有沒有人要搬來的是第幾天；每天 10:00 看一次。 */
  moveInDay: number
  /** 連續幾天沒有人搬來；連續兩天落空，第三天一定有人來。 */
  moveInMisses: number
  /** 內心話交給 AI 寫（有可用的 AI 時由畫面開啟）；沒開就全用規則。 */
  aiThoughts?: boolean
  /** 噴泉旁布告欄上的公告，最新的在最後。 */
  board: BoardPost[]
  boardSeq: number
  /** 鎮長手上還沒貼出去的公告：走到布告欄才貼。 */
  pendingNotices: Array<{ input: WhisperInput; queuedAt: number }>
  /** 這場遊戲每位居民（含之後搬來的）挑的性格 id；沒有就是一般特質。 */
  personalities?: Record<string, string>
  traits?: Record<string, Traits>
  /** 每位居民這場遊戲做過的事，結局用。 */
  stats?: Record<string, ResidentStats>
  /** 這場遊戲玩幾天；null 是不結束。 */
  gameDays?: number | null
  /** 這場遊戲的主題（開新遊戲時選的）；沒有就是平常的日子。 */
  theme?: TownTheme
  /** 開新遊戲時改的名字和職業（讀檔時要先套回去）。 */
  cast?: Cast
  /** 小說劇場：照劇本包一天演一章（沒選就沒有）。 */
  story?: TownStory
  /** 警車、消防車停在哪、誰在開。舊存檔沒有，第一次用到時才建立。 */
  vehicles?: Vehicle[]
  /** 每個租借站現在有幾台腳踏車。 */
  bikes?: Record<string, number>
  /** 每個租借站有幾台壞掉、等維修師來修的腳踏車（算在 bikes 裡，但不能借）。 */
  brokenBikes?: Record<string, number>
  /** 維修師現在在修什麼；working 表示已經到了、動手在修。 */
  repairJob?: { job: RepairJob; startedAt: number; working: boolean }
  /** 跟主題有關的事發生了幾次（結局評主題用）。 */
  themeProgress?: Record<string, number>
  /** 影集：已經收尾的每一集（集名、精彩片段、下集預告）。 */
  episodes?: EpisodeRecord[]
  /** 影集：今天這一集到目前為止記下的精彩候選。 */
  episodeNotes?: EpisodeNotes
  /** 開了以後有天氣變化與南邊的休閒活動。 */
  weatherEnabled?: boolean
  weatherSeed?: number
  weather?: WeatherKind
  /** 開了以後警察、消防員一開始就在，小鎮偶爾會發生不好的事。 */
  incidentsEnabled?: boolean
  /** false：警消照樣在鎮上、處理還沒結束的事，但不會再隨機出事（小說劇場預設）。 */
  randomIncidents?: boolean
  incidentRngState?: number
  incidents?: Incident[]
  incidentSeq?: number
  nextIncidentCheck?: number
  /** 每個人處理好幾件事（結局用）。 */
  incidentsHandled?: Record<string, number>
}

/** 布告欄上的一張公告；看過的人記在對應消息的 heard 裡。 */
export interface PendingThought {
  /** 念頭冒出來的模擬時間。 */
  at: number
  /** AI 沒回來時用的句子。 */
  text: string
  /** 觸發這個念頭的事（剛經歷的事），給 AI 參考。 */
  triggers: string[]
  /** 當時就在身邊的人。 */
  nearby: string[]
}
/** 念頭等 AI 多久（模擬分鐘）；超過就用規則寫的句子。 */
export const THOUGHT_WAIT_MINUTES = 30

export interface BoardPost {
  id: number
  text: string
  postedAt: number
  newsId: number
  /** 誰貼的（鎮長的 id）。 */
  by?: string
}

/** 布告欄上最多留幾張紙條；紙條貼一天後就被風吹舊、收掉了。 */
export const BOARD_LIMIT = 6
export const BOARD_POST_MINUTES = 1440
/** 站在布告欄前多近看得到公告（半格）。 */
export const BOARD_READ_RANGE = { x: 10, y: 8 }

export interface SimulationOptions {
  minutesPerSecond?: number
  startTimeMinutes?: number
  /** 隨機互動的種子；同一個種子會重現同一段小鎮生活。 */
  seed?: number
  /** 關閉後只跑固定作息，供需要精確行程的測試使用。 */
  interactions?: boolean
  /** 開啟後，每天早上可能有新居民從外地搬來（小鎮畫面會開啟；測試預設關閉）。 */
  newcomers?: boolean
  /** 每位居民的性格 id（見 personalities.ts）；給了就會影響行為並記錄結局用的數據。 */
  personalities?: Record<string, string>
  /** 這場遊戲玩幾天（到最後一天晚上 22:00 結算結局）；不給就是不結束。 */
  gameDays?: number | null
  /** 開啟後有天氣變化（晴、雨、霧），天氣好時居民會去爬山、釣魚、逛市集（小鎮畫面會開啟；測試預設關閉）。 */
  weather?: boolean
  /** 這場遊戲的主題：開場鎮長會貼一張公告，AI 思考時也會想到它。 */
  theme?: TownTheme | null
  /** 每個人改的名字和職業。 */
  cast?: Cast
  /** 開啟後警察阿正、消防員阿勇一開始就住在局裡，小鎮偶爾發生失竊、火警、有人受傷等事件（小鎮畫面會開啟；測試預設關閉）。 */
  incidents?: boolean
  /** 開著小鎮事件時，要不要隨機出事（預設要；小說劇場預設不要，免得打亂劇情）。 */
  randomIncidents?: boolean
  /**
   * 小說劇場的劇本包：一天演一章。會取代 theme 與 gameDays；角色名字套到 cast 上；
   * 劇本用到的新居民開局就住在鎮上，也不再有隨機搬來的人。
   */
  story?: StoryPack
}

/** 每天幾點看有沒有人搬來（一天中的分鐘數）。 */
export const MOVE_IN_MINUTE = 600
/** 第一位新居民之後，每天有人搬來的機率。 */
export const MOVE_IN_CHANCE = 0.4

const STEP_MINUTES = 0.25
const RETRY_MINUTES = 5
const samePoint = (left: HalfGridPoint, right: HalfGridPoint) => left.x === right.x && left.y === right.y
const nightAt = (minutes: number) => minutes % 1440 < 420 || minutes % 1440 >= 1260
const canStand = (grid: WalkGrid, point: HalfGridPoint) => Number.isInteger(point.x)
  && Number.isInteger(point.y) && grid.walkable[point.y]?.[point.x] === true

// Editor commands replace scene objects. Reuse their grids until that immutable scene changes.
const grids = new WeakMap<MapScene, WalkGrid>()
function walkGrid(scene: MapScene): WalkGrid {
  let grid = grids.get(scene)
  if (!grid) {
    grid = buildWalkGrid(scene, assets)
    grids.set(scene, grid)
  }
  return grid
}

function nearbyPoints(grid: WalkGrid, origin: HalfGridPoint): HalfGridPoint[] {
  const points: HalfGridPoint[] = []
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (grid.walkable[y][x]) points.push({ x, y })
    }
  }
  return points.sort((left, right) =>
    Math.abs(left.x - origin.x) + Math.abs(left.y - origin.y)
    - Math.abs(right.x - origin.x) - Math.abs(right.y - origin.y)
    || left.y - right.y || left.x - right.x)
}

const DECISION_LOG_LIMIT = 120

const residentFrom = (base: ResidentDefinition, sceneId: string, position: HalfGridPoint, timeMinutes: number): ResidentState => residentOf(definitionOf(base.id) ?? base, sceneId, position, timeMinutes)
const residentOf = (definition: ResidentDefinition, sceneId: string, position: HalfGridPoint, timeMinutes: number): ResidentState => ({
  id: definition.id, name: definition.name, role: definition.role, spriteId: definition.spriteId,
  homeSceneId: definition.homeSceneId, sceneId, position: { ...position },
  activity: 'waiting', currentAction: '準備開始今天的生活', targetSceneId: null, facing: 'down',
  routineIndex: 0, phase: nightAt(timeMinutes) ? 'night' : 'day', path: [], destination: null,
  activityUntil: timeMinutes, retryAtMinutes: timeMinutes, movementCredit: 0,
  interaction: null, speech: null, impulse: null, socialCooldownUntil: timeMinutes,
  plan: null, seekingId: null, nextUp: null,
})

/** 今天有效的計畫。 */
export function activePlan(resident: Pick<ResidentState, 'plan'>, now: number): ResidentPlan | null {
  const plan = resident.plan
  return plan && plan.day === dayOf(now) && plan.stops.length ? plan : null
}

/** 這個人今晚的作息（看性格與今晚會不會失眠）。 */
const habitOf = (town: Pick<TownSimulationState, 'personalities'> | undefined, residentId: string, now: number) => nightHabitOf(residentId, town?.personalities?.[residentId], now)

/** 大家都睡了，這個人還醒著（或天沒亮就起床）：照他的習慣輪流做晚上的事。 */
function nightStopFor(resident: ResidentState, definition: ResidentDefinition, habit: NightHabit, now: number, outdoorId: string | undefined, town?: TownSimulationState): ImpulseStop {
  // 下雨天（或鎮上沒有街道）不出門：只挑室內的事做，不會在家裡「看星星」。
  const goOut = Boolean(outdoorId) && !(town && isRainy(town.weather))
  const stops = nightStopsAt(habit, now, goOut, clearSky(town?.weather))
  const stop = stops[resident.routineIndex % stops.length]
  const job = definition.routine.find(({ activity }) => activity === 'working')
  if (stop.where === 'work' && job) return { sceneId: job.sceneId, activity: 'working', action: stop.action, preferredActions: [...job.preferredActions], durationMinutes: stop.minutes, keepAction: true }
  const sceneId = stop.where === 'outdoor' && goOut ? outdoorId! : resident.homeSceneId
  return { sceneId, activity: sceneId === resident.homeSceneId ? 'resting' : stop.activity, action: stop.action, preferredActions: [...stop.preferredActions], durationMinutes: stop.minutes, keepAction: true }
}

/** 這一站是不是晚上醒著做的事（不是臨時有事、不是在睡覺）。 */
const upAtNight = (resident: ResidentState, now: number, habit: NightHabit | null): habit is NightHabit => Boolean(habit) && resident.phase === 'day' && !resident.impulse && quietHours(now)

/** 店員現在是不是在上班時間（小說劇場照劇本走，不管上下班）。 */
const working9to5 = (resident: ResidentState, definition: ResidentDefinition, now: number, town?: TownSimulationState) =>
  !town?.story && onShift(resident, definition, now)

/** 吃飯時間（午餐、晚餐）去吃東西的那一站。 */
const mealBreak = (stop: { action: string }, now: number) => {
  const clock = ((now % 1440) + 1440) % 1440
  return ATE.test(stop.action) && MEALTIMES.some(({ from, until }) => clock >= from && clock < until)
}

/**
 * 上班時間這件事能不能放下店裡去做。
 * 可以：自己的工作、吃飯、鎮長親自請託的事，還有不是自己想出去的事（出勤、修車、失火逃出來、剛搬來整理新家）。
 * 不行：自己排的、臨時想到的別的事（逛街、找朋友、為主題跑腿）。
 */
function allowedOnShift(stop: ImpulseStop & { planned?: boolean; byPlayer?: boolean }, definition: ResidentDefinition, now: number) {
  return !stop.planned || stop.byPlayer === true || isWorkStop(stop, definition) || mealBreak(stop, now)
}

/** 有客人上門的店。 */
export const CUSTOMER_SHOPS: ReadonlySet<string> = new Set(['cafe-interior', 'market-interior', 'library-interior', 'florist-interior', 'bakery-interior', 'post-office'])
/** 這個人是不是這間店的店員。 */
const keeperOf = (resident: { id: string }, sceneId: string) => {
  const definition = definitionOf(resident.id)
  return Boolean(definition && shopsOf(definition).includes(groundFloorOf(sceneId)))
}
/**
 * 店開著沒：店員在店裡（或正走過去）就開著；店員下班走了、或還沒搬來，就沒開。
 * 不是店的地方（廣場、住家、警察局）都算開著。
 */
export function shopOpen(residents: readonly ResidentState[], sceneId: string) {
  const shop = groundFloorOf(sceneId)
  if (!CUSTOMER_SHOPS.has(shop)) return true
  return residents.some((other) => keeperOf(other, shop) && (groundFloorOf(other.sceneId) === shop || groundFloorOf(other.targetSceneId ?? '') === shop))
}

/** 在一樓完成一站後，沿著同棟樓梯去做一件事。行程照常由尋路、抵達和停留流程處理。 */
function upstairsStop(town: TownSimulationState, resident: ResidentState, scene: MapScene, now: number): ImpulseStop | null {
  const choices = upstairsActivities[scene.id]
  if (!choices || town.story || resident.phase !== 'day' || resident.destination?.kind !== 'activity') return null
  const clock = now % 1440
  if (clock < 7 * 60 || clock >= LAST_OUTING) return null
  const kind = resident.homeSceneId === scene.id ? 'home' : keeperOf(resident, scene.id) ? 'staff' : 'guest'
  if (resident.upstairsDays?.[kind] === dayOf(now)) return null
  if (kind === 'staff' && (!resident.onShift || clock < 10 * 60 || clock >= 16 * 60 + 15)) return null
  if (kind === 'guest' && (resident.onShift || resident.activity !== 'visiting' || !shopOpen(town.residents, scene.id))) return null
  const task = choices.find(choice => choice.kind === kind)
  const sceneId = scene.portals.find(({ id }) => id.endsWith('-stairs-up'))?.targetSceneId
  if (!task || !sceneId) return null
  // 上樓途中就保留工作台或座位，同一張椅子不安排兩位客人。
  const reserved = town.residents.some(other => other.id !== resident.id && (
    (other.impulse?.sceneId === sceneId && other.impulse.action === task.action)
    || (other.sceneId === sceneId && other.destination?.kind === 'activity' && other.destination.objectId === `${sceneId}-${task.furniture}`)
  ))
  if (reserved) return null
  resident.upstairsDays = { ...resident.upstairsDays, [kind]: dayOf(now) }
  return {
    sceneId, activity: kind === 'staff' || (kind === 'home' && resident.activity === 'working') ? 'working' : kind === 'home' ? 'resting' : 'visiting',
    action: task.action, preferredActions: [task.action], durationMinutes: task.minutes, keepAction: true,
  }
}

/** 要去的店沒開：要去吃飯的回家煮；其他的到廣場走走（下雨、天黑了就回家）。 */
function closedShop(stop: ImpulseStop, resident: ResidentState, definition: ResidentDefinition, now: number, town: TownSimulationState | undefined, outdoorId: string | undefined): ImpulseStop {
  // 小說劇場照劇本走（劇本裡不一定有店員）。
  if (!town || town.story || stop.activity !== 'visiting' || stop.incidentId !== undefined || stop.repair || stop.sneak) return stop
  if (keeperOf(resident, stop.sceneId) || shopOpen(town.residents, stop.sceneId)) return stop
  const name = sceneNames[groundFloorOf(stop.sceneId)] ?? '店'
  if (ATE.test(stop.action)) return lateDinner(resident, now) ? quickDinner(definition.homeSceneId) : { sceneId: definition.homeSceneId, activity: 'resting', action: mealOf('回家煮晚餐', now), preferredActions: [COOKING], durationMinutes: COOK_MINUTES, keepAction: true }
  const clock = ((now % 1440) + 1440) % 1440
  const opened = town.residents.some((other) => keeperOf(other, stop.sceneId))
  const why = !opened ? '還沒開張' : clock >= 12 * 60 ? '打烊了' : '還沒開'
  if (!outdoorId || isRainy(town.weather) || lastOutingPassed(now)) return { sceneId: definition.homeSceneId, activity: 'resting', action: `回家休息（${name}${why}）`, preferredActions: ['休息'], durationMinutes: stop.durationMinutes, keepAction: true }
  return { sceneId: outdoorId, activity: 'visiting', action: `到廣場走走（${name}${why}）`, preferredActions: ['欣賞', '休息'], durationMinutes: Math.min(stop.durationMinutes, 30), keepAction: true }
}

/** 晚餐太晚才要開始煮：在家八點以後、在外面七點一刻以後（走回家就快八點了）。煮完再吃都要九點多了。 */
const lateDinner = (resident: ResidentState, now: number) => {
  const clock = ((now % 1440) + 1440) % 1440
  return clock >= 17 * 60 && clock >= (groundFloorOf(resident.sceneId) === resident.homeSceneId ? 20 * 60 : 19 * 60 + 15)
}
/** 太晚了不煮，隨便吃點東西當晚餐。 */
const quickDinner = (sceneId: string): ImpulseStop => ({ sceneId, activity: 'resting', action: '隨便吃點東西當晚餐', preferredActions: [EATING, '休息'], durationMinutes: 20, keepAction: true })

/**
 * 作息、行程裡在家煮飯：剛吃過就不再煮一頓（不會吃完晚餐又煮第二次）；
 * 晚餐太晚才要煮（見 lateDinner），就隨便吃點東西。
 */
function mealCheck(stop: ImpulseStop, resident: ResidentState, definition: ResidentDefinition, now: number): ImpulseStop {
  if (stop.sceneId !== definition.homeSceneId) return stop
  const cooking = stop.preferredActions.includes(COOKING) || /煮.*[餐飯]|做[早午晚]餐|準備[早午晚]餐/.test(stop.action)
  if (!cooking && !ATE.test(stop.action)) return stop
  if (resident.ateAt !== undefined && now - resident.ateAt < 150) {
    return { sceneId: stop.sceneId, activity: 'resting', action: '在家休息', preferredActions: ['休息'], durationMinutes: Math.min(stop.durationMinutes, 40), keepAction: true }
  }
  if (cooking && lateDinner(resident, now)) return quickDinner(stop.sceneId)
  return stop
}

/** 晚上這個時間以後不再出門去別的地方：走到一半就九點，又得折回家。 */
const LAST_OUTING = 20 * 60 + 15
const lastOutingPassed = (now: number) => { const clock = ((now % 1440) + 1440) % 1440; return clock >= LAST_OUTING && clock < 21 * 60 }

function routineFor(resident: ResidentState, definition: ResidentDefinition, now: number, town?: TownSimulationState, outdoorId?: string): ImpulseStop {
  if (resident.phase === 'night') return { sceneId: definition.homeSceneId, activity: 'resting', action: '回家睡覺', preferredActions: ['睡', '休息'], durationMinutes: 60 }
  const shift = working9to5(resident, definition, now, town)
  if (resident.impulse && (!shift || allowedOnShift(resident.impulse, definition, now))) return closedShop(rainCheck(resident.impulse, definition, now, town, outdoorId), resident, definition, now, town, outdoorId)
  const habit = habitOf(town, resident.id, now)
  if (upAtNight(resident, now, habit)) return nightStopFor(resident, definition, habit, now, outdoorId, town)
  const plan = activePlan(resident, now)
  const index = plan ? plan.index : resident.routineIndex
  const next: ImpulseStop = plan ? plan.stops[index % plan.stops.length] : definition.routine[index % definition.routine.length]
  // 上班時間：行程、作息排到別的事（去喝咖啡、逛花店）就先不去，留在店裡輪著做自己的工作。
  const stay = shift && !isWorkStop(next, definition) && !(plan && mealBreak(next, now)) ? shiftWorkStop(definition, index) : null
  // 晚上八點一刻以後，行程排到別的地方就不去了：在家的待在家，在外面的回家。
  if (!stay && lastOutingPassed(now) && next.sceneId !== resident.sceneId && next.sceneId !== definition.homeSceneId) {
    const home = resident.sceneId === definition.homeSceneId
    return { sceneId: definition.homeSceneId, activity: 'resting', action: home ? '在家休息' : '回家休息（時間不早了）', preferredActions: ['休息'], durationMinutes: Math.max(15, 21 * 60 - (((now % 1440) + 1440) % 1440)), keepAction: true }
  }
  return closedShop(rainCheck(stay ?? mealCheck(next, resident, definition, now), definition, now, town, outdoorId), resident, definition, now, town, outdoorId)
}

/** 下雨天不適合的戶外休閒（小雨也不做）。 */
const NOT_IN_RAIN = /野餐|划船|看星星|等流星|月亮|跳舞|許願|寫生|曬太陽|看風景|看湖景|觀景台/
const FOG_STROLL = '霧太濃看不到風景，在湖邊散散步'
const weatherExempt = (stop: ImpulseStop) => stop.incidentId !== undefined || Boolean(stop.repair || stop.sneak || stop.standAt)
const needsClearView = (stop: ImpulseStop) => stop.activity === 'visiting' && /划船|看風景|看湖景|觀景台|看湖/.test(stop.action)
/** 兩隻手都要用、撐著傘做不了的戶外工作：下小雨就改到室內。 */
const NO_UMBRELLA_WORK = /體能訓練|彈吉他|演奏|賣藝|唱歌/
/** 大雨時改到室內做的戶外工作：[符合的動作, 改到哪裡（home、cafe 或 fire-station）, 改做什麼]。 */
const STORM_WORK: ReadonlyArray<readonly [RegExp, 'home' | 'cafe-interior' | 'fire-station', string]> = [
  [/釣魚/, 'home', '下大雨，在家整理釣具'],
  [/彈吉他|演奏|賣藝|唱歌/, 'cafe-interior', '到咖啡館裡彈吉他'],
  [/體能訓練/, 'fire-station', '在消防局裡做體能訓練'],
  [/和居民打招呼/, 'cafe-interior', '到咖啡館和躲雨的居民打招呼'],
  [/顧.*攤/, 'home', '下大雨收攤，回家整理貨'],
]

/**
 * 看天氣調整這一站：大雨時在外面閒晃改去咖啡館躲雨（晚上咖啡館關了就回家），小雨也不野餐、划船、看星星；
 * 大雨時在外面釣魚、彈吉他、訓練的人改到室內。巡邏、送信、修車照常（撐傘或穿雨衣）。
 * 出勤、修車、溜進別人家、指定站位的行程不改。
 */
function rainCheck(stop: ImpulseStop, definition: ResidentDefinition, now: number, town: TownSimulationState | undefined, outdoorId: string | undefined): ImpulseStop {
  if (!town?.weather || !outdoorId || stop.sceneId !== outdoorId) return stop
  if (weatherExempt(stop)) return stop
  if (!isRainy(town.weather)) {
    // 起霧看不到風景、不划船；沒有太陽就不曬太陽。
    if (town.weather === 'fog' && needsClearView(stop)) {
      return { ...stop, action: FOG_STROLL, preferredActions: LAKE_STROLL_WORDS, keepAction: true }
    }
    if (/曬太陽/.test(stop.action) && town.weather !== 'sunny') return { ...stop, action: stop.action.replace('曬太陽', '休息'), keepAction: true }
    return stop
  }
  const storm = town.weather === 'storm'
  const shelter = (action: string): ImpulseStop => quietHours(now)
    ? { sceneId: definition.homeSceneId, activity: 'resting', action: '雨太大，回家待著', preferredActions: ['休息'], durationMinutes: stop.durationMinutes }
    : { sceneId: 'cafe-interior', activity: 'visiting', action, preferredActions: ['喝', '咖啡'], durationMinutes: stop.durationMinutes }
  if (stop.activity === 'visiting' && (storm || NOT_IN_RAIN.test(stop.action) || eastActivities.some(({ action }) => action === stop.action))) {
    return shelter(storm ? '到咖啡館躲雨' : '下雨了，改到咖啡館坐坐')
  }
  // 小雨也做不了的工作（撐著傘沒辦法做體能訓練、彈吉他）：跟大雨一樣改到室內。
  if (stop.activity === 'working' && (storm || NO_UMBRELLA_WORK.test(stop.action))) {
    const swap = STORM_WORK.find(([pattern]) => pattern.test(stop.action))
    if (!swap) return stop
    const [, where, action] = swap
    if (where === 'cafe-interior' && quietHours(now)) return shelter(action)
    const sceneId = where === 'home' ? definition.homeSceneId : where
    return { sceneId, activity: where === 'home' ? 'resting' : 'working', action, preferredActions: where === 'fire-station' ? ['裝備', '休息'] : where === 'home' ? ['休息'] : ['休息', '咖啡'], durationMinutes: stop.durationMinutes, keepAction: true }
  }
  return stop
}

export function createTownSimulation(project: MapProject, options: SimulationOptions = {}): TownSimulationState {
  const timeMinutes = Number.isFinite(options.startTimeMinutes) && options.startTimeMinutes! >= 0
    ? options.startTimeMinutes! : 480
  const minutesPerSecond = Number.isFinite(options.minutesPerSecond) && options.minutesPerSecond! > 0
    ? options.minutesPerSecond! : 2
  const pack = options.story
  const firstChapter = pack?.chapters[0]
  const theme = pack && firstChapter ? storyThemeFor(pack, firstChapter) : options.theme
  // 名字和職業：每場遊戲重新設定，之後的作息、搬來的新居民都照這個。
  const cast = cleanCast(pack ? storyCast(pack, options.cast) : options.cast)
  setCast(cast)
  // 劇本裡有戲的新居民：開局就已經住在鎮上，大家也都認識。
  const storyNewcomers = pack ? newcomerDefinitions.filter(({ id }) => storyResidentIds(pack).includes(id)).map(({ id }) => newcomerOf(id)!) : []
  const starting: ResidentDefinition[] = [...residentDefinitions, ...storyNewcomers]
  const outdoor = project.scenes.find((scene) => scene.kind === 'outdoor') ?? project.scenes[0]
  const candidates = outdoor ? nearbyPoints(walkGrid(outdoor), outdoor.spawnPoints[0]?.position ?? { x: 0, y: 0 }) : []
  const startingPositions: HalfGridPoint[] = []
  for (let index = 0; index < starting.length; index += 1) {
    const spaced = candidates.find((point) => startingPositions.every((other) => Math.abs(point.x - other.x) + Math.abs(point.y - other.y) >= 4))
    startingPositions.push(spaced ?? candidates[index] ?? candidates[0] ?? { x: 0, y: 0 })
  }
  const seed = Number.isFinite(options.seed) ? Math.floor(options.seed!) >>> 0 : DEFAULT_SEED
  const state: TownSimulationState = {
    timeMinutes, minutesPerSecond, remainderMinutes: 0,
    interactionsEnabled: options.interactions ?? true,
    rngState: seed, friendships: initialFriendships(starting), pairCooldowns: {}, journal: [], journalSeq: 0,
    residents: [
      ...starting.map((definition, index) => residentFrom(definition, outdoor?.id ?? '', startingPositions[index], timeMinutes)),
      ...(options.incidents ? serviceStaff(project, timeMinutes) : []),
    ],
    decisionLog: [], news: [], newsSeq: 0,
    newcomersEnabled: pack ? false : options.newcomers ?? false,
    moveInRngState: (seed ^ 0x9e3779b9) >>> 0,
    // 開始的那天如果還沒到 10:00，當天就會有第一位新居民。
    moveInDay: timeMinutes % 1440 < MOVE_IN_MINUTE ? dayOf(timeMinutes) - 1 : dayOf(timeMinutes),
    moveInMisses: 0,
    board: [], boardSeq: 0, pendingNotices: [],
    ...(options.personalities ? personalityState(options.personalities) : {}),
    gameDays: pack ? pack.chapters.length : options.gameDays ?? null,
    ...(options.incidents ? { incidentsEnabled: true, incidentRngState: (seed ^ 0x27d4eb2f) >>> 0, incidents: [], incidentSeq: 0, nextIncidentCheck: 0, incidentsHandled: {} } : {}),
    ...(options.incidents && (options.randomIncidents ?? !pack) === false ? { randomIncidents: false } : {}),
    ...(options.weather ? { weatherEnabled: true, weatherSeed: (seed ^ 0x5bd1e995) >>> 0, weather: themedWeather(theme ?? undefined, timeMinutes, weatherAt((seed ^ 0x5bd1e995) >>> 0, timeMinutes)) } : {}),
    ...(theme ? { theme } : {}),
    ...(Object.keys(cast).length ? { cast } : {}),
    ...(pack ? { story: createStory(pack, dayOf(timeMinutes)) } : {}),
  }
  // 有主題的話，一開場鎮長就拿著第一張公告往布告欄走（劇場的第 1 章公告也是這張）。
  return theme ? queueMayorNotice(state, project, { text: theme.notice }).state : state
}

/** 劇場每天早上幾點貼出當天這一章的公告（第 1 章開場就貼了）。 */
export const STORY_NOTICE_MINUTE = 420

/**
 * 小說劇場換章（會直接修改傳入的狀態，呼叫端負責先複製）：
 * 過了午夜就把主題換成當天這一章；早上 07:00 鎮長貼出這一章的公告。
 * 明天的行程在前一晚 21:00 就排了，那一次的請求由居民心智依「目標日」直接查章節，不靠這裡。
 */
function advanceStory(state: TownSimulationState, project: MapProject) {
  const story = state.story
  if (!story) return
  const chapter = chapterFor(story, dayOf(state.timeMinutes))
  if (!chapter) return
  const theme = storyThemeFor(story.pack, chapter)
  if (state.theme?.name !== theme.name) state.theme = theme
  if ((story.noticed ?? 1) < chapter.index && state.timeMinutes % 1440 >= STORY_NOTICE_MINUTE) {
    state.story = { ...state.story!, noticed: chapter.index }
    Object.assign(state, queueMayorNotice(state, project, { text: chapter.notice }).state)
  }
  for (const beat of dueBeats(state.story, state.timeMinutes)) {
    state.story = { ...state.story!, firedBeats: [...state.story!.firedBeats, beat.id] }
    playBeat(state, project, beat)
  }
}

/**
 * 劇本裡的一個事件（會直接修改傳入的狀態）：公告由鎮長貼出；悄悄話讓那個人知道這件事，之後聊天會傳出去。
 * 改主意只記下來，由畫面層請居民的 AI 想一想（見 storyCues）。
 */
function playBeat(state: TownSimulationState, project: MapProject, beat: StoryBeat) {
  if (beat.kind === 'notice') {
    // 舊的劇本包可能有和這一章公告差不多的公告事件：不再貼一張一樣的。
    const chapter = chapterFor(state.story, dayOf(state.timeMinutes))
    if (chapter && sameNotice(beat.text, chapter.notice)) return
    Object.assign(state, queueMayorNotice(state, project, { text: beat.text }).state)
    return
  }
  if (beat.kind !== 'whisper') return
  const resident = state.residents.find(({ id }) => id === beat.to)
  if (!resident) return
  // 劇本告訴某個角色的事是他的祕密：聊天時不會傳出去，要不要說由他自己（AI）決定。
  const news = createNews(state, { text: beat.text, origin: STORY_ORIGIN, tellIds: [resident.id], secret: true })
  if (news) logJournal(state, [resident.id], `${resident.name}得知一件事：「${news.text}」`, 'news')
}

/** 天氣換了就記一筆；下起雨來，在外面玩的人會收拾回室內。 */
function updateWeather(state: TownSimulationState, outdoorId: string) {
  if (!state.weatherEnabled || state.weatherSeed === undefined) return
  // 暴風雨主題：那一天一定颳暴風雨。
  const weather = themedWeather(state.theme, state.timeMinutes, weatherAt(state.weatherSeed, state.timeMinutes))
  const previousWeather = state.weather
  if (weather === previousWeather) return
  state.weather = weather
  const info = weatherInfo[weather]
  logJournal(state, [], `${info.emoji} ${info.start}`, 'weather')
  if (info.rainy) for (const resident of state.residents) {
    if (resident.sceneId !== outdoorId || resident.interaction || !resident.impulse || resident.impulse.sceneId !== outdoorId) continue
    if (weatherExempt(resident.impulse) || resident.impulse.activity !== 'visiting') continue
    resident.impulse = null
    if (awaitingRescue(state, resident.id)) continue
    resident.destination = null
    resident.path = []
    resident.activity = 'waiting'
    resident.currentAction = '下雨了，趕快收拾回室內'
    resident.retryAtMinutes = state.timeMinutes
  }
  // 天氣變了，正在外面做（或正要去外面做）的事不適合了：放下來，換成 routineFor 依天氣改排的行程
  // （大雨去咖啡館躲雨、起霧不看風景、陰天不看星星……）。
  for (const resident of state.residents) {
    if (resident.phase !== 'day' || resident.interaction || awaitingRescue(state, resident.id)) continue
    if (resident.activity === 'waiting' && !resident.destination) continue
    const definition = definitionOf(resident.id)
    if (!definition) continue
    const stop = routineFor(resident, definition, state.timeMinutes, state, outdoorId)
    const doingOutside = resident.sceneId === outdoorId && resident.activity !== 'walking'
    const headingOutside = resident.destination?.kind === 'activity' && resident.sceneId === outdoorId
    if (!doingOutside && !headingOutside) continue
    const moved = stop.sceneId !== outdoorId
    const renamed = stop.keepAction && !resident.currentAction.endsWith(stop.action) && resident.activity !== 'walking'
    // 起霧與霧散都可能改變同一張地圖上的目的地，包含正騎車前往的路線。
    const resume = previousWeather === 'fog' && needsClearView(stop) && !weatherExempt(stop)
    const reroute = headingOutside && resident.activity === 'walking' && (stop.action === FOG_STROLL || resume)
    if (!moved && !renamed && !reroute) continue
    resident.destination = null
    resident.path = []
    resident.activity = 'waiting'
    resident.currentAction = weather === 'storm' ? '下大雨了，找地方躲雨' : info.rainy ? '下雨了，換個地方' : weather === 'fog' ? '起霧了，看不清楚' : '雲遮住了天空'
    resident.retryAtMinutes = state.timeMinutes
  }
}

/** 警察、消防員與維修師：一開始就在自己住的地方（警消在局裡）。 */
/** 警察和消防員一開場在局裡值班；下班回自己家。 */
function serviceStaff(project: MapProject, timeMinutes: number): ResidentState[] {
  return serviceDefinitions.flatMap((definition) => {
    const stationId = definition.role === 'police' ? 'police-station' : definition.role === 'firefighter' ? 'fire-station' : definition.homeSceneId
    const station = project.scenes.find(({ id }) => id === stationId)
    const spawn = station?.spawnPoints[0]
    return station && spawn ? [residentFrom(definition, station.id, spawn.position, timeMinutes)] : []
  })
}

/** 性格相關的狀態：每位居民（含之後搬來的）的性格、特質與空白的數據。 */
function personalityState(chosen: Record<string, string>) {
  const ids = [...residentDefinitions, ...newcomerDefinitions, ...serviceDefinitions].map(({ id }) => id)
  const personalities = Object.fromEntries(ids.map((id) => [id, chosen[id] ?? 'original']))
  return {
    personalities,
    traits: traitsFrom(ids, personalities),
    stats: Object.fromEntries(ids.map((id) => [id, { chats: 0, quarrels: 0, told: 0, greetings: 0, impulses: 0 }])) as Record<string, ResidentStats>,
  }
}

/** 勤奮的人工作待得久、戀家的人在家待得久、出門拜訪比較短。 */
export function stayMinutes(town: Pick<TownSimulationState, 'traits'>, residentId: string, stop: Pick<RoutineStop, 'activity' | 'durationMinutes'>): number {
  if (!town.traits) return stop.durationMinutes
  const traits = traitsOf(town, residentId)
  const factor = stop.activity === 'working' ? 1 + 0.18 * traits.diligence
    : stop.activity === 'resting' ? 1 + 0.15 * traits.homebody
      : 1 - 0.12 * traits.homebody + 0.05 * traits.energy
  return Math.max(10, Math.round(stop.durationMinutes * factor))
}

const hashOf = (text: string) => { let hash = 2166136261; for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619); return hash >>> 0 }

/** 居民最近（兩小時內）親身經歷、還沒想過的事，新的在前。從日誌讀出來，不另外存一份。 */
function experiencesOf(town: TownSimulationState, resident: ResidentState, now: number): Experience[] {
  const names = new Map(town.residents.map(({ id, name }) => [id, name]))
  const since = resident.thoughtSeq ?? 0
  const list: Experience[] = []
  for (const entry of town.journal) {
    if (entry.seq <= since || now - entry.time > 120 || list.length >= 3) break
    if (!entry.residentIds.includes(resident.id)) continue
    const [firstId, secondId] = entry.residentIds
    const mine = firstId === resident.id
    const otherId = mine ? secondId : firstId
    const other = names.get(otherId) ?? ''
    const quote = entry.text.match(/：「(.*)」$/)?.[1] ?? ''
    const { seq } = entry
    if (entry.kind === 'chat' && other) {
      const opening = `${names.get(firstId)}和${names.get(secondId)}`
      const colon = entry.text.indexOf('：')
      const topic = entry.text.startsWith(opening) && colon > opening.length ? entry.text.slice(opening.length, colon) : '聊了一會兒'
      // 引號裡是先開口的人說的那句話。
      list.push({ seq, kind: 'chat', with: other, topic, closeness: friendshipOf(town, resident.id, otherId), ...(quote ? { said: quote, mine } : {}) })
    } else if (entry.kind === 'quarrel' && other) list.push({ seq, kind: 'quarrel', with: other })
    else if (entry.kind === 'greet' && other) list.push({ seq, kind: 'greet', with: other })
    else if (entry.kind === 'service' && other) list.push(mine ? { seq, kind: 'served', by: other } : { seq, kind: 'serving', customer: other })
    else if (entry.kind === 'news' && entry.text.includes('告訴') && quote) {
      if (mine && other) list.push({ seq, kind: 'told', to: other })
      else list.push({ seq, kind: 'heard', from: other || '有人', text: quote })
    } else if (entry.kind === 'board' && entry.text.includes('看到：') && quote) list.push({ seq, kind: 'notice', text: quote })
    else if (entry.kind === 'scheme' && mine && entry.text.includes('造謠自己')) list.push({ seq, kind: 'slandered' })
    else if (entry.kind === 'incident') {
      const title = entry.text.match(/^\S+ (.+?)！/)?.[1]
      if (!title) continue
      list.push(entry.residentIds[entry.residentIds.length - 1] === resident.id ? { seq, kind: 'responder', title } : { seq, kind: 'victim' })
    }
  }
  return list
}

/** 內心話裡怎麼稱呼一個地方：戶外就是「街上」，不會說自己要去「晨光小鎮」。 */
const placeNameOf = (project: MapProject, sceneId: string) => {
  const scene = project.scenes.find(({ id }) => id === sceneId)
  return scene?.kind === 'outdoor' ? '街上' : scene?.name
}

/** 接下來要去的地方（跟現在不同才算）。 */
function nextPlaceOf(resident: ResidentState, project: MapProject, now: number): string | undefined {
  if (now % 1440 >= 1140) return undefined
  const routine = definitionOf(resident.id)?.routine ?? []
  const plan = activePlan(resident, now)
  // 臨時起意的事做完，會回到原本那一站；不然就是下一站。
  const step = resident.impulse ? 0 : 1
  const stop = resident.nextUp ?? (plan ? plan.stops[(plan.index + step) % plan.stops.length] : routine.length ? routine[(resident.routineIndex + step) % routine.length] : undefined)
  if (!stop || stop.sceneId === resident.sceneId) return undefined
  return placeNameOf(project, stop.sceneId)
}

/**
 * 沒有 AI 時的內心獨白：到了新地方偶爾想點什麼（不用亂數，不影響小鎮其他事情）。
 * 想的內容從居民真的遇到的事來：剛剛跟誰聊了什麼、聽到什麼、身邊有誰、接下來要去哪，再依性格反應（見 thoughts.ts）。
 */
function personalThought(town: TownSimulationState, resident: ResidentState, project: MapProject, now: number) {
  if (!town.personalities) return
  const roll = hashOf(`${resident.id}:${now}`)
  if (roll % 3 !== 0) return
  const others = town.residents.filter(({ id }) => id !== resident.id)
    .map((other) => ({ other, name: other.name, friendship: friendshipOf(town, resident.id, other.id) }))
  const ranked = [...others].sort((left, right) => right.friendship - left.friendship)
  const experiences = experiencesOf(town, resident, now)
  const met = new Set(experiences.flatMap((event) => 'with' in event ? [event.with] : 'from' in event ? [event.from] : 'to' in event ? [event.to] : []))
  const distance = ({ position }: ResidentState) => Math.abs(position.x - resident.position.x) + Math.abs(position.y - resident.position.y)
  const nearby = others
    .filter(({ other, name }) => other.sceneId === resident.sceneId && other.phase === 'day' && !met.has(name) && distance(other) <= 14)
    .sort((left, right) => distance(left.other) - distance(right.other))
    .map(({ name, friendship }) => ({ name, friendship }))
  const known = newsKnownBy(town, resident.id, now).filter(({ aboutId }) => aboutId !== resident.id)
  const soon = known.find(({ at }) => at !== null && at > now && at - now <= 180)
  const news = known.find((item) => item !== soon)
  const personality = personalityFor(resident.id, town.personalities[resident.id])
  const recent = resident.recentThoughts ?? []
  const picked = pickThought({
    minuteOfDay: ((now % 1440) + 1440) % 1440,
    activity: resident.activity,
    action: resident.currentAction,
    place: placeNameOf(project, resident.sceneId) ?? '這裡',
    outdoors: project.scenes.find(({ id }) => id === resident.sceneId)?.kind === 'outdoor',
    home: groundFloorOf(resident.sceneId) === resident.homeSceneId,
    weather: town.weather,
    traits: traitsOf(town, resident.id),
    own: personality.thoughts,
    experiences,
    nearby,
    nextPlace: nextPlaceOf(resident, project, now),
    upcoming: soon ? { text: newsTextAt(soon, now), inMinutes: soon.at! - now } : undefined,
    friend: ranked[0] && ranked[0].friendship >= 40 ? ranked[0].name : undefined,
    rival: ranked.length > 1 && ranked[ranked.length - 1].friendship < 10 ? ranked[ranked.length - 1].name : undefined,
    news: news ? newsTextAt(news, now) : undefined,
    themeThoughts: themeThoughtsFor(town.theme),
  }, recent, roll >>> 3, resident.recentPatterns)
  if (!picked) return
  const thought = picked.text
  resident.recentThoughts = [...recent, thought].slice(-THOUGHT_MEMORY)
  resident.recentPatterns = [...(resident.recentPatterns ?? []), picked.key].slice(-PATTERN_MEMORY)
  // 想過的經歷就放下了，下次想別的。
  if (picked.seq !== undefined) resident.thoughtSeq = picked.seq
  if (town.aiThoughts) {
    resident.pendingThought = { at: now, text: thought, triggers: experiences.map(describeExperience), nearby: nearby.slice(0, 3).map(({ name }) => name) }
    return
  }
  const saved = town.timeMinutes
  town.timeMinutes = now
  logJournal(town, [resident.id], `${resident.name}心想：「${thought}」`, 'thought')
  town.timeMinutes = saved
}

const cleanMusing = (text: string) => [...text.replace(/[「」『』"]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 48).join('')

/**
 * 把醞釀中的念頭寫進日誌（純函式）。text 是 AI 寫的內心話；給 null 或空字串就用規則寫的那句。
 * 居民沒有醞釀中的念頭時原封不動回傳。
 */
export function applyResidentThought(state: TownSimulationState, residentId: string, text: string | null): { state: TownSimulationState; thought: string | null } {
  const index = state.residents.findIndex(({ id }) => id === residentId)
  const pending = index < 0 ? undefined : state.residents[index].pendingThought
  if (!pending) return { state, thought: null }
  const written = text ? cleanMusing(text) : ''
  const thought = written || pending.text
  const resident: ResidentState = { ...state.residents[index] }
  delete resident.pendingThought
  if (written) resident.recentThoughts = [...(resident.recentThoughts ?? []), written].slice(-THOUGHT_MEMORY)
  const next: TownSimulationState = { ...state, residents: state.residents.map((other, at) => at === index ? resident : other) }
  logJournal(next, [residentId], `${resident.name}心想：「${thought}」`, 'thought')
  return { state: next, thought }
}

/** 開關「內心話交給 AI 寫」（純函式）。 */
export function setAiThoughts(state: TownSimulationState, on: boolean): TownSimulationState {
  return Boolean(state.aiThoughts) === on ? state : { ...state, aiThoughts: on }
}

/**
 * 套用居民自己排的計畫（純函式）。計畫會先經過檢查；不合格就原封不動回傳。
 * 正在走路或等待的居民立刻改走新行程；正在做事的居民做完手上的事才開始。
 */
export function applyResidentPlan(state: TownSimulationState, project: MapProject, residentId: string, input: PlanInput): { state: TownSimulationState; plan: ResidentPlan | null } {
  const definition = definitionOf(residentId)
  const index = state.residents.findIndex(({ id }) => id === residentId)
  if (!definition || index < 0) return { state, plan: null }
  const plan = validatePlan(input, definition, new Set(project.scenes.map(({ id }) => id)), new Set(state.residents.map(({ id }) => id)))
  if (!plan) return { state, plan: null }
  const resident: ResidentState = { ...state.residents[index], position: { ...state.residents[index].position }, path: [...state.residents[index].path] }
  const today = plan.day === dayOf(state.timeMinutes)
  if (today && resident.phase === 'day') {
    const busy = (activity: ResidentActivity) => activity === 'working' || activity === 'resting' || activity === 'visiting'
    if (resident.interaction) {
      const resumeBusy = busy(resident.interaction.resume.activity)
      plan.started = !resumeBusy
      if (!resumeBusy) {
        resident.interaction = { ...resident.interaction, resume: { activity: 'waiting', currentAction: '想想接下來要做什麼' } }
        resident.destination = null
        resident.path = []
      }
    } else if (busy(resident.activity)) {
      plan.started = false
    } else {
      resident.destination = null
      resident.path = []
      resident.activity = 'waiting'
      resident.retryAtMinutes = state.timeMinutes
    }
    resident.impulse = null
  }
  resident.plan = plan
  const next: TownSimulationState = {
    ...state,
    residents: state.residents.map((current, position) => position === index ? resident : current),
    decisionLog: [...state.decisionLog, { kind: 'plan' as const, time: state.timeMinutes, residentId, input }].slice(-DECISION_LOG_LIMIT),
  }
  if (plan.thought) logJournal(next, [residentId], `${resident.name}${today ? '想了想今天要做的事' : '想好了明天的計畫'}：${plan.thought}`, 'thought')
  return { state: next, plan }
}

const busyWith = (activity: ResidentActivity) => activity === 'working' || activity === 'resting' || activity === 'visiting'

/**
 * 當下的決定（純函式）：正在做事的居民做完手上的事再去；正在走路或等待的居民立刻改去。
 * 那一站做完會回到原本的計畫。晚上不接受新的決定。
 */
export function applyResidentDecision(state: TownSimulationState, project: MapProject, residentId: string, input: DecisionInput): { state: TownSimulationState; stop: PlannedStop | null } {
  const definition = definitionOf(residentId)
  const index = state.residents.findIndex(({ id }) => id === residentId)
  if (!definition || index < 0 || state.residents[index].phase === 'night') return { state, stop: null }
  const valid = validateStop(input.stop, definition, new Set(project.scenes.map(({ id }) => id)), new Set(state.residents.map(({ id }) => id)))
  if (!valid) return { state, stop: null }
  const stop: PlannedStop = input.requestedBy === 'player' ? { ...valid, byPlayer: true } : valid
  // 上班時間臨時想去做別的事：不去（鎮長親自請託的、吃飯、自己的工作可以）。
  if (working9to5(state.residents[index], definition, state.timeMinutes, state) && !allowedOnShift(stop, definition, state.timeMinutes)) return { state, stop: null }
  const resident: ResidentState = { ...state.residents[index], position: { ...state.residents[index].position }, path: [...state.residents[index].path] }
  if (resident.interaction && busyWith(resident.interaction.resume.activity)) resident.nextUp = stop
  else if (resident.interaction) {
    resident.impulse = stop
    resident.nextUp = null
    resident.interaction = { ...resident.interaction, resume: { activity: 'waiting', currentAction: '想想接下來要做什麼' } }
    resident.destination = null
    resident.path = []
  } else if (busyWith(resident.activity)) resident.nextUp = stop
  else {
    resident.impulse = stop
    resident.nextUp = null
    resident.destination = null
    resident.path = []
    resident.activity = 'waiting'
    resident.retryAtMinutes = state.timeMinutes
  }
  const next: TownSimulationState = {
    ...state,
    residents: state.residents.map((current, position) => position === index ? resident : current),
    decisionLog: [...state.decisionLog, { kind: 'decision' as const, time: state.timeMinutes, residentId, input }].slice(-DECISION_LOG_LIMIT),
  }
  const thought = cleanThought(input.thought)
  const later = resident.nextUp === stop ? '（做完手上的事就去）' : ''
  if (input.requestedBy === 'player') logJournal(next, [residentId], residentId === MAYOR_ID ? `${resident.name}決定${stop.action}${later}` : `${resident.name}答應了鎮長的請託：${stop.action}${later}`, 'decision')
  else logJournal(next, [residentId], `${resident.name}改變主意，想${stop.action}${thought ? `：${thought}` : ''}`, 'decision')
  return { state: next, stop }
}

/**
 * 讓某位居民知道一件事（純函式）。kind 為 whisper 時是玩家的悄悄話；
 * share 時是居民自己想讓大家知道的事。之後聊天時，消息會一個傳一個。
 */
export function tellResident(state: TownSimulationState, project: MapProject, residentId: string, input: WhisperInput, kind: 'whisper' | 'share' = 'whisper'): { state: TownSimulationState; news: NewsItem | null } {
  const resident = state.residents.find(({ id }) => id === residentId)
  if (!resident) return { state, news: null }
  const sceneId = input.sceneId && project.scenes.some(({ id }) => id === input.sceneId) ? input.sceneId : null
  const at = typeof input.at === 'number' && Number.isFinite(input.at) && input.at >= 0 ? Math.round(input.at) : null
  const next: TownSimulationState = {
    ...state,
    decisionLog: [...state.decisionLog, { kind, time: state.timeMinutes, residentId, input }].slice(-DECISION_LOG_LIMIT),
  }
  const news = createNews(next, { text: input.text, sceneId, at, origin: kind === 'whisper' ? 'player' : residentId, tellIds: [residentId] })
  if (!news) return { state, news: null }
  logJournal(next, [residentId], kind === 'whisper' ? `你悄悄告訴${resident.name}：「${news.text}」` : `${resident.name}想讓大家知道：「${news.text}」`, 'news')
  return { state: next, news }
}

/** 布告欄在哪裡：居民站著看公告的位置。這個小鎮沒有布告欄就回傳 null。 */
export function noticeBoardOf(project: MapProject) {
  const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')
  const board = outdoor?.objects.find(({ id, visible }) => id === NOTICE_BOARD_ID && visible)
  if (!outdoor || !board) return null
  return { sceneId: outdoor.id, object: board, standAt: board.interaction?.standAt ?? { x: board.position.x + 2, y: board.position.y + 6 } }
}

/** 還貼在布告欄上的公告（一天內、最多 BOARD_LIMIT 張）。 */
export function boardPosts(state: Pick<TownSimulationState, 'board' | 'timeMinutes'>) {
  return state.board.filter(({ postedAt }) => state.timeMinutes - postedAt < BOARD_POST_MINUTES).slice(-BOARD_LIMIT)
}

/**
 * 在布告欄貼一張公告（純函式）。by 是貼的人（鎮長），他自己當然知道內容；其他人一開始都不知道，
 * 在附近、手上沒事的居民會走過來看，之後路過布告欄的人也會看到，再在聊天時一個傳一個。
 */
export function postNotice(state: TownSimulationState, project: MapProject, input: WhisperInput, by?: string): { state: TownSimulationState; post: BoardPost | null; news: NewsItem | null } {
  const board = noticeBoardOf(project)
  if (!board) return { state, post: null, news: null }
  const poster = by ? state.residents.find(({ id }) => id === by) : undefined
  const sceneId = input.sceneId && project.scenes.some(({ id }) => id === input.sceneId) ? input.sceneId : null
  const at = typeof input.at === 'number' && Number.isFinite(input.at) && input.at >= 0 ? Math.round(input.at) : null
  const next: TownSimulationState = {
    ...state,
    residents: state.residents.map((resident) => ({ ...resident })),
    decisionLog: [...state.decisionLog, { kind: 'notice' as const, time: state.timeMinutes, residentId: poster?.id ?? BOARD_ORIGIN, input }].slice(-DECISION_LOG_LIMIT),
  }
  const news = createNews(next, { text: input.text, sceneId, at, origin: BOARD_ORIGIN, tellIds: poster ? [poster.id] : [] })
  if (!news) return { state, post: null, news: null }
  next.boardSeq += 1
  const post: BoardPost = { id: next.boardSeq, text: news.text, postedAt: next.timeMinutes, newsId: news.id, ...(poster ? { by: poster.id } : {}) }
  next.board = [...boardPosts(next), post].slice(-BOARD_LIMIT)
  logJournal(next, poster ? [poster.id] : [], `${poster ? `${poster.name}在布告欄貼上` : '布告欄貼出'}新公告：「${news.text}」`, 'board')
  // 附近閒著的人（最多兩位）注意到有新紙條，走過去看看。
  const curious = next.residents
    .filter((resident) => resident.id !== poster?.id && resident.sceneId === board.sceneId && resident.phase === 'day' && !resident.interaction && !resident.impulse
      && (resident.activity === 'walking' || resident.activity === 'waiting'))
    .map((resident) => ({ resident, distance: Math.abs(resident.position.x - board.standAt.x) + Math.abs(resident.position.y - board.standAt.y) }))
    .filter(({ distance }) => distance <= 40)
    .sort((left, right) => left.distance - right.distance || left.resident.id.localeCompare(right.resident.id))
    .slice(0, 2)
  for (const { resident } of curious) {
    resident.impulse = { sceneId: board.sceneId, activity: 'visiting', action: '看布告欄的新公告', preferredActions: ['布告欄'], durationMinutes: 15, keepAction: true }
    resident.nextUp = null
    resident.destination = null
    resident.path = []
    resident.activity = 'waiting'
    resident.retryAtMinutes = next.timeMinutes
    logJournal(next, [resident.id], `${resident.name}注意到布告欄貼了新公告，走過去看看`, 'board')
  }
  return { state: next, post, news }
}

/** 鎮長走到布告欄前多近才貼（半格）；交代後多久還沒走到，就請路過的人幫忙貼上。 */
export const MAYOR_POST_RANGE = 5
export const MAYOR_POST_PATIENCE = 90

/**
 * 交給鎮長一張公告（純函式）：白天他會走到布告欄親手貼上；晚上或小鎮沒有鎮長時直接貼出。
 * 回傳 posted 表示已經貼上，否則鎮長正在走過去。
 */
export function queueMayorNotice(state: TownSimulationState, project: MapProject, input: WhisperInput): { state: TownSimulationState; ok: boolean; posted: boolean } {
  const board = noticeBoardOf(project)
  const mayor = state.residents.find(({ id }) => id === MAYOR_ID)
  if (!board || !cleanNewsText(String(input.text ?? ''))) return { state, ok: false, posted: false }
  if (!mayor || mayor.phase === 'night') {
    const result = postNotice(state, project, input, mayor?.id)
    return { state: result.state, ok: Boolean(result.news), posted: true }
  }
  let next: TownSimulationState = { ...state, pendingNotices: [...state.pendingNotices, { input, queuedAt: state.timeMinutes }] }
  if (!nearBoard(mayor, board)) {
    next = applyResidentDecision(next, project, MAYOR_ID, {
      thought: '要去布告欄貼公告', requestedBy: 'player',
      stop: { sceneId: board.sceneId, activity: 'visiting', action: '去布告欄貼公告', minutes: 20, spot: '布告欄' },
    }).state
  }
  return { state: next, ok: true, posted: false }
}

const nearBoard = (resident: Pick<ResidentState, 'sceneId' | 'position'>, board: NonNullable<ReturnType<typeof noticeBoardOf>>) =>
  resident.sceneId === board.sceneId && Math.abs(resident.position.x - board.standAt.x) <= MAYOR_POST_RANGE && Math.abs(resident.position.y - board.standAt.y) <= MAYOR_POST_RANGE

/**
 * 鎮長請一位居民聽一句話（純函式）：鎮長先記在心裡、去找那個人，見面聊天時就會轉告。
 */
export function mayorTell(state: TownSimulationState, project: MapProject, residentId: string, text: string): { state: TownSimulationState; ok: boolean } {
  const mayor = state.residents.find(({ id }) => id === MAYOR_ID)
  const target = state.residents.find(({ id }) => id === residentId)
  if (!mayor || !target || target.id === mayor.id || mayor.phase === 'night' || target.phase === 'night') return { state, ok: false }
  const next: TownSimulationState = { ...state }
  const news = createNews(next, { text, origin: MAYOR_ID, tellIds: [MAYOR_ID] })
  if (!news) return { state, ok: false }
  const sought = applyResidentDecision(next, project, MAYOR_ID, {
    thought: `想親口告訴${target.name}`, requestedBy: 'player',
    stop: { sceneId: target.sceneId, activity: 'visiting', action: `去找${target.name}`, minutes: 30, meetId: target.id },
  })
  return { state: sought.stop ? sought.state : next, ok: true }
}

/** 每一步：鎮長走到布告欄就貼上手上的公告；白天在布告欄附近的居民會看到還沒看過的公告（會直接修改傳入的狀態）。 */
function serviceBoard(state: TownSimulationState, project: MapProject) {
  const board = noticeBoardOf(project)
  if (!board) return
  if (state.pendingNotices.length) {
    const mayor = state.residents.find(({ id }) => id === MAYOR_ID)
    const due = state.pendingNotices.filter(({ queuedAt }) => mayor && nearBoard(mayor, board) || state.timeMinutes - queuedAt >= MAYOR_POST_PATIENCE)
    if (due.length) {
      state.pendingNotices = state.pendingNotices.filter((item) => !due.includes(item))
      for (const { input } of due) Object.assign(state, postNotice(state, project, input, mayor?.id).state)
    }
  }
  const notices = state.news.filter((item) => item.origin === BOARD_ORIGIN && isFresh(item, state.timeMinutes))
  if (!notices.length) return
  for (const resident of state.residents) {
    if (resident.sceneId !== board.sceneId || resident.phase !== 'day') continue
    if (Math.abs(resident.position.x - board.standAt.x) > BOARD_READ_RANGE.x || Math.abs(resident.position.y - board.standAt.y) > BOARD_READ_RANGE.y) continue
    for (const notice of notices) {
      const current = state.news.find(({ id }) => id === notice.id)!
      if (current.heard[resident.id]) continue
      const updated: NewsItem = { ...current, heard: { ...current.heard, [resident.id]: { from: BOARD_ORIGIN, at: state.timeMinutes } } }
      state.news = state.news.map((item) => item.id === updated.id ? updated : item)
      logJournal(state, [resident.id], `${resident.name}在布告欄看到：「${updated.text}」`, 'board')
    }
  }
}

/** 還有空房、也還沒搬來的新居民。 */
export function waitingNewcomers(state: Pick<TownSimulationState, 'residents'>, project: MapProject) {
  const living = new Set(state.residents.map(({ id }) => id))
  return newcomerDefinitions.filter((definition) => {
    if (living.has(definition.id) || !project.scenes.some(({ id }) => id === definition.homeSceneId)) return false
    const housemates = state.residents.filter(({ homeSceneId }) => homeSceneId === definition.homeSceneId).length
    return housemates < (homeCapacity[definition.homeSceneId] ?? 3)
  })
}

/**
 * 一位新居民從外地搬來（會直接修改傳入的狀態，呼叫端負責先複製）。
 * 從小鎮入口走進來、先回新家整理行李；和每個人都還不認識；
 * 看到他搬來的鄰居會把消息傳開。
 */
function moveInto(state: TownSimulationState, project: MapProject, residentId: string): ResidentState | null {
  const definition = newcomerOf(residentId)
  const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')
  const home = project.scenes.find(({ id }) => id === definition?.homeSceneId)
  if (!definition || !outdoor || !home || state.residents.some(({ id }) => id === residentId)) return null
  const grid = walkGrid(outdoor)
  const gate = outdoor.spawnPoints.find(({ id }) => id === TOWN_GATE_SPAWN)?.position ?? outdoor.spawnPoints[0]?.position ?? { x: 0, y: 0 }
  const position = canStand(grid, gate) ? gate : nearbyPoints(grid, gate)[0]
  if (!position) return null
  const resident = residentFrom(definition, outdoor.id, position, state.timeMinutes)
  resident.facing = 'left'
  resident.currentAction = `剛從${definition.origin}搬來`
  resident.arrivedAt = state.timeMinutes
  resident.impulse = {
    sceneId: home.id, activity: 'resting', action: '搬進新家、整理行李', durationMinutes: 45,
    preferredActions: ['休息', '用餐'], keepAction: true,
  }
  const homeName = home.name
  // 誰也還不認識。
  const friendships = { ...state.friendships }
  for (const other of state.residents) friendships[pairKey(resident.id, other.id)] = 0
  state.friendships = friendships
  // 離入口最近、在外面的鄰居看到了，會把消息傳開。
  const witnesses = state.residents
    .filter((other) => other.sceneId === outdoor.id && other.phase === 'day')
    .sort((left, right) => Math.abs(left.position.x - position.x) + Math.abs(left.position.y - position.y)
      - Math.abs(right.position.x - position.x) - Math.abs(right.position.y - position.y))
  const witness = witnesses[0] ?? state.residents.find(({ homeSceneId }) => homeSceneId === home.id) ?? state.residents[0]
  state.residents = [...state.residents, resident]
  logJournal(state, [resident.id], `${resident.name}從${definition.origin}搬來了，住進${homeName}`, 'move')
  createNews(state, {
    text: `${resident.name}從${definition.origin}搬來，住進了${homeName}`, sceneId: home.id, origin: resident.id,
    tellIds: witness ? [resident.id, witness.id] : [resident.id], aboutId: resident.id,
  })
  if (witness) logJournal(state, [witness.id, resident.id], `${witness.name}看到${resident.name}提著行李走進小鎮`, 'move')
  return resident
}

/** 讓某位新居民現在搬來（純函式）；已經住在這裡、沒有空房或房子不存在就原封不動回傳。 */
export function moveInResident(state: TownSimulationState, project: MapProject, residentId: string): { state: TownSimulationState; resident: ResidentState | null } {
  if (!waitingNewcomers(state, project).some(({ id }) => id === residentId)) return { state, resident: null }
  const next: TownSimulationState = { ...state, residents: [...state.residents] }
  const resident = moveInto(next, project, residentId)
  return resident ? { state: next, resident } : { state, resident: null }
}

/** 每天 10:00 看一次有沒有人搬來。第一位一定會來，之後每天 40%，連續兩天沒人來第三天一定有。 */
function checkMoveIn(state: TownSimulationState, project: MapProject) {
  const day = dayOf(state.timeMinutes)
  const minute = state.timeMinutes % 1440
  if (!state.newcomersEnabled || day <= state.moveInDay || minute < MOVE_IN_MINUTE || minute >= 1080) return
  state.moveInDay = day
  const candidates = waitingNewcomers(state, project)
  if (!candidates.length) return
  const rng = { rngState: state.moveInRngState } as Parameters<typeof random>[0]
  const first = !state.residents.some(({ arrivedAt }) => arrivedAt !== undefined)
  const roll = random(rng)
  if (first || state.moveInMisses >= 2 || roll < MOVE_IN_CHANCE) {
    // 這場主題少不了的人（猴子下山的巡山員、攝影展的薇薇）先搬來，主題裡提到他時鎮上才真的有這個人。
    const needed = themeRules(state.theme)?.needs
    const wanted = needed ? candidates.filter(({ id }) => needed.includes(definitionOf(id)?.role ?? 'resident')) : []
    const pool = wanted.length ? wanted : candidates
    const choice = pool[Math.floor(random(rng) * candidates.length) % pool.length]
    state.moveInRngState = rng.rngState
    state.moveInMisses = 0
    moveInto(state, project, choice.id)
  } else {
    state.moveInRngState = rng.rngState
    state.moveInMisses += 1
  }
}

/** 照決策紀錄重放一筆外部輸入。 */
export function replayDecision(state: TownSimulationState, project: MapProject, entry: DecisionEntry): TownSimulationState {
  if (entry.kind === 'plan') return applyResidentPlan(state, project, entry.residentId, entry.input).state
  if (entry.kind === 'decision') return applyResidentDecision(state, project, entry.residentId, entry.input).state
  if (entry.kind === 'notice') return postNotice(state, project, entry.input, entry.residentId === BOARD_ORIGIN ? undefined : entry.residentId).state
  return tellResident(state, project, entry.residentId, entry.input, entry.kind).state
}

function waitSafely(resident: ResidentState, now: number, reason: string) {
  resident.activity = 'waiting'
  resident.currentAction = reason
  resident.destination = null
  resident.path = []
  resident.movementCredit = 0
  resident.retryAtMinutes = now + RETRY_MINUTES
}

function validPortal(project: MapProject, scene: MapScene, portal: MapScene['portals'][number]) {
  const target = project.scenes.find(({ id }) => id === portal.targetSceneId)
  const spawn = target?.spawnPoints.find(({ id }) => id === portal.targetSpawnId)
  return target && spawn && canStand(walkGrid(scene), portal.position) && canStand(walkGrid(target), spawn.position)
    ? { target, spawn } : null
}

/** Find a connected sequence of real portals, checking each entry-to-exit walk. */
function nextPortal(project: MapProject, resident: ResidentState, targetSceneId: string): { destination: Destination; path: HalfGridPoint[] } | null {
  type Hop = { scene: MapScene; position: HalfGridPoint; first: MapScene['portals'][number] | null }
  const start = project.scenes.find(({ id }) => id === resident.sceneId)
  if (!start) return null
  const queue: Hop[] = [{ scene: start, position: resident.position, first: null }]
  const seen = new Set<string>([`${start.id}:${resident.position.x},${resident.position.y}`])
  for (let index = 0; index < queue.length; index += 1) {
    const hop = queue[index]
    if (hop.scene.id === targetSceneId) {
      const portal = hop.first
      const path = portal && findPath(walkGrid(start), resident.position, portal.position).path
      return portal && path ? {
        destination: { kind: 'portal', position: { ...portal.position }, portalId: portal.id, targetSceneId: portal.targetSceneId, targetSpawnId: portal.targetSpawnId },
        path: path.slice(1),
      } : null
    }
    for (const portal of hop.scene.portals) {
      const connection = validPortal(project, hop.scene, portal)
      if (!connection) continue
      const key = `${connection.target.id}:${connection.spawn.position.x},${connection.spawn.position.y}`
      if (seen.has(key)) continue
      // 這裡只需要知道「走不走得到」；真正的路線等選定第一個入口後才找一次。
      if (!isReachable(walkGrid(hop.scene), hop.position, portal.position)) continue
      seen.add(key)
      queue.push({ scene: connection.target, position: connection.spawn.position, first: hop.first ?? portal })
    }
  }
  return null
}

/** 一次只能一個人用的家具（床躺一個人、沙發坐一個人）；別人已經在用或正走過去，就換別的地方。 */
const SINGLE_USE = new Set(['town-bed', 'town-couch', 'town-home-armchair', 'town-home-chair-back'])

/** 直接走到指定的點做事（維修師修車站的車、保養警車）。 */
function pointRoute(scene: MapScene, resident: ResidentState, standAt: HalfGridPoint, action: string, facing: Facing): { destination: Destination; path: HalfGridPoint[] } | null {
  const path = findPath(walkGrid(scene), resident.position, standAt).path
  return path ? { destination: { kind: 'activity', position: { ...standAt }, objectId: null, action, facing }, path: path.slice(1) } : null
}

/**
 * 櫃台後面、工作檯前這些店員做事的位置：客人不會走進去。
 * 店裡客人那一側的（點咖啡的收銀台、郵局櫃台前）不算。
 */
export const STAFF_POSTS: ReadonlySet<string> = new Set([
  ...Object.entries(upstairsActivities).flatMap(([id, tasks]) => tasks.filter(task => task.kind === 'staff').map(task => `${id}-2f-${task.furniture}`)),
  'cafe-interior-counter', 'cafe-interior-beans',
  'bakery-interior-oven', 'bakery-interior-dough', 'bakery-interior-counter',
  'market-interior-register',
  'library-interior-desk',
  'florist-interior-workbench', 'florist-interior-pack-table',
  'post-office-sorting', 'post-office-parcels',
  'police-station-lockers', 'police-station-desk', 'police-station-work-seat', 'police-station-lost-found',
  'fire-station-gear-a', 'fire-station-hoses', 'fire-station-kitchen',
])
const isStaffPost = (objectId: string) => STAFF_POSTS.has(objectId) || objectId.endsWith('lobby-counter')

/**
 * 這一站能不能用店員的位置：要是上班，而且是在自己工作的地方上班（事件裡被叫去幫忙、調查的也算）。
 * AI 排的「去咖啡館烤可頌」不算：麵包師傅不會跑到咖啡館的吧台後面烤麵包。
 */
function staffAt(definition: ResidentDefinition, sceneId: string, stop: RoutineStop & { planned?: boolean }) {
  if (stop.activity !== 'working') return false
  return !stop.planned || definition.routine.some((own) => own.activity === 'working' && own.sceneId === sceneId)
}

function activityRoute(scene: MapScene, resident: ResidentState, stop: RoutineStop, others: readonly ResidentState[] = [], staff = stop.activity === 'working'): { destination: Destination; path: HalfGridPoint[] } | 'occupied' | null {
  const grid = walkGrid(scene)
  let interactions = scene.objects.filter((object) => object.visible && object.interaction && (staff || !isStaffPost(object.id)))
  const booked = others.filter(other => other.id !== resident.id && other.impulse?.outing && other.impulse.sceneId === scene.id)
  if (booked.length) {
    const free = interactions.filter(object => !booked.some(other => other.impulse?.outing?.venue === object.id
      || (other.impulse?.standAt && tooClose(other.impulse.standAt, object.interaction!.standAt))))
    if (interactions.some(o => o.interaction!.action === stop.action) && !free.some(o => o.interaction!.action === stop.action)) return 'occupied'
    interactions = free
  }
  // AI 有時把整句（「在小屋裡慢慢作畫」）當成想做的事：互動名稱出現在那句話裡也算對上。
  const fits = (word: string, action: string) => action.includes(word) || word.includes(action)
  const rank = (object: MapObject) => {
    const action = object.interaction!.action
    // 鏡湖釣魚與溪邊工作都會命中「釣魚」，先選行程指定的水域。
    if (stop.action.includes('釣魚') && action.includes('釣魚')) {
      if (stop.action.includes('鏡湖') && /鏡湖|湖邊/.test(action)) return -1
      if (stop.action.includes('溪邊') && action.includes('溪邊')) return -1
    }
    const match = stop.preferredActions.findIndex((word) => fits(word, action))
    if (match >= 0) return match
    return stop.action.includes(action) ? stop.preferredActions.length : stop.preferredActions.length + 1
  }
  const taken = (object: MapObject) => SINGLE_USE.has(object.assetId) && others.some((other) => other.id !== resident.id && other.sceneId === scene.id
    && ((other.destination?.kind === 'activity' && other.destination.objectId === object.id) || samePoint(other.position, object.interaction!.standAt)))
  // 同樣適合的地方（例如咖啡館的兩張桌子），挑人比較少的那一個，不要全擠在同一處。
  const crowd = (object: MapObject) => others.filter((other) => other.id !== resident.id && other.sceneId === scene.id
    && ((other.destination?.kind === 'activity' && other.destination.objectId === object.id) || samePoint(other.position, object.interaction!.standAt))).length
  // 固定釣位和東區場地的動畫以站點為中心，不能像廣場散步那樣錯開人物。
  // 僅保留已選定的目的地，路過或正在等候的人不佔位。
  const fishing = stop.action.includes('釣魚')
  if (scene.kind === 'outdoor' && (fishing || eastActivities.some(({ action }) => action === stop.action))) {
    const spots = interactions.filter(({ interaction }) => fishing
      ? interaction!.action.includes('釣魚') : interaction!.action === stop.action)
    if (spots.length) {
      const best = Math.min(...spots.map(rank))
      const reserved = new Set(others.flatMap(other => other.id !== resident.id && other.sceneId === scene.id
        && other.destination?.kind === 'activity' ? [other.destination.objectId] : []))
      if (!spots.some(spot => rank(spot) === best && !reserved.has(spot.id))) return 'occupied'
      interactions = interactions.filter(spot => !reserved.has(spot.id))
    }
  }
  interactions.sort((left, right) => Number(taken(left)) - Number(taken(right)) || rank(left) - rank(right) || crowd(left) - crowd(right) || left.id.localeCompare(right.id))
  // 兩張長椅各有一個坐姿錨點。先找同廣場的空椅，不把候位者送往別的景點。
  const plazaBench = (object: MapObject) => object.id === 'plaza-bench-west' || object.id === 'plaza-bench-east'
  if (interactions[0] && plazaBench(interactions[0])) {
    interactions = interactions.filter(object => plazaBench(object) && !others.some(other =>
      other.id !== resident.id && other.sceneId === scene.id && other.destination?.kind === 'activity' && other.destination.objectId === object.id))
    if (!interactions.length) return 'occupied'
  }
  for (const object of interactions) {
    const interaction = object.interaction!
    // 兩艘船共用一個櫃台。預訂隨目的地解除，離場或天氣改道就能補位。
    let boatSlot: 0 | 1 | undefined
    if (object.id === 'lake-boat-rental') {
      const booked = others.flatMap(other => other.id !== resident.id && other.sceneId === scene.id &&
        other.destination?.kind === 'activity' && other.destination.objectId === object.id ? [other.destination.boatSlot ?? 0] : [])
      if (booked.length >= 2) return 'occupied'
      boatSlot = booked.includes(0) ? 1 : 0
    }
    const path = findPath(grid, resident.position, interaction.standAt).path
    if (path) return {
      destination: { kind: 'activity', position: { ...interaction.standAt }, objectId: object.id, action: interaction.action, facing: interaction.facing,
        ...(boatSlot !== undefined && { boatSlot }) },
      path: path.slice(1),
    }
  }
  // An unreachable valid goal returns the whole reachable component. Use it to
  // avoid repeatedly searching every tile when the center is behind a wall.
  const center = { x: scene.width, y: scene.height }
  const closest = nearbyPoints(grid, center)[0]
  if (!closest) return null
  const result = findPath(grid, resident.position, closest)
  const position = result.path ? closest : result.visited.reduce<HalfGridPoint | null>((best, point) =>
    !best || Math.abs(point.x - center.x) + Math.abs(point.y - center.y)
      < Math.abs(best.x - center.x) + Math.abs(best.y - center.y) ? point : best, null)
  if (!position) return null
  const path = result.path ?? findPath(grid, resident.position, position).path
  return path ? {
    destination: { kind: 'activity', position, objectId: null, action: stop.action, facing: 'down' },
    path: path.slice(1),
  } : null
}

function destinationValid(project: MapProject, scene: MapScene, destination: Destination): boolean {
  if (!canStand(walkGrid(scene), destination.position)) return false
  if (destination.kind === 'portal') {
    const portal = scene.portals.find(({ id }) => id === destination.portalId)
    return !!portal && samePoint(portal.position, destination.position)
      && portal.targetSceneId === destination.targetSceneId && portal.targetSpawnId === destination.targetSpawnId
      && validPortal(project, scene, portal) !== null
  }
  if (!destination.objectId) return true
  const object = scene.objects.find(({ id }) => id === destination.objectId)
  return !!object?.visible && !!object.interaction && samePoint(object.interaction.standAt, destination.position)
    && object.interaction.action === destination.action
}

/** 走過去準備做某件事：「準備晨間散步」；本來就是「準備……」的不再重複。 */
const getReady = (action: string) => action.startsWith('準備') ? action : `準備${action}`

/** 廚房家具的互動、餐桌椅的互動，和煮好之後坐下來吃多久。 */
const COOKING = '準備晚餐'
const EATING = '用餐'
const MEAL_MINUTES = 25
/** 煮一頓飯最多花的時間：AI 常把「煮晚餐」排成兩小時，煮到天黑都還沒吃到。 */
const COOK_MINUTES = 40

/** 廚房家具寫的是「準備晚餐」：照時間說成早餐、午餐、點心或晚餐。 */
export function mealOf(action: string, now: number): string {
  // 「早午餐」本來就是半上午吃的，不改。
  const meal = /早午餐/.test(action) ? null : /早餐|午餐|晚餐/.exec(action)
  if (!meal) return action
  const hour = Math.floor((((now % 1440) + 1440) % 1440) / 60)
  return action.replace(meal[0], hour < 10 ? '早餐' : hour < 15 ? '午餐' : hour < 17 ? '點心' : '晚餐')
}

/** 出去吃飯（hungryStop 排的）：要有位子坐下來吃；走到了位子被坐走了就買外帶。 */
const EAT_OUT = /^(在咖啡館吃|吃麵包當)(早餐|午餐|點心|晚餐)$/
const EAT_OUT_SEATS = new Set(['喝咖啡', '吃剛出爐的麵包'])
/** 算是吃了一餐的事（喝咖啡不算）。 */
const ATE = /吃|餐|飯|早點|宵夜|便當/
/** 午餐、晚餐時間（分鐘）：這段時間還沒吃，手上的事做完就去吃。 */
const MEALTIMES = [{ from: 11 * 60 + 30, until: 13 * 60 + 30, meal: '午餐' }, { from: 17 * 60 + 30, until: 20 * 60 + 30, meal: '晚餐' }] as const

/**
 * 到了吃飯時間還沒吃（從那一餐前一個半小時算起都沒吃過東西）、接下來的行程也沒排吃飯：去吃。
 * 午餐在外面吃（咖啡館、麵包坊，常碰到鎮上的人）；晚餐家裡有廚房就回家煮（煮好坐下來吃）。
 */
function hungryStop(resident: ResidentState, project: MapProject, now: number, next: ImpulseStop | null, others: readonly ResidentState[] = [], atWork = false, story = false): ImpulseStop | null {
  const clock = ((now % 1440) + 1440) % 1440
  const time = MEALTIMES.find(({ from, until }) => clock >= from && clock < until)
  if (!time) return null
  const dayStart = now - clock
  if (resident.ateAt !== undefined && resident.ateAt >= dayStart + time.from - 90) return null
  if (next && ATE.test(next.action)) return null
  const home = project.scenes.find(({ id }) => id === resident.homeSceneId)
  const kitchen = home?.objects.some(({ visible, interaction }) => visible && interaction?.action === COOKING)
  const day = Math.floor(now / 1440)
  const salt = [...resident.id].reduce((sum, char) => sum + char.charCodeAt(0), day)
  const cook: ImpulseStop = {
    sceneId: resident.homeSceneId, activity: 'resting', action: `回家煮${time.meal}`, preferredActions: [COOKING], durationMinutes: COOK_MINUTES, keepAction: true,
  }
  // 太晚才吃晚餐：不從頭煮一頓，隨便吃點東西就好（不然吃完都快十點了）。
  if (time.meal === '晚餐' && lateDinner(resident, now)) return quickDinner(resident.homeSceneId)
  if (kitchen && time.meal === '晚餐') return cook
  // 去外面吃要有位子坐：咖啡館、麵包坊的座位都有人（或有人正要去坐）就回家煮，不會站在麵包架前吃午餐。
  const seats = (sceneId: string, action: string) => {
    const scene = project.scenes.find(({ id }) => id === sceneId)
    const chairs = scene?.objects.filter(({ visible, interaction }) => visible && interaction?.action === action) ?? []
    return chairs.filter((chair) => !others.some((other) => other.id !== resident.id && other.sceneId === sceneId
      && ((other.destination?.kind === 'activity' && other.destination.objectId === chair.id) || samePoint(other.position, chair.interaction!.standAt)))).length
  }
  // 店沒開（店員不在）就沒有位子可坐（小說劇場不管）。
  const open = (sceneId: string) => story || shopOpen(others, sceneId) || keeperOf(resident, sceneId)
  const free = {
    'cafe-interior': open('cafe-interior') ? seats('cafe-interior', '喝咖啡') : 0,
    'bakery-interior': open('bakery-interior') ? seats('bakery-interior', '吃剛出爐的麵包') : 0,
  }
  // 上班的人午餐不走遠：咖啡師、麵包師傅在自己店裡坐下來吃，其他人在工作的地方吃便當——中午客人最多，店裡不會沒人顧。
  const definition = definitionOf(resident.id)
  const shops = atWork && definition ? shopsOf(definition) : []
  const own = (['cafe-interior', 'bakery-interior'] as const).find((id) => shops.includes(id))
  const desk = definition?.routine.find((stop) => stop.activity === 'working' && shops.includes(stop.sceneId))
  const bento = (): ImpulseStop | null => {
    const scene = desk && project.scenes.find(({ id }) => id === desk.sceneId)
    return desk && scene ? { sceneId: desk.sceneId, activity: 'resting', action: `在${scene.name}吃便當`, preferredActions: desk.preferredActions, durationMinutes: 30, keepAction: true } : null
  }
  if (desk && !own) return bento()
  const first = own ?? (salt % 2 === 0 ? 'cafe-interior' : 'bakery-interior')
  const place = own ?? (free[first] > 0 ? first : first === 'cafe-interior' ? 'bakery-interior' : 'cafe-interior')
  if (free[place] <= 0) return bento() ?? (kitchen ? cook : null)
  return place === 'cafe-interior'
    ? { sceneId: place, activity: 'visiting', action: `在咖啡館吃${time.meal}`, preferredActions: ['喝咖啡'], durationMinutes: 35, keepAction: true }
    : { sceneId: place, activity: 'visiting', action: `吃麵包當${time.meal}`, preferredActions: ['吃剛出爐的麵包', '挑選麵包'], durationMinutes: 35, keepAction: true }
}

/** 下雨天在外面：撐傘（騎腳踏車的穿雨衣，坐在警車、消防車裡的不用）。 */
export const UMBRELLA = '撐著傘'
export const RAINCOAT = '穿著雨衣'
const undress = (action: string) => action.startsWith(UMBRELLA) ? action.slice(UMBRELLA.length) : action.startsWith(RAINCOAT) ? action.slice(RAINCOAT.length) : action
function dressForWeather(state: TownSimulationState, outdoorId: string | undefined) {
  const rainy = isRainy(state.weather)
  for (const resident of state.residents) {
    // AI 排的行程有時寫著「撐傘去……」：沒下雨就不撐（開了天氣才管）。
    const raw = undress(resident.currentAction)
    const action = state.weatherEnabled && !rainy ? raw.replace(/撐(著)?傘/g, '') || raw : raw
    const riding = resident.travel?.stage === 'riding' ? resident.travel.kind : null
    const asleep = resident.phase === 'night' && resident.activity === 'resting'
    const outside = rainy && resident.sceneId === outdoorId && !asleep && riding !== 'police-car' && riding !== 'fire-engine'
    const cycling = riding === 'bike' || /騎腳踏車|騎車/.test(action)
    resident.currentAction = outside ? `${cycling ? RAINCOAT : UMBRELLA}${action}` : action
  }
}

function arrive(resident: ResidentState, project: MapProject, stop: RoutineStop & { planned?: boolean }, now: number, town: TownSimulationState) {
  const destination = resident.destination
  if (!destination) return
  resident.path = []
  resident.movementCredit = 0
  if (destination.kind === 'portal') {
    const target = project.scenes.find(({ id }) => id === destination.targetSceneId)!
    const spawn = target.spawnPoints.find(({ id }) => id === destination.targetSpawnId)!
    // 搭電梯：先站在電梯門前等電梯來，再搭到要去的樓層。
    const elevator = destination.portalId.includes('-elevator')
    if (elevator && resident.elevatorAt === undefined) {
      resident.elevatorAt = now + elevatorMinutes(towerLevelOf(resident.sceneId) ?? 1, towerLevelOf(target.id) ?? 1)
      resident.currentAction = '等電梯'
      resident.facing = 'up'
      return
    }
    if (elevator && now < resident.elevatorAt!) return
    // 進住家：自己家拿鑰匙開門；別人家先敲門或按門鈴，屋主在家來開門才進得去。
    const stairs = groundFloorOf(resident.sceneId) === groundFloorOf(target.id)
    if (!elevator && !stairs && isHomeScene(target.id)) {
      const door = atHomeDoor(resident, target, now, town)
      if (door === 'wait') return
      if (door === 'turned-away') {
        resident.destination = null
        resident.activity = 'visiting'
        resident.activityUntil = now + 3
        return
      }
      resident.doorOpen = { sceneId: resident.sceneId, position: { ...destination.position }, until: now + 1 }
    }
    // 從自己家出門：開門走到走廊（或屋外）。
    if (!elevator && !stairs && isHomeScene(resident.sceneId)) resident.doorOpen = { sceneId: target.id, position: { ...spawn.position }, until: now + 1 }
    resident.elevatorAt = undefined
    if (elevator) resident.leftElevatorAt = now
    resident.sceneId = target.id
    resident.position = { ...spawn.position }
    resident.destination = null
    resident.activity = 'waiting'
    resident.currentAction = elevator ? `搭電梯到${target.name}` : stairs ? `走樓梯到${target.name}` : `走進${target.name}`
    resident.retryAtMinutes = now
  } else if (resident.sceneId !== stop.sceneId) {
    // 走到一半行程變了（例如突然下雨改在家裡做事）：不在這裡做，重新找路去新的地方。
    resident.destination = null
    resident.activity = 'waiting'
    resident.retryAtMinutes = now
  } else {
    resident.activity = stop.activity
    if (resident.impulse?.outing && stop === resident.impulse) {
      const { partner, deadline } = resident.impulse.outing
      resident.currentAction = '等候' + (town.residents.find(r => r.id === partner)?.name ?? '朋友') + '赴約'
      resident.facing = destination.facing
      resident.activityUntil = deadline + STEP_MINUTES
      return
    }
    // 特地來吃飯的（「去咖啡館享用晚餐」）顯示吃飯，不是座位上通用的「喝咖啡」。
    resident.currentAction = mealOf(stop.planned || stop.keepAction || ATE.test(stop.action) ? stop.action : destination.action, now)
    // 走到了才發現位子都被坐走：買個外帶就走，不會站在麵包架前吃一頓飯。
    const eatOut = EAT_OUT.exec(resident.currentAction)
    const takeaway = Boolean(eatOut && !EAT_OUT_SEATS.has(destination.action))
    if (eatOut && takeaway) resident.currentAction = `買外帶當${eatOut[2]}`
    if (ATE.test(resident.currentAction) || takeaway) resident.ateAt = now
    resident.facing = destination.facing
    // 煮飯不會煮上兩小時：煮好就去坐下來吃（剩下的時間照原本的計畫走）。買外帶的待一下就走。
    const cooking = destination.kind === 'activity' && destination.action === COOKING
    resident.activityUntil = now + (takeaway ? 10 : cooking ? Math.min(COOK_MINUTES, stayMinutes(town, resident.id, stop)) : stayMinutes(town, resident.id, stop))
    // 睡著的人每小時會原地「重新抵達」一次；夜裡不寫內心話，免得一整晚的夢話把日誌洗掉。
    if (resident.id !== MAYOR_ID && resident.phase === 'day') personalThought(town, resident, project, now)
    if (stop.planned && (stop as { themed?: boolean }).themed) countThemedStop(town, resident.id, now)
  }
}

/**
 * AI 排的、為主題去做的事，算進主題的進度（跟沒開 AI 時「為主題跑腿」記在同一處）。
 * 照行程走的人不會臨時起意去跑腿，不算的話，開了 AI 的結局永遠是「沒什麼人去」的那一種。
 * 一個人一天只算一趟（跟沒開 AI 時差不多的量）：行程排了再多站主題的事，結局也不會因此灌水。
 */
function countThemedStop(town: TownSimulationState, residentId: string, now: number) {
  if (!town.theme) return
  const progress = town.themeProgress ?? {}
  // 記「哪一天算過了」（存天數加一，沒算過的人沒有這一筆）。
  const today = dayOf(now) + 1
  if (progress[`plan:${residentId}`] === today) return
  town.themeProgress = { ...progress, [`plan:${residentId}`]: today }
  bumpTheme(town, 'errands')
  bumpTheme(town, `errand:${residentId}`)
}

/**
 * 走到住家門口時：
 * - 自己家：拿鑰匙開門，一下子就進去。
 * - 出勤的警察消防（火災、糾紛……）表明來意直接進去；小偷撬鎖溜進去。
 * - 其他人：小屋敲門、大樓按門鈴，等屋主來開門。屋主在家而且醒著才會開門讓人進去，不然就沒人應門，只好離開。
 */
function atHomeDoor(resident: ResidentState, target: MapScene, now: number, town: TownSimulationState): 'wait' | 'enter' | 'turned-away' {
  const own = resident.homeSceneId === target.id
  const host = town.residents.find(({ homeSceneId, id }) => homeSceneId === target.id && id !== resident.id)
  const responder = resident.impulse?.incidentId !== undefined
  const sneaking = !!resident.impulse?.sneak
  const bell = isTowerScene(target.id)
  const hostName = host?.name ?? '這戶人家'
  if (resident.doorAt === undefined) {
    resident.doorAt = now + (own || responder || sneaking ? 0.5 : 1.5)
    resident.facing = 'up'
    resident.currentAction = own ? '拿鑰匙開門' : sneaking ? '左右張望，悄悄撬開門鎖' : responder ? `在${hostName}家門口表明來意` : bell ? `按${hostName}家的門鈴` : `敲${hostName}家的門`
    if (!own && !sneaking) resident.speech = { text: responder ? '我是來幫忙的，開門喔！' : bell ? '叮咚～' : '叩叩叩，有人在家嗎？', from: now, until: now + 2 }
    return 'wait'
  }
  if (now < resident.doorAt) return 'wait'
  resident.doorAt = undefined
  if (own || responder || sneaking) return 'enter'
  // 屋主正要出門（下一站不在家）就不會來應門，免得客人一進門屋主就走了。
  const answers = host && host.sceneId === target.id && host.phase === 'day' && !host.interaction && host.targetSceneId === target.id
  if (!answers) {
    resident.currentAction = `${bell ? '按了門鈴' : '敲了門'}，${hostName}不在家`
    resident.speech = { text: '好像沒人在家……', from: now, until: now + 3 }
    logJournal(town, [resident.id], `${resident.name}去${hostName}家${bell ? '按門鈴' : '敲門'}，沒人應門`, 'event')
    return 'turned-away'
  }
  host.speech = { text: `來了～是${resident.name}啊，請進！`, from: now, until: now + 3 }
  // 請客人進門了：至少陪客人坐一會兒再出門。
  if (host.activity !== 'walking' && host.activity !== 'waiting') host.activityUntil = Math.max(host.activityUntil, now + 30)
  resident.currentAction = `${hostName}開門讓${resident.name}進來`
  logJournal(town, [resident.id, host.id], `${resident.name}${bell ? '按了' : '敲了'}${hostName}家的${bell ? '門鈴' : '門'}，${hostName}開門讓${resident.name}進來`, 'event')
  return 'enter'
}

// 以互動點為基準的半格偏移。棧橋只有三個能把浮標放進水裡的位置。
function outingSeats(venues: string[]): [string, number, number][] {
  const [first, second] = venues
  if (first === 'lake-pier') return [[first, 0, 0], [first, 3, 0], [first, -3, 0]]
  if (first === 'picnic-a') return [[first, 0, 0], [first, 3, 0], [first, 0, 4], [first, 3, 4]]
  if (first === 'street-craft') return [[first, 0, 0], [first, 3, 0], [first, -3, 0], [first, 6, 0]]
  if (first.startsWith('arts-')) {
    const dx = first.startsWith('arts-sing') ? -4 : 4
    return [[first, 0, 0], [second, 0, 0], [first, dx, 0], [second, -dx, 0]]
  }
  return [[first, 0, 0], [second, 0, 0]]
}

const tooClose = (a: HalfGridPoint, b: HalfGridPoint) => Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 4

function occupiesSeat(other: ResidentState, sceneId: string, venue: string, point: HalfGridPoint) {
  const stop = other.impulse
  if (stop?.sceneId === sceneId && stop.outing && (stop.outing.venue === venue || (stop.standAt && tooClose(stop.standAt, point)))) return true
  if (other.sceneId !== sceneId) return false
  const target = other.destination
  return tooClose(other.position, point) || (target?.kind === 'activity' && (target.objectId === venue || tooClose(target.position, point)))
}

// 同一團共用截止時間，各自沿用原本的尋路、搭車與進出門流程。
function inviteFriends(town: TownSimulationState, project: MapProject, outdoorId: string) {
  const now = town.timeMinutes
  const clock = now % 1440
  if (town.story || clock < 570 || clock > 1160 || now % 10 !== 0) return
  const available = town.residents.filter(r => {
    if (r.phase !== 'day' || r.nextUp || r.travel || r.interaction || r.seekingId || awaitingRescue(town, r.id)
      || !['visiting', 'resting', 'working'].includes(r.activity)
      || now - (r.lastInvitationAt ?? -Infinity) < 300 || ATE.test(r.currentAction)
      || (r.destination?.kind === 'activity' && r.destination.action === COOKING)) return false
    const def = definitionOf(r.id)
    return def && !working9to5(r, def, now, town) && (r.activity !== 'working' || (clock >= 1020 && shopsOf(def).length > 0))
  })
  const free = available.filter(r => !r.impulse && (r.activityUntil <= now + 30 || (r.activity === 'working' && clock >= 1020)))
  if (free.length < 2) return
  // 沒有人接受時不消耗日常行程的亂數。
  const dice = { ...town, rngState: town.rngState ^ Math.imul(now, 7919) }
  const fresh = free.filter(r => !r.lastInvitationAt || now - r.lastInvitationAt > 1440)
  const hosts = fresh.length ? fresh : free
  const host = hosts[Math.floor(random(dice) * hosts.length)]
  const accepted: { guest: ResidentState; weight: number }[] = []
  for (const other of free) {
    if (other === host) continue
    const bond = bondOf(town, host.id, other.id)
    const score = friendshipOf(town, host.id, other.id)
    if ((score < 30 && !(bond && score >= 5 && (bond.chats > 0 || bond.help || bond.services >= 2)))
      || (bond?.conflict && now - bond.conflict.at < 1440)
      || (bond?.outing && dayOf(bond.outing.at) === dayOf(now))) continue
    const willingness = Math.min(approach(town, host.id, other.id), approach(town, other.id, host.id))
    const interest = (15 + score * 0.8) * willingness * (1 + 0.09 * (traitsOf(town, host.id).social + traitsOf(town, other.id).social))
    if (random(dice) > Math.min(0.95, interest / 75)) continue
    const weight = interest * (0.5 + random(dice))
    accepted.push({ guest: other, weight })
  }
  accepted.sort((a, b) => b.weight - a.weight)
  const guest = accepted[0]?.guest
  if (!guest) return
  const window = MEALTIMES.find(m => clock >= m.from - 30 && clock < m.until)
  const hungry = window ? [host, guest].filter(r => (r.ateAt ?? -Infinity) < now - clock + window.from - 90) : []
  if (hungry.length === 1) return
  const meal = hungry.length === 2 ? window : undefined
  const guests = [host, guest]
  const compatible = (other: ResidentState) => {
    if (window && ((other.ateAt ?? -Infinity) < now - clock + window.from - 90) !== Boolean(meal)) return false
    return !guests.some(r => {
      const bond = bondOf(town, r.id, other.id)
      return (bond?.conflict && now - bond.conflict.at < 1440) || (bond?.outing && dayOf(bond.outing.at) === dayOf(now))
    })
  }
  for (const { guest: other } of accepted.slice(1)) {
    if (guests.length === 4) break
    if (compatible(other)) guests.push(other)
  }
  const choices = [
    { action: '去鏡湖釣魚', venues: ['lake-pier'], minutes: 45 },
    { action: '去市集街逛手作攤', venues: ['street-craft'], minutes: 30 },
    { action: '在星光舞台唱歌', venues: ['arts-sing-157', 'arts-sing-167'], minutes: 35 },
    { action: '在露天影院看電影', venues: ['arts-cinema-152', 'arts-cinema-166'], minutes: 45 },
  ]
  const start = Math.floor(random(dice) * choices.length)
  // 受邀者也能帶熟朋友。只提早結束快做完的自由休閒，不打斷工作或別人的約。
  const friends = available.filter(r => !guests.includes(r) && r.activity !== 'working'
    && (r.impulse ? r.impulse.flexible && !r.impulse.friendId && r.activityUntil <= now + 8 : r.activityUntil <= now + 45))
    .map(r => ({ r, score: friendshipOf(town, guest.id, r.id), bond: bondOf(town, guest.id, r.id) }))
    .filter(({ score, bond }) => score >= 30 || (score >= 5 && (bond?.chats || bond?.help)))
    .sort((a, b) => b.score - a.score)
  for (const { r, score } of friends) {
    if (guests.length === 4) break
    if (compatible(r) && random(dice) < Math.min(0.95, (0.4 + score / 100) * approach(town, r.id, guest.id))) guests.push(r)
  }
  const options = meal ? [
    { action: '在咖啡館吃' + meal.meal, venues: ['cafe-interior-seat-1a', 'cafe-interior-seat-1b'], minutes: 30 },
    { action: '在湖邊野餐吃' + meal.meal, venues: ['picnic-a'], minutes: 30 },
  ] : [...choices.slice(start), ...choices.slice(0, start)]
  // 多人先找能容納全團的場地。咖啡館只有兩席，下雨時仍可改約雙人。
  if (meal && guests.length > 2) options.reverse()
  for (const { action, venues, minutes } of options) {
    const sceneId = venues[0].startsWith('cafe-') ? 'cafe-interior' : outdoorId
    if (sceneId === outdoorId ? isRainy(town.weather ?? 'sunny') : !shopOpen(town.residents, sceneId)) continue
    const scene = project.scenes.find(s => s.id === sceneId)
    if (!scene) continue
    const seats = outingSeats(venues)
    const group = guests.slice(0, seats.length)
    const ids = group.map(r => r.id)
    const stops: ImpulseStop[] = []
    for (const [i, r] of group.entries()) {
      const [venue, dx, dy] = seats[i]
      const spot = scene.objects.find(o => o.id === venue && o.visible)?.interaction
      if (!spot) break
      const anchor = spot.standAt
      const standAt = { x: anchor.x + dx, y: anchor.y + dy }
      if (!canStand(walkGrid(scene), standAt) || stops.some(s => tooClose(s.standAt!, standAt))
        || town.residents.some(other => !group.includes(other) && occupiesSeat(other, sceneId, venue, standAt))) break
      const partner = r === host ? guest.id : host.id
      stops.push({ sceneId, action, activity: 'visiting', preferredActions: [spot.action], durationMinutes: minutes,
        keepAction: true, standAt, facing: spot.facing,
        outing: { partner, ...(ids.length > 2 && { members: ids }), venue, anchor, deadline: now + 100 } })
    }
    if (stops.length !== group.length || group.some(r => asleepAt(now + minutes + 30, habitOf(town, r.id, now)))) continue
    for (const [i, r] of group.entries()) {
      waitSafely(r, now, '準備赴約')
      r.impulse = stops[i]
      r.lastInvitationAt = now
      r.retryAtMinutes = now
      r.speech = { text: i ? '好啊，待會見！' : `一起${action}好嗎？`, from: now, until: now + 5 }
    }
    const names = group.slice(1).map(r => r.name).join('、')
    logJournal(town, ids, `${host.name}邀${names}一起${action}，${ids.length > 2 ? '大家都' : guest.name}答應了`, 'leisure')
    return
  }
}

function updateOutings(town: TownSimulationState, project: MapProject, outdoorId: string) {
  const now = town.timeMinutes
  for (const a of town.residents) {
    const stop = a.impulse
    const date = stop?.outing
    if (!stop || !date) continue
    const ids = date.members ?? [a.id, date.partner].sort()
    const group = town.residents.filter(r => {
      const other = r.impulse?.outing
      if (!other || !ids.includes(r.id) || other.deadline !== date.deadline) return false
      return date.members ? other.members?.length === ids.length && ids.every((id, i) => other.members?.[i] === id)
        : !other.members && (r === a || other.partner === a.id)
    })
    // 發起人也可能被派去救援，由仍在赴約的第一人統一收尾。
    if (group[0] !== a) continue
    const scene = project.scenes.find(s => s.id === stop.sceneId)
    const together = group.every(r => r.activity === 'visiting' && r.sceneId === stop.sceneId
      && r.impulse?.standAt && samePoint(r.position, r.impulse.standAt))
    const valid = group.length === ids.length && scene && (date.started === undefined || together)
      && shopOpen(town.residents, scene.id) && !(scene.id === outdoorId && isRainy(town.weather ?? 'sunny'))
      && group.every(r => {
        const spot = r.impulse!.outing!
        const point = scene.objects.find(o => o.id === spot.venue && o.visible)?.interaction?.standAt
        return point && samePoint(point, spot.anchor) && !awaitingRescue(town, r.id)
          && !asleepAt(now + STEP_MINUTES, habitOf(town, r.id, now))
      })
    const started = date.started
    const done = started !== undefined && now >= started + stop.durationMinutes
    if (!valid || done || (started === undefined && now >= date.deadline)) {
      if (done && valid) {
        for (const [i, member] of group.entries()) for (const friend of group.slice(i + 1)) {
          remember(town, member.id, friend.id, 'outing', stop.action)
          befriend(town, member.id, friend.id, 5)
        }
        const names = group.map(r => r.name).join(group.length === 2 ? '和' : '、')
        logJournal(town, ids, `${names}一起${stop.action}，相約下次再聚`, 'leisure')
      } else logJournal(town, ids, `${a.name}的邀約臨時取消，改天再約`, 'leisure')
      for (const r of group) {
        r.impulse = null
        // 散場、取消後先各自回到行程，避免同一刻又停下來聊天。
        r.socialCooldownUntil = Math.max(r.socialCooldownUntil, now + 5)
        if (done && valid) {
          r.activityUntil = now
          r.currentAction = '結束聚會'
        } else if (!awaitingRescue(town, r.id)) waitSafely(r, now, '改天再約')
      }
      continue
    }
    if (started !== undefined || !together) continue
    for (const r of group) {
      const own = r.impulse!
      r.impulse = { ...own, outing: { ...own.outing!, started: now } }
      const friends = group.filter(other => other !== r).map(other => other.name).join('、')
      r.currentAction = `和${friends}一起${stop.action}`
      r.activityUntil = now + stop.durationMinutes + STEP_MINUTES
      if (ATE.test(stop.action)) r.ateAt = now
    }
  }
}

function advanceResident(resident: ResidentState, definition: ResidentDefinition, project: MapProject, now: number, town: TownSimulationState) {
  // AI 太久沒把念頭寫好（或已經關掉）：用規則寫的那句，不讓念頭憑空消失。
  if (resident.pendingThought && (!town.aiThoughts || now - resident.pendingThought.at > THOUGHT_WAIT_MINUTES)) {
    const saved = town.timeMinutes
    town.timeMinutes = now
    logJournal(town, [resident.id], `${resident.name}心想：「${resident.pendingThought.text}」`, 'thought')
    town.timeMinutes = saved
    delete resident.pendingThought
  }
  // 聊天及等待救援時留在原地，避免換班或改行程時離開。
  if (resident.interaction || awaitingRescue(town, resident.id)) return
  // 作息看性格：夜貓子晚睡晚起、早起的人早睡早起；平常人偶爾失眠。
  const habit = habitOf(town, resident.id, now)
  // 正在煮飯、或煮好正要（正在）吃：吃完才去睡、才放下手邊的事，不會飯煮好了一口都沒吃。
  const meal = (resident.destination?.kind === 'activity' && resident.destination.action === COOKING)
    || Boolean(resident.impulse?.preferredActions[0] === EATING && resident.impulse.keepAction)
  const phase = asleepAt(now, habit) && !(meal && resident.phase === 'day') ? 'night' : 'day'
  if (resident.phase !== phase) {
    resident.phase = phase
    resident.routineIndex = 0
    resident.impulse = null
    resident.nextUp = null
    const plan = activePlan(resident, now)
    if (plan) resident.plan = { ...plan, index: 0, started: true }
    resident.destination = null
    resident.path = []
    resident.activity = 'waiting'
    resident.retryAtMinutes = now
  }
  // 大家睡了（21:00）還醒著、或天亮了（07:00）：放下手邊的事，換成晚上（或白天）的作息。
  // 店都關了，不會有人還在店裡買東西；出勤和修車的人把事情做完。
  const late = resident.phase === 'day' && quietHours(now)
  if (late !== Boolean(resident.lateNight)) {
    resident.lateNight = late || undefined
    const duty = meal || (resident.impulse && (resident.impulse.incidentId !== undefined || resident.impulse.repair))
    if (resident.phase === 'day' && !duty) {
      resident.routineIndex = 0
      resident.impulse = null
      resident.nextUp = null
      resident.destination = null
      resident.path = []
      resident.activity = 'waiting'
      resident.retryAtMinutes = now
    }
  }
  // 九點上班、五點下班：上班時間一到，放下手邊不是工作的事回店裡；下班後正要去上工的就照自己的安排。
  // 正在吃飯、出勤、修車的做完再說。
  const shift = working9to5(resident, definition, now, town)
  if (shift !== Boolean(resident.onShift)) {
    resident.onShift = shift || undefined
    const settled = resident.activity !== 'walking' && resident.activity !== 'waiting'
    const keep = meal || (resident.impulse && allowedOnShift(resident.impulse, definition, now))
      || (settled && (shift ? resident.activity === 'working' && isWorkStop({ sceneId: resident.sceneId, activity: 'working' }, definition) : true))
    if (!keep) {
      if (shift) { resident.impulse = null; resident.nextUp = null }
      resident.destination = null
      resident.path = []
      resident.activity = 'waiting'
      resident.retryAtMinutes = now
    }
    // 下班了：白天都在顧店，現在才有空為這場的主題出一份力（照自己排的行程走的人自己決定）。
    if (!shift && resident.phase === 'day' && town.interactionsEnabled && !resident.impulse && !resident.nextUp && !activePlan(resident, now)) {
      const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')
      const saved = town.timeMinutes
      town.timeMinutes = now
      // 憋了一整天，比平常更想去：擲兩次。
      const scenes = new Set(project.scenes.map(({ id }) => id))
      const errand = outdoor ? themeErrand(town, resident, scenes, outdoor, '下班了，') ?? themeErrand(town, resident, scenes, outdoor, '下班了，') : null
      town.timeMinutes = saved
      // 手上的工作還沒收完的，收完就去；已經空下來的馬上去。
      if (errand && settled) resident.nextUp = { ...errand, planned: true }
      else if (errand) resident.impulse = errand
    }
  }
  // 自發拜訪撲空就接回原行程。沿用 planTravel 處理途中改道、還車。
  const visit = resident.impulse
  if (visit?.flexible && visit.friendId && !town.story) {
    const friend = town.residents.find(other => other.id === visit.friendId)
    if (!friend || friend.sceneId !== visit.sceneId || friend.phase === 'night') {
      logJournal(town, [resident.id], `${resident.name}發現${friend?.name ?? '朋友'}不在，先去忙自己的事`, 'impulse')
      resident.impulse = null
      waitSafely(resident, now, '朋友不在，重新安排行程')
      resident.retryAtMinutes = now
    }
  }
  const stop = routineFor(resident, definition, now, town, project.scenes.find(({ kind }) => kind === 'outdoor')?.id)
  resident.targetSceneId = stop.sceneId
  resident.seekingId = stop.friendId ?? null
  const scene = project.scenes.find(({ id }) => id === resident.sceneId)
  if (!scene || !project.scenes.some(({ id }) => id === stop.sceneId)) {
    waitSafely(resident, now, '場所暫時不存在，等待恢復')
    return
  }
  const grid = walkGrid(scene)
  if (!canStand(grid, resident.position)) {
    // 地圖改過（例如家具的範圍變大），原本站的地方不能站了：先走到最近能站的地方，再重新安排。
    const nearest = nearbyPoints(grid, resident.position)[0]
    if (nearest) resident.position = nearest
    waitSafely(resident, now, nearest ? '換個地方站' : '所在位置被阻擋，等待道路恢復')
    if (nearest) resident.retryAtMinutes = now
    return
  }
  if (resident.destination && !destinationValid(project, scene, resident.destination)) {
    waitSafely(resident, now, '目的地已改動，重新規劃路線')
    return
  }
  if (resident.activity !== 'walking' && resident.activity !== 'waiting') {
    // 店員走了、店打烊：還在店裡逛的客人也跟著離開。
    // 結伴時由 updateOutings 一次處理整團，避免同時打烊各自離開而漏記取消。
    const closing = !resident.impulse?.outing && !town.story && resident.activity === 'visiting' && !keeperOf(resident, resident.sceneId) && !shopOpen(town.residents, resident.sceneId)
    if (now < resident.activityUntil && !closing) return
    // 剛在廚房煮好飯：先坐下來吃，吃完再照原本的安排走。
    // 在廚房救火、修東西的不算煮了飯（不會滅完火就坐在別人家吃晚餐）。
    const cooked = resident.destination?.kind === 'activity' && resident.destination.action === COOKING
      && resident.impulse?.incidentId === undefined && !resident.impulse?.repair
    const finished = resident.activity
    const plan = activePlan(resident, now)
    // 晚上醒著的人照自己的習慣輪流做事：不走白天的計畫，也不臨時起意去找已經睡了的人。
    const lateNight = quietHours(now)
    if (resident.impulse) resident.impulse = null
    else if (resident.phase === 'day' && plan && !lateNight) {
      // 自己排的計畫裡已經決定了要去哪，不再擲骰子臨時起意。
      resident.plan = plan.started ? { ...plan, index: plan.index + 1 } : { ...plan, started: true }
    } else if (resident.phase === 'day') {
      resident.routineIndex = (resident.routineIndex + 1) % definition.routine.length
      // 上班時間不會臨時起意跑出去（散步、找朋友、為主題跑腿都等下班）。
      if (town.interactionsEnabled && !resident.nextUp && !lateNight && !shift && !lastOutingPassed(now)) {
        const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')
        if (outdoor) {
          // 自發拜訪約在一樓，不追著店員進備貨間或屋主的閣樓。
          const available = project.scenes.filter(scene => town.story || (groundFloorOf(scene.id) === scene.id && shopOpen(town.residents, scene.id)))
          resident.impulse = rollImpulse(town, resident, town.residents, new Set(available.map(scene => scene.id)), outdoor)
        }
      }
    }
    // 到了吃飯時間還沒吃：先去吃（家裡煮、或去咖啡館麵包坊），吃完再照原本的安排走。
    // 剛臨時起意要去做的事（例如為主題跑腿）不取消，吃完再去。事件、修車這種要緊的事先做。
    const urgent = resident.impulse && (resident.impulse.incidentId !== undefined || resident.impulse.repair || resident.impulse.friendId)
    let ateFirst = false
    if (resident.phase === 'day' && !lateNight && !resident.nextUp && !urgent && !cooked) {
      const current = activePlan(resident, now)
      const hungry = hungryStop(resident, project, now, resident.impulse ?? (current ? current.stops[current.index % current.stops.length] ?? null : null), town.residents, shift, Boolean(town.story))
      if (hungry) {
        if (resident.impulse) resident.nextUp = { ...resident.impulse, planned: true }
        resident.impulse = hungry
        ateFirst = true
      }
    }
    // 煮好了一定吃，晚上九點以後才煮好也一樣（吃完再去做晚上的事）。
    const table = cooked && resident.phase === 'day'
      && scene.objects.some(({ visible, interaction }) => visible && interaction?.action === EATING)
    if (table) resident.impulse = {
      sceneId: scene.id, activity: finished === 'working' ? 'working' : scene.id === resident.homeSceneId ? 'resting' : 'visiting',
      action: mealOf('吃晚餐', now), preferredActions: [EATING], durationMinutes: MEAL_MINUTES, keepAction: true,
    }
    // 剛剛決定好的事排在下一站（剛煮好飯的先吃，吃完再去）。
    if (resident.nextUp && resident.phase === 'day' && !table && !ateFirst) {
      resident.impulse = resident.nextUp
      resident.nextUp = null
    }
    // 新行程的第一站、餐點、約會和出勤都優先，不讓二樓活動插隊。
    if (town.interactionsEnabled && !resident.impulse && !closing && !lateNight && !cooked && plan?.started !== false
      && stop.incidentId === undefined && !stop.repair && !stop.outing && !stop.friendId && !stop.sneak) {
      resident.impulse = upstairsStop(town, resident, scene, now)
    }
    resident.destination = null
    resident.activity = 'waiting'
    resident.retryAtMinutes = now
    return
  }
  if (!resident.destination) {
    if (now < resident.retryAtMinutes) return
    const route = scene.id !== stop.sceneId ? nextPortal(project, resident, stop.sceneId)
      : 'standAt' in stop && stop.standAt ? pointRoute(scene, resident, stop.standAt, stop.action, stop.facing ?? 'down') : activityRoute(scene, resident, stop, town.residents, staffAt(definition, scene.id, stop))
    if (route === 'occupied') {
      if (stop.flexible && resident.impulse === stop && !town.story) {
        const since = stop.waitingSince ?? now
        if (now - since >= 10) {
          const nearby = eastActivities.some(show => show.action === stop.action)
            ? eastOuting(town, resident, town.residents, scene, stop.action) : null
          const lake = /釣魚|划船/.test(stop.action)
          const alternative = nearby ?? {
            sceneId: scene.id, activity: 'visiting' as const, durationMinutes: 25,
            action: lake ? '沿著鏡湖散步' : '在廣場散步', preferredActions: lake ? LAKE_STROLL_WORDS : ['欣賞噴泉'],
          }
          resident.impulse = alternative
          const reason = `等了十分鐘還沒空位，決定${alternative.action}`
          logJournal(town, [resident.id], resident.name + reason, 'leisure')
          waitSafely(resident, now, reason)
          resident.retryAtMinutes = now
          return
        }
        resident.impulse = { ...stop, waitingSince: since }
      }
      waitSafely(resident, now, '場地已滿，等候空位')
      return
    }
    if (!route) {
      waitSafely(resident, now, '目前沒有可通行路線，稍後再試')
      return
    }
    resident.destination = route.destination
    resident.path = route.path
    // 今晚第一次醒著做事：記一筆（例如「小霖還不想睡，熬夜追劇」）。
    if (upAtNight(resident, now, habit) && resident.nightNoted !== nightOf(now)) {
      resident.nightNoted = nightOf(now)
      const saved = town.timeMinutes
      town.timeMinutes = now
      logJournal(town, [resident.id], `${resident.name}${habit.note}，${stop.action}`, 'impulse')
      town.timeMinutes = saved
    }
    // 在街上走遠路：看要不要騎腳踏車、開警車或消防車。
    if (scene.kind === 'outdoor') planTravel(town, resident, scene, grid)
    // 新的路線：之前等到一半的電梯、按到一半的門鈴都不算。
    resident.elevatorAt = undefined
    resident.doorAt = undefined
    resident.activity = 'walking'
    resident.currentAction = scene.id === stop.sceneId ? getReady(mealOf(stop.action, now)) : `前往${project.scenes.find(({ id }) => id === stop.sceneId)!.name}`
    if (resident.travel) resident.currentAction = travelAction(resident.travel, resident.currentAction)
    // Planning starts this journey now. Do not charge the preceding fixed step
    // as distance traveled, which otherwise makes the first visible stride jump.
    resident.movementCredit = 0
    if (resident.path.length > 0) return
  }
  if (resident.path.length === 0) {
    if (resident.travel && changeRide(town, resident, scene, grid, stop, now)) return
    arrive(resident, project, stop, now, town)
    return
  }
  const next = resident.path[0]
  if (!canStand(grid, next) || Math.abs(next.x - resident.position.x) + Math.abs(next.y - resident.position.y) !== 1) {
    waitSafely(resident, now, '道路已改動，重新規劃路線')
    return
  }
  // 騎車、開車比走路快：一步可能走好幾格。
  resident.movementCredit += STEP_MINUTES * HALF_GRID_STEPS_PER_MINUTE * rideSpeedOf(resident)
  while (resident.movementCredit >= 1 && resident.path.length > 0) {
    const step = resident.path[0]
    if (!canStand(grid, step) || Math.abs(step.x - resident.position.x) + Math.abs(step.y - resident.position.y) !== 1) break
    resident.movementCredit -= 1
    resident.facing = step.x < resident.position.x ? 'left' : step.x > resident.position.x ? 'right' : step.y < resident.position.y ? 'up' : 'down'
    resident.position = { ...step }
    resident.path = resident.path.slice(1)
    const driving = resident.travel?.stage === 'riding' && resident.travel.vehicleId ? town.vehicles?.find(({ id }) => id === resident.travel!.vehicleId) : undefined
    if (driving) {
      driving.position = { ...resident.position }
      if (resident.facing === 'left' || resident.facing === 'right') driving.facing = resident.facing
    }
  }
  if (resident.path.length === 0) {
    resident.movementCredit = 0
    if (resident.travel && changeRide(town, resident, scene, grid, stop, now)) return
    arrive(resident, project, stop, now, town)
  }
}

const travelAction = (travel: Travel, action: string) => {
  const where = action.replace(/^前往|^準備/, '')
  if (travel.stage === 'riding') return travel.kind === 'bike' ? `騎腳踏車去${where}` : `開${travel.kind === 'fire-engine' ? '消防車' : '警車'}趕去${where}`
  return travel.kind === 'bike' ? `走去${bikeStation(travel.fromStation)?.name ?? ''}租借站借腳踏車` : `去開${travel.kind === 'fire-engine' ? '消防車' : '警車'}`
}

/** 舊存檔沒有車子和租借站的資料：第一次用到時才建立。 */
function vehiclesOf(town: TownSimulationState) {
  town.vehicles ??= initialVehicles()
  town.bikes ??= initialBikes()
  return town.vehicles
}

/**
 * 剛排好一條在街上的路（resident.path 走到 resident.destination）：
 * 已經騎在車上就接著騎、換個地方下車；警察、消防員出勤路遠就開車，車子停在外面也要先開回來；
 * 其他人路遠、沒下雨就去租借站借腳踏車。
 */
function planTravel(town: TownSimulationState, resident: ResidentState, scene: MapScene, grid: WalkGrid) {
  const vehicles = vehiclesOf(town)
  const road = roadGridOf(scene, grid)
  const goal = resident.path.length ? resident.path[resident.path.length - 1] : resident.position
  const travel = resident.travel
  const urgent = resident.impulse?.incidentId !== undefined
  if (travel?.stage === 'riding') {
    // 騎到一半改變主意：還在車上，換一個下車的地方，從這裡沿著路騎過去。
    if (travel.kind === 'bike') {
      const { occupied } = bikeAvailability(town.bikes!, rentableBikes(town), town.residents, resident.id)
      const station = bikeDropFor(grid, road, resident.position, goal, occupied)
      const ride = station && routeBetween(road, resident.position, station.dock)
      if (station && ride) {
        resident.travel = { ...travel, toStation: station.id, dropAt: { ...station.dock } }
        resident.path = ride
        return
      }
    } else {
      const vehicle = vehicles.find(({ id }) => id === travel.vehicleId)
      const drop = urgent ? curbNear(grid, road, goal) : vehicle?.home
      const ride = drop && routeBetween(road, resident.position, drop)
      if (drop && ride) {
        resident.travel = { ...travel, dropAt: { ...drop } }
        resident.path = ride
        return
      }
    }
    // 騎不到合適的地方：就在這裡下車（腳踏車就近還）。
    leaveRide(town, resident)
    return
  }
  // 借了車還沒騎走就改變主意：把車還回去。
  leaveRide(town, resident)
  const vehicle = vehicles.find(({ role }) => role === resident.role)
  if (vehicle) {
    if (vehicle.driverId && vehicle.driverId !== resident.id) return
    const away = vehicle.position.x !== vehicle.home.x || vehicle.position.y !== vehicle.home.y
    if (!away && !(urgent && resident.path.length >= EMERGENCY_MIN_WALK)) return
    // 出勤：開到現場旁邊的路邊；平常：車子停在外面，先去把它開回局裡停好。
    const drop = urgent ? curbNear(grid, road, goal) : vehicle.home
    const walk = routeBetween(grid, resident.position, doorSideOf(grid, vehicle))
    const ride = drop && routeBetween(road, vehicle.position, drop)
    if (!drop || !walk || !ride) return
    if (!urgent && !away) return
    if (urgent) {
      // 只有開車真的比較快才去開：走去車子那裡＋開車＋上下車＋停好走過去，要比直接走過去快。
      const walkAfter = routeBetween(grid, drop, goal)?.length ?? Infinity
      const minutes = (walk.length + walkAfter) / HALF_GRID_STEPS_PER_MINUTE + ride.length / (HALF_GRID_STEPS_PER_MINUTE * RIDE_SPEED[vehicle.kind]) + BOARDING_MINUTES * 2
      if (minutes >= resident.path.length / HALF_GRID_STEPS_PER_MINUTE * 0.85) return
    }
    resident.travel = { kind: vehicle.kind, stage: 'walk-to-ride', vehicleId: vehicle.id, dropAt: { ...drop } }
    resident.path = walk
    return
  }
  if (resident.role === 'police' || resident.role === 'firefighter') return
  // 下雨天不騎車；晚上回家也可以騎。
  if (isRainy(town.weather ?? 'sunny')) return
  const { occupied, available } = bikeAvailability(town.bikes!, rentableBikes(town), town.residents, resident.id)
  const plan = planBikeTrip(grid, road, resident.position, goal, resident.path.length, occupied, available)
  if (!plan) return
  resident.travel = plan.travel
  resident.path = plan.path
}

const vehicleName = (kind: Travel['kind']) => kind === 'fire-engine' ? '消防車' : '警車'

/**
 * 這一段走完了：走到車子旁邊，花一點時間上車（刷卡借車、打開車門坐進去），沿著路騎（開）到下車的地方；
 * 到了停好車、花一點時間下車（還車、關上車門），再走去目的地。回傳 true 表示還沒到目的地。
 */
function changeRide(town: TownSimulationState, resident: ResidentState, scene: MapScene, grid: WalkGrid, stop: RoutineStop, now: number): boolean {
  const travel = resident.travel!
  const vehicles = vehiclesOf(town)
  const bikes = town.bikes!
  const goal = resident.destination?.position
  const walkOn = () => {
    resident.travel = undefined
    const path = goal ? routeBetween(grid, resident.position, goal) : null
    resident.path = path ?? []
    if (resident.path.length) resident.currentAction = resident.destination?.kind === 'portal' ? '停好車，走過去' : getReady(mealOf(stop.action, now))
    return resident.path.length > 0
  }
  const road = roadGridOf(scene, grid)
  const vehicle = travel.vehicleId ? vehicles.find(({ id }) => id === travel.vehicleId) : undefined
  if (travel.stage === 'walk-to-ride') {
    if (travel.kind === 'bike') {
      // 走到站時可能已經變天，刷卡前再確認一次。
      if (isRainy(town.weather ?? 'sunny') || (rentableBikes(town)[travel.fromStation!] ?? 0) <= 0 || !routeBetween(road, resident.position, travel.dropAt)) return walkOn()
      resident.facing = bikeStation(travel.fromStation)?.side === 'south' ? 'down' : 'up'
      bikes[travel.fromStation!] -= 1
      town.bikes = { ...bikes }
      resident.travel = { ...travel, stage: 'boarding', until: now + BOARDING_MINUTES }
      resident.activity = 'waiting'
      resident.currentAction = `在${bikeStation(travel.fromStation)?.name ?? ''}租借站刷卡借車`
      return true
    }
    if (!vehicle || vehicle.driverId || !routeBetween(road, vehicle.position, travel.dropAt)) return walkOn()
    resident.travel = { ...travel, stage: 'boarding', until: now + BOARDING_MINUTES }
    resident.activity = 'waiting'
    resident.facing = 'up'
    resident.currentAction = `打開車門，坐進${vehicleName(travel.kind)}`
    return true
  }
  if (travel.stage === 'boarding') {
    if (now < (travel.until ?? now)) return true
    // 坐好了：車子從停的地方開出去。
    if (vehicle) {
      vehicle.driverId = resident.id
      resident.position = { ...vehicle.position }
    }
    const ride = routeBetween(road, resident.position, travel.dropAt)
    if (!ride) {
      if (vehicle) vehicle.driverId = null
      else if (travel.fromStation) town.bikes = { ...bikes, [travel.fromStation]: (bikes[travel.fromStation] ?? 0) + 1 }
      return walkOn()
    }
    resident.travel = { ...travel, stage: 'riding', until: undefined }
    resident.activity = 'walking'
    resident.path = ride
    // 出勤一趟（不算開回局裡）：跑幾趟就要給維修師保養。
    if (vehicle && (travel.dropAt.x !== vehicle.home.x || travel.dropAt.y !== vehicle.home.y)) vehicle.trips = (vehicle.trips ?? 0) + 1
    resident.currentAction = travel.kind === 'bike' ? `騎腳踏車去${bikeStation(travel.toStation)?.name ?? ''}`
      : vehicle && travel.dropAt.x === vehicle.home.x && travel.dropAt.y === vehicle.home.y ? `把${vehicleName(travel.kind)}開回局裡` : `開${vehicleName(travel.kind)}趕去現場`
    return ride.length > 0 || changeRide(town, resident, scene, grid, stop, now)
  }
  if (travel.stage === 'alighting') {
    if (now < (travel.until ?? now)) return true
    resident.activity = 'walking'
    return walkOn()
  }
  // 騎到了：停好車（腳踏車還到站裡，站滿了就換最近有空位的站）。
  if (travel.kind === 'bike' && (bikes[travel.toStation!] ?? 0) >= BIKE_DOCKS) {
    const { occupied } = bikeAvailability(bikes, rentableBikes(town), town.residents, resident.id)
    const other = goal && bikeDropFor(grid, road, resident.position, goal, occupied, travel.toStation)
    const ride = other && routeBetween(road, resident.position, other.dock)
    if (other && ride?.length) {
      resident.travel = { ...travel, toStation: other.id, dropAt: { ...other.dock } }
      resident.path = ride
      resident.currentAction = `${bikeStation(travel.toStation)?.name ?? ''}站停滿了，騎去${other.name}還車`
      return true
    }
  }
  leaveRide(town, resident)
  if (travel.kind === 'bike') resident.facing = bikeStation(travel.toStation)?.side === 'south' ? 'down' : 'up'
  // 開車的人從駕駛座車門下來，站在車子旁邊。
  if (vehicle) {
    resident.position = doorSideOf(grid, vehicle)
    resident.facing = 'up'
  }
  resident.travel = { ...travel, stage: 'alighting', until: now + BOARDING_MINUTES }
  resident.activity = 'waiting'
  resident.path = []
  resident.currentAction = travel.kind === 'bike' ? `把腳踏車推進${bikeStation(travel.toStation)?.name ?? ''}租借站的車柱` : `停好${vehicleName(travel.kind)}，下車關上車門`
  return true
}

/** 下車：腳踏車還到站裡（找不到空站就停在最近的站），警車、消防車停在原地。 */
function leaveRide(town: TownSimulationState, resident: ResidentState) {
  const travel = resident.travel
  if (!travel) return
  resident.travel = undefined
  // 刷卡借了車還沒騎走：還回原來的站。
  if (travel.stage === 'boarding' && travel.kind === 'bike' && travel.fromStation) {
    town.bikes = { ...(town.bikes ?? initialBikes()), [travel.fromStation]: (town.bikes?.[travel.fromStation] ?? 0) + 1 }
    return
  }
  if (travel.stage !== 'riding') return
  if (travel.kind === 'bike') {
    const bikes = { ...(town.bikes ?? initialBikes()) }
    const id = travel.toStation ?? travel.fromStation!
    bikes[id] = (bikes[id] ?? 0) + 1
    town.bikes = bikes
    maybeBreakBike(town, id, resident.id)
    return
  }
  const vehicle = town.vehicles?.find(({ id }) => id === travel.vehicleId)
  if (!vehicle) return
  vehicle.driverId = null
  vehicle.position = { ...resident.position }
  if (vehicle.position.x === vehicle.home.x && vehicle.position.y === vehicle.home.y) vehicle.facing = VEHICLE_HOMES[vehicle.id].facing
}

/** Pure state transition. Passing zero seconds pauses clock, travel and activities. */
/** 影集：記下今天有戲的事；晚上 10 點收成一集（最多留最近 30 集）。 */
function recordEpisode(state: TownSimulationState) {
  state.episodeNotes = noteEpisode(state)
  const record = closeEpisode(state)
  if (record) state.episodes = [...(state.episodes ?? []), record].slice(-30)
}

export function tickTownSimulation(state: TownSimulationState, project: MapProject, deltaSeconds: number): TownSimulationState {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || !Number.isFinite(state.minutesPerSecond) || state.minutesPerSecond <= 0) return state
  const available = state.remainderMinutes + deltaSeconds * state.minutesPerSecond
  if (!Number.isFinite(available)) return state
  const steps = Math.floor((available + 1e-9) / STEP_MINUTES)
  const next: TownSimulationState = {
    ...state,
    remainderMinutes: Number(Math.max(0, available - steps * STEP_MINUTES).toFixed(10)),
    residents: state.residents.map((resident) => ({ ...resident, position: { ...resident.position }, path: [...resident.path] })),
    // 車子在這一步裡會被開走、停好：複製一份，不改到上一個狀態。
    ...(state.vehicles && { vehicles: state.vehicles.map((vehicle) => ({ ...vehicle, position: { ...vehicle.position } })) }),
    ...(state.bikes && { bikes: { ...state.bikes } }),
  }
  const outdoorId = (project.scenes.find(({ kind }) => kind === 'outdoor') ?? project.scenes[0])?.id ?? ''
  for (let step = 0; step < steps; step += 1) {
    next.timeMinutes += STEP_MINUTES
    // 這一步裡看的都是原本的動作；撐傘、穿雨衣到最後再加上。
    for (const resident of next.residents) resident.currentAction = undress(resident.currentAction)
    updateWeather(next, outdoorId)
    if (next.interactionsEnabled) finishInteractions(next.residents, next.timeMinutes)
    checkMoveIn(next, project)
    advanceStory(next, project)
    for (const resident of next.residents) {
      const definition = definitionOf(resident.id)
      if (definition) advanceResident(resident, definition, project, next.timeMinutes, next)
    }
    serviceBoard(next, project)
    serviceIncidents(next, project, outdoorId)
    serviceRepairs(next, project, outdoorId, (sceneId) => {
      const scene = project.scenes.find(({ id }) => id === sceneId)
      return scene ? walkGrid(scene) : null
    })
    if (next.interactionsEnabled) {
      updateOutings(next, project, outdoorId)
      inviteFriends(next, project, outdoorId)
      const available = next.incidents?.some(event => event.kind === 'injury' && event.status !== 'resolved')
        ? next.residents.filter(resident => !awaitingRescue(next, resident.id)) : next.residents
      startInteractions(next, available, next.timeMinutes, outdoorId)
    }
    recordEpisode(next)
    dressForWeather(next, outdoorId)
  }
  return next
}
