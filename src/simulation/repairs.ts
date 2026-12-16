import type { MapProject } from '../domain/mapProject'
import { BIKE_POSTS, BIKE_STATIONS } from '../domain/townProject'
import type { WalkGrid } from '../preview/navigation'
import { logJournal, type ImpulseStop } from './interactions'
import type { ResidentState, TownSimulationState } from './townSimulation'
import { doorSideOf, type Vehicle } from './vehicles'

/**
 * 交通工具維修：公共腳踏車還車時偶爾會壞掉（壞的車停在站裡、不能借），
 * 警車、消防車每出勤幾趟就要保養。維修師會走（或騎車）過去修，修好才能再用。
 * 鎮上沒有維修師的時候，車子不會壞。
 */
export interface RepairJob { kind: 'bike' | 'vehicle'; target: string }

/** 還車時這台車壞掉的機率。 */
export const BIKE_BREAK_CHANCE = 0.12
/** 警車、消防車出勤幾趟就要保養一次。 */
export const VEHICLE_SERVICE_TRIPS = 3
const BIKE_REPAIR_MINUTES = 25
const VEHICLE_SERVICE_MINUTES = 40
/** 派出去太久還沒修好（例如一直走不到），先放棄，等一下再派。 */
const GIVE_UP_MINUTES = 240

export const mechanicOf = (state: Pick<TownSimulationState, 'residents'>) => state.residents.find(({ role }) => role === 'mechanic')

/** 不用亂數種子、只看是誰在什麼時候還車：同一局重玩結果一樣，也不會打亂其他事情的亂數。 */
function chance(key: string): number {
  let hash = 2166136261
  for (let index = 0; index < key.length; index += 1) hash = Math.imul(hash ^ key.charCodeAt(index), 16777619)
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296
}

/** 剛還到 stationId 的那台腳踏車壞了嗎？壞了就記在那一站。 */
export function maybeBreakBike(state: TownSimulationState, stationId: string, riderId: string) {
  if (!mechanicOf(state) || chance(`${riderId}:${stationId}:${state.timeMinutes}`) >= BIKE_BREAK_CHANCE) return
  const broken = state.brokenBikes ?? {}
  const parked = state.bikes?.[stationId] ?? 0
  if ((broken[stationId] ?? 0) >= parked) return
  state.brokenBikes = { ...broken, [stationId]: (broken[stationId] ?? 0) + 1 }
}

/** 這一站能借的車（停著的減掉壞掉的）。 */
export const rentableBikes = (state: Pick<TownSimulationState, 'bikes' | 'brokenBikes'>): Record<string, number> =>
  Object.fromEntries(Object.entries(state.bikes ?? {}).map(([id, count]) => [id, Math.max(0, count - (state.brokenBikes?.[id] ?? 0))]))

const vehicleName = (vehicle: Vehicle) => vehicle.kind === 'fire-engine' ? '消防車' : '警車'
const needsService = (vehicle: Vehicle) => (vehicle.trips ?? 0) >= VEHICLE_SERVICE_TRIPS && !vehicle.driverId
  && vehicle.position.x === vehicle.home.x && vehicle.position.y === vehicle.home.y

/** 接下來要修什麼：先保養停在局裡、跑了好幾趟的警消車，再修壞最多台的租借站。 */
function nextJob(state: TownSimulationState): RepairJob | null {
  const vehicle = state.vehicles?.find(needsService)
  if (vehicle) return { kind: 'vehicle', target: vehicle.id }
  const station = BIKE_STATIONS
    .filter(({ id }) => (state.brokenBikes?.[id] ?? 0) > 0)
    .sort((left, right) => (state.brokenBikes![right.id] ?? 0) - (state.brokenBikes![left.id] ?? 0))[0]
  return station ? { kind: 'bike', target: station.id } : null
}

function jobStop(state: TownSimulationState, job: RepairJob, grid: WalkGrid, outdoorId: string): ImpulseStop | null {
  if (job.kind === 'vehicle') {
    const vehicle = state.vehicles?.find(({ id }) => id === job.target)
    if (!vehicle) return null
    return {
      sceneId: outdoorId, activity: 'working', action: `幫${vehicleName(vehicle)}做定期保養`, preferredActions: ['維修站'],
      durationMinutes: VEHICLE_SERVICE_MINUTES, keepAction: true, repair: job, standAt: doorSideOf(grid, vehicle), facing: 'up',
    }
  }
  const station = BIKE_STATIONS.find(({ id }) => id === job.target)
  if (!station) return null
  const count = state.brokenBikes?.[station.id] ?? 0
  return {
    sceneId: outdoorId, activity: 'working', action: `修理${station.name}站${count > 1 ? `的 ${count} 台` : '的'}故障腳踏車`, preferredActions: ['維修站'],
    durationMinutes: BIKE_REPAIR_MINUTES * Math.max(1, count), keepAction: true, repair: job,
    ...brokenBikeSpot(grid, station, state.bikes?.[station.id]),
  }
}

/** 站裡第 n 台車（由左數）停的車柱，離借還車點（dock）左右差幾格；和畫面上車柱的位置一致。 */
const POST_OFFSETS = BIKE_POSTS.map((ratio) => Math.floor((ratio - 0.5) * 110 / 12))

/**
 * 壞掉的車停在站裡最後幾個有車的車位（畫面上由左往右停，壞的排在最後）：維修師站到那台車旁邊修，不是站在路上。
 * 南邊的站：人在車子後面（上面）面朝下；北邊的站：人在車子前面的路上，面朝上。站不到就站在借還車的地方。
 */
export function brokenBikeSpot(grid: WalkGrid, station: (typeof BIKE_STATIONS)[number], parked = POST_OFFSETS.length): { standAt: { x: number; y: number }; facing: 'up' | 'down' } {
  const dx = POST_OFFSETS[Math.min(POST_OFFSETS.length, Math.max(1, parked)) - 1]
  const spots = station.side === 'south'
    ? [{ x: station.dock.x + dx, y: station.dock.y + 4 }]
    : [{ x: station.dock.x + dx, y: station.dock.y - 1 }, { x: station.dock.x + dx, y: station.dock.y }]
  const facing = station.side === 'south' ? 'down' : 'up'
  const spot = spots.find(({ x, y }) => grid.walkable[y]?.[x])
  return { standAt: spot ?? { ...station.dock }, facing }
}

const onJob = (mechanic: ResidentState, job: RepairJob) => mechanic.impulse?.repair?.kind === job.kind && mechanic.impulse.repair.target === job.target

function finish(state: TownSimulationState, mechanic: ResidentState, job: RepairJob) {
  if (job.kind === 'vehicle') {
    const vehicle = state.vehicles?.find(({ id }) => id === job.target)
    if (vehicle) vehicle.trips = 0
    if (vehicle) logJournal(state, [mechanic.id], `${mechanic.name}幫${vehicleName(vehicle)}換了機油、檢查煞車，保養好了`, 'service', `repair-${job.target}-${state.timeMinutes}`)
    return
  }
  const station = BIKE_STATIONS.find(({ id }) => id === job.target)
  const count = state.brokenBikes?.[job.target] ?? 0
  state.brokenBikes = { ...state.brokenBikes, [job.target]: 0 }
  if (station && count > 0) logJournal(state, [mechanic.id], `${mechanic.name}把${station.name}站${count > 1 ? `的 ${count} 台` : ''}故障腳踏車修好了，又可以借了`, 'service', `repair-${job.target}-${state.timeMinutes}`)
}

/**
 * 每一步看一次：維修師正在修的事做完了沒（行程結束、而且真的動手修過才算），
 * 有空的話（白天、沒在聊天、沒在處理別的急事）就派下一件。
 */
export function serviceRepairs(state: TownSimulationState, project: MapProject, outdoorId: string, gridOf: (sceneId: string) => WalkGrid | null) {
  const mechanic = mechanicOf(state)
  if (!mechanic) return
  const current = state.repairJob
  if (current) {
    if (onJob(mechanic, current.job)) {
      if (!current.working && mechanic.activity === 'working' && mechanic.sceneId === outdoorId) state.repairJob = { ...current, working: true }
      else if (state.timeMinutes - current.startedAt > GIVE_UP_MINUTES) {
        mechanic.impulse = null
        state.repairJob = undefined
      }
      return
    }
    if (current.working) finish(state, mechanic, current.job)
    state.repairJob = undefined
    return
  }
  // 快天黑了就不出門修，明天再說（晚上九點大家回家睡覺）。
  if (state.timeMinutes % 1440 >= 20 * 60) return
  if (mechanic.phase !== 'day' || mechanic.interaction || mechanic.impulse?.incidentId !== undefined || mechanic.travel) return
  const job = nextJob(state)
  const grid = gridOf(outdoorId)
  const stop = job && grid && jobStop(state, job, grid, outdoorId)
  if (!job || !stop || !project.scenes.some(({ id }) => id === outdoorId)) return
  mechanic.impulse = stop
  mechanic.nextUp = null
  mechanic.destination = null
  mechanic.path = []
  mechanic.activity = 'waiting'
  mechanic.currentAction = job.kind === 'vehicle' ? `去${stop.action}` : `接到通知：${BIKE_STATIONS.find(({ id }) => id === job.target)?.name ?? ''}站有腳踏車壞了`
  mechanic.retryAtMinutes = state.timeMinutes
  state.repairJob = { job, startedAt: state.timeMinutes, working: false }
}

