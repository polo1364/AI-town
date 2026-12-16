import type { HalfGridPoint, MapScene } from '../domain/mapProject'
import { BIKE_DOCKS, BIKE_STATIONS, BIKES_AT_START, type BikeStation } from '../domain/townProject'
import { findPath, type WalkGrid } from '../preview/navigation'
import type { ResidentRole } from './residents'

/**
 * 交通工具：公共腳踏車（租借站借、還）、警車、消防車。只在小鎮街上騎、開，而且只走在路上。
 *
 * 一趟有交通工具的路分三段：走到車子那裡 → 騎（開）到離目的地最近的站或路邊 → 走到目的地。
 * 目的地（resident.destination）從頭到尾不變；這裡只換「現在這一段」的路線。
 */
export type RideKind = 'bike' | 'police-car' | 'fire-engine'

/** 騎車、開車比走路快幾倍。 */
/** 走路的速度：每分鐘走幾個半格（模擬、畫面、擦身而過打招呼的機率都照這個）。 */
export const HALF_GRID_STEPS_PER_MINUTE = 3
export const RIDE_SPEED: Readonly<Record<RideKind, number>> = { bike: 2.5, 'police-car': 4, 'fire-engine': 3.5 }

export interface Travel {
  kind: RideKind
  /**
   * 'walk-to-ride'：走去借車或上車；'boarding'：在車旁刷卡借車、打開車門坐進去；
   * 'riding'：騎在車上（開在車上）；'alighting'：停好車、下車（還車）。下完車就沒有 travel 了。
   */
  stage: 'walk-to-ride' | 'boarding' | 'riding' | 'alighting'
  /** 上車、下車要到這個時間（模擬分鐘）才弄好。 */
  until?: number
  /** 腳踏車：要去借車的站／要還車的站；警消：車子的編號。 */
  fromStation?: string
  toStation?: string
  vehicleId?: string
  /** 騎到哪裡下車（還車的站、或現場旁邊的路邊）。 */
  dropAt: HalfGridPoint
}

/** 警車、消防車：平常停在局門口，出勤時開到現場，回來再停好。 */
export interface Vehicle {
  id: 'police-car' | 'fire-engine'
  kind: RideKind
  role: ResidentRole
  /** 停車位（上車、下車的地方，在路上）。 */
  home: HalfGridPoint
  /** 現在停在哪裡；有人開著的時候跟著駕駛走。 */
  position: HalfGridPoint
  facing: 'left' | 'right'
  driverId: string | null
  /** 上次保養以後出勤了幾趟。 */
  trips?: number
}

/** 停車位在局旁邊的空地（apron），車子可以從路上開進來停好；人站在停車位上車。 */
export const VEHICLE_HOMES: Readonly<Record<Vehicle['id'], { role: ResidentRole; home: HalfGridPoint; facing: 'left' | 'right'; apron: { x: number; y: number; width: number; height: number } }>> = {
  'police-car': { role: 'police', home: { x: 136, y: 109 }, facing: 'left', apron: { x: 134, y: 103, width: 6, height: 9 } },
  'fire-engine': { role: 'firefighter', home: { x: 134, y: 127 }, facing: 'left', apron: { x: 131, y: 122, width: 9, height: 9 } },
}

export const initialVehicles = (): Vehicle[] => (Object.entries(VEHICLE_HOMES) as Array<[Vehicle['id'], (typeof VEHICLE_HOMES)[Vehicle['id']]]>)
  .map(([id, { role, home, facing }]): Vehicle => ({ id, kind: id, role, home: { ...home }, position: { ...home }, facing, driverId: null }))
export const initialBikes = (): Record<string, number> => Object.fromEntries(BIKE_STATIONS.map(({ id }) => [id, BIKES_AT_START]))

/** 路程短於這麼多格就直接走路。 */
export const BIKE_MIN_WALK = 30
export const EMERGENCY_MIN_WALK = 16
/** 上車、下車各花幾分鐘（刷卡借車、打開車門坐進去；停好車、關上車門）。 */
export const BOARDING_MINUTES = 1
/** 借車、還車、上下車要花的力氣（折算成走幾格）：差不多的距離不值得騎車。 */
const RIDE_OVERHEAD = 4

// ---------- 路網 ----------

/** 能騎車、開車的格子：鋪好的路、橋，以及警消局旁停車的空地。 */
const roadGrids = new WeakMap<WalkGrid, WalkGrid>()
export function roadGridOf(scene: MapScene, grid: WalkGrid): WalkGrid {
  let road = roadGrids.get(grid)
  if (road) return road
  const tiles = scene.tileLayers[0]?.tiles ?? {}
  const walkable = grid.walkable.map((row, y) => row.map((open, x) => {
    if (!open) return false
    const tile = tiles[`${Math.floor(x / 2)},${Math.floor(y / 2)}`]
    if (tile === 'town-path' || tile === 'town-water') return true
    return Object.values(VEHICLE_HOMES).some(({ apron }) => x >= apron.x && x < apron.x + apron.width && y >= apron.y && y < apron.y + apron.height)
  }))
  road = { width: grid.width, height: grid.height, walkable }
  roadGrids.set(grid, road)
  return road
}

/** 從一點出發，走到每一格要幾步（走不到是 -1）。 */
export function distancesFrom(grid: WalkGrid, start: HalfGridPoint): Int32Array {
  const distances = new Int32Array(grid.width * grid.height).fill(-1)
  if (!grid.walkable[start.y]?.[start.x]) return distances
  const queue = new Int32Array(grid.width * grid.height)
  let head = 0, tail = 0
  const first = start.y * grid.width + start.x
  distances[first] = 0
  queue[tail++] = first
  while (head < tail) {
    const index = queue[head++]
    const x = index % grid.width, y = (index - x) / grid.width
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= grid.width || ny >= grid.height || !grid.walkable[ny][nx]) continue
      const next = ny * grid.width + nx
      if (distances[next] !== -1) continue
      distances[next] = distances[index] + 1
      queue[tail++] = next
    }
  }
  return distances
}
const at = (grid: WalkGrid, distances: Int32Array, point: HalfGridPoint) => distances[point.y * grid.width + point.x] ?? -1

/** 各站之間騎車要幾格（每張路網算一次）。 */
const stationTables = new WeakMap<WalkGrid, Map<string, Int32Array>>()
function stationDistances(road: WalkGrid): Map<string, Int32Array> {
  let table = stationTables.get(road)
  if (!table) {
    table = new Map(BIKE_STATIONS.map((station) => [station.id, distancesFrom(road, station.dock)]))
    stationTables.set(road, table)
  }
  return table
}

/** 離 goal 走路最近的路邊（車子停這裡，下車走過去）。 */
export function curbNear(grid: WalkGrid, road: WalkGrid, goal: HalfGridPoint): HalfGridPoint | null {
  const distances = distancesFrom(grid, goal)
  let best: HalfGridPoint | null = null
  let bestDistance = Infinity
  for (let y = 0; y < road.height; y += 1) for (let x = 0; x < road.width; x += 1) {
    if (!road.walkable[y][x]) continue
    const distance = distances[y * grid.width + x]
    if (distance >= 0 && distance < bestDistance) { bestDistance = distance; best = { x, y } }
  }
  return best
}

/**
 * 車門旁邊：警車、消防車畫在停車那一格上面，人要站在車子靠鏡頭這一側的駕駛座車門外，
 * 走過去開門上車、下車後也從這裡走開，不會站到車頂上。站不到就退而求其次，最後才是車子那一格。
 */
export function doorSideOf(grid: WalkGrid, vehicle: Pick<Vehicle, 'position' | 'facing'>): HalfGridPoint {
  const { x, y } = vehicle.position
  // 車子是斜斜朝車頭那一側開的 3/4 視角：靠鏡頭那一面的車門在車身中間偏車尾，所以往車尾那邊站一格。
  const back = vehicle.facing === 'left' ? 1 : -1
  const spots = [[back, 1], [0, 1], [-back, 1], [back, 2], [0, 2], [back * 3, 0], [-back * 3, 0]]
  for (const [dx, dy] of spots) {
    const spot = { x: x + dx, y: y + dy }
    if (spot.x >= 0 && spot.y >= 0 && spot.x < grid.width && spot.y < grid.height && grid.walkable[spot.y][spot.x]) return spot
  }
  return { ...vehicle.position }
}

// ---------- 規劃 ----------

/** 從 start 到 goal 的路線（不含起點，和居民的 path 一樣）；走不到是 null。 */
export const routeBetween = (grid: WalkGrid, start: HalfGridPoint, goal: HalfGridPoint): HalfGridPoint[] | null => findPath(grid, start, goal).path?.slice(1) ?? null

export interface TravelPlan { travel: Travel; path: HalfGridPoint[] }

/** 行程本身就是預約。刷卡後車已扣掉，但出發前要留原車位供取消時歸還。 */
export function bikeAvailability(
  bikes: Readonly<Record<string, number>>, rentable: Readonly<Record<string, number>>,
  residents: readonly { id: string; travel?: Travel }[], exceptId?: string,
) {
  const occupied = { ...bikes }
  const available = { ...rentable }
  for (const { id, travel } of residents) {
    if (id === exceptId || travel?.kind !== 'bike' || travel.stage === 'alighting') continue
    const { fromStation: from, toStation: to, stage } = travel
    if (from && stage === 'walk-to-ride') available[from] = Math.max(0, (available[from] ?? 0) - 1)
    if (from && stage === 'boarding') occupied[from] = (occupied[from] ?? 0) + 1
    if (to) occupied[to] = (occupied[to] ?? 0) + 1
  }
  return { occupied, available }
}

/**
 * 路程夠遠、天氣好的話：找一組「借車站 → 還車站」，算起來比直接走路省很多時間才騎。
 * 借車站要有車、還車站要有空位。
 */
export function planBikeTrip(
  grid: WalkGrid, road: WalkGrid, start: HalfGridPoint, goal: HalfGridPoint, walkLength: number, bikes: Readonly<Record<string, number>>,
  /** 能借的車（壞掉的不算）；沒給就是停著的都能借。 */
  rentable: Readonly<Record<string, number>> = bikes,
): TravelPlan | null {
  if (walkLength < BIKE_MIN_WALK) return null
  const fromStart = distancesFrom(grid, start)
  const fromGoal = distancesFrom(grid, goal)
  const table = stationDistances(road)
  let best: { cost: number; from: BikeStation; to: BikeStation } | null = null
  for (const from of BIKE_STATIONS) {
    if ((rentable[from.id] ?? 0) <= 0) continue
    const walkThere = at(grid, fromStart, from.dock)
    if (walkThere < 0) continue
    const rides = table.get(from.id)!
    for (const to of BIKE_STATIONS) {
      if (to.id === from.id || (bikes[to.id] ?? 0) >= BIKE_DOCKS) continue
      const ride = at(road, rides, to.dock)
      const walkAfter = at(grid, fromGoal, to.dock)
      if (ride < 0 || walkAfter < 0) continue
      const cost = walkThere + ride / RIDE_SPEED.bike + walkAfter + RIDE_OVERHEAD
      if (!best || cost < best.cost) best = { cost, from, to }
    }
  }
  if (!best || best.cost > walkLength * 0.85) return null
  const path = routeBetween(grid, start, best.from.dock)
  if (!path) return null
  return { travel: { kind: 'bike', stage: 'walk-to-ride', fromStation: best.from.id, toStation: best.to.id, dropAt: { ...best.to.dock } }, path }
}

/** 已經騎在腳踏車上、要改去別的地方：找一個還車站，騎過去還車再走（站要有空位）。 */
export function bikeDropFor(grid: WalkGrid, road: WalkGrid, position: HalfGridPoint, goal: HalfGridPoint, bikes: Readonly<Record<string, number>>, exceptId?: string): BikeStation | null {
  const fromHere = distancesFrom(road, position)
  const fromGoal = distancesFrom(grid, goal)
  let best: { cost: number; station: BikeStation } | null = null
  for (const station of BIKE_STATIONS) {
    if (station.id === exceptId || (bikes[station.id] ?? 0) >= BIKE_DOCKS) continue
    const ride = at(road, fromHere, station.dock)
    const walk = at(grid, fromGoal, station.dock)
    if (ride < 0 || walk < 0) continue
    const cost = ride / RIDE_SPEED.bike + walk
    if (!best || cost < best.cost) best = { cost, station }
  }
  return best?.station ?? null
}

export const bikeStation = (id: string | undefined) => BIKE_STATIONS.find((station) => station.id === id)
export const isRiding = (resident: { travel?: Travel }) => resident.travel?.stage === 'riding'
/** 這個人現在移動的速度是走路的幾倍。 */
export const rideSpeedOf = (resident: { travel?: Travel }) => resident.travel?.stage === 'riding' ? RIDE_SPEED[resident.travel.kind] : 1
