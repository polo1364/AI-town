import type { AssetDefinition } from '../assets/manifest'
import type { HalfGridPoint, MapScene } from '../domain/mapProject'
import { rotateCollisionRect } from '../domain/rotation'

export interface WalkGrid {
  width: number
  height: number
  walkable: boolean[][]
}

export interface PathResult {
  path: HalfGridPoint[] | null
  visited: HalfGridPoint[]
}

/** 室內牆面的地形。 */
export const WALL_TILE = 'town-room-wall'

export function buildWalkGrid(
  scene: MapScene,
  manifest: readonly AssetDefinition[],
): WalkGrid {
  const width = scene.width * 2
  const height = scene.height * 2
  const walkable = Array.from({ length: height }, () => Array<boolean>(width).fill(true))
  const assetsById = new Map(manifest.map((asset) => [asset.id, asset]))
  // 室內的牆面（地圖上方那幾排）不能走：一格牆是 2×2 個半格。
  for (const layer of scene.tileLayers) {
    for (const [key, tile] of Object.entries(layer.tiles)) {
      if (tile !== WALL_TILE) continue
      const [x, y] = key.split(',').map(Number)
      for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 2; dx += 1) {
        if (walkable[y * 2 + dy]?.[x * 2 + dx] !== undefined) walkable[y * 2 + dy][x * 2 + dx] = false
      }
    }
  }

  for (const object of scene.objects) {
    const asset = assetsById.get(object.assetId)
    const collisions = object.collision.length > 0 ? object.collision : (asset?.defaultCollision ?? [])
    for (const collision of collisions) {
      const rotated = rotateCollisionRect(collision, asset?.anchor ?? { x: 0, y: 0 }, object.rotation)
      for (let y = object.position.y + rotated.y; y < object.position.y + rotated.y + rotated.height; y += 1) {
        for (let x = object.position.x + rotated.x; x < object.position.x + rotated.x + rotated.width; x += 1) {
          if (x >= 0 && y >= 0 && x < width && y < height) walkable[y][x] = false
        }
      }
    }
  }
  return { width, height, walkable }
}

/** 每張格線算一次的查表：攤平的可走格，以及「哪些格子互相走得到」的區塊編號。格線建好後不會再改。 */
interface GridIndex { open: Uint8Array; region: Int32Array }
const gridIndexes = new WeakMap<WalkGrid, GridIndex>()

function gridIndex(grid: WalkGrid): GridIndex {
  const cached = gridIndexes.get(grid)
  if (cached) return cached
  const { width, height } = grid
  const open = new Uint8Array(width * height)
  for (let y = 0; y < height; y += 1) {
    const row = grid.walkable[y]
    for (let x = 0; x < width; x += 1) if (row?.[x]) open[y * width + x] = 1
  }
  const region = new Int32Array(width * height).fill(-1)
  const queue = new Int32Array(width * height)
  let regions = 0
  for (let origin = 0; origin < open.length; origin += 1) {
    if (!open[origin] || region[origin] >= 0) continue
    let tail = 0
    queue[tail++] = origin
    region[origin] = regions
    for (let head = 0; head < tail; head += 1) {
      const current = queue[head]
      const x = current % width
      if (current >= width && open[current - width] && region[current - width] < 0) { region[current - width] = regions; queue[tail++] = current - width }
      if (x > 0 && open[current - 1] && region[current - 1] < 0) { region[current - 1] = regions; queue[tail++] = current - 1 }
      if (x < width - 1 && open[current + 1] && region[current + 1] < 0) { region[current + 1] = regions; queue[tail++] = current + 1 }
      if (current + width < open.length && open[current + width] && region[current + width] < 0) { region[current + width] = regions; queue[tail++] = current + width }
    }
    regions += 1
  }
  const index = { open, region }
  gridIndexes.set(grid, index)
  return index
}

const inGrid = (grid: WalkGrid, { x, y }: HalfGridPoint) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < grid.width && y < grid.height

/** 兩個點都能站、而且彼此走得到（不用真的找路，查表就知道）。 */
export function isReachable(grid: WalkGrid, start: HalfGridPoint, goal: HalfGridPoint): boolean {
  if (!inGrid(grid, start) || !inGrid(grid, goal)) return false
  const { region } = gridIndex(grid)
  const from = region[start.y * grid.width + start.x]
  return from >= 0 && from === region[goal.y * grid.width + goal.x]
}

/**
 * 廣度優先找最短路。探索順序固定是上、左、右、下，所以同一張圖永遠得到同一條路。
 * 走不到的目標先查表就能知道，不必把整張圖掃一遍；visited 只有在真的被讀取時才整理出來。
 */
export function findPath(grid: WalkGrid, start: HalfGridPoint, goal: HalfGridPoint): PathResult {
  if (!inGrid(grid, start) || !inGrid(grid, goal)) return { path: null, visited: [] }
  const { width } = grid
  const { open, region } = gridIndex(grid)
  const startIndex = start.y * width + start.x
  const goalIndex = goal.y * width + goal.x
  if (!open[startIndex] || !open[goalIndex]) return { path: null, visited: [] }

  const reachable = region[startIndex] === region[goalIndex]
  const point = (index: number): HalfGridPoint => ({ x: index % width, y: Math.floor(index / width) })
  // 從起點往外擴散；target 為 -1 時掃完整個走得到的區塊。
  const search = (target: number) => {
    const previous = new Int32Array(open.length).fill(-2)
    const queue = new Int32Array(open.length)
    let tail = 0
    queue[tail++] = startIndex
    previous[startIndex] = -1
    for (let head = 0; head < tail; head += 1) {
      const current = queue[head]
      if (current === target) return { previous, queue, tail, found: true }
      const x = current % width
      if (current >= width && open[current - width] && previous[current - width] === -2) { previous[current - width] = current; queue[tail++] = current - width }
      if (x > 0 && open[current - 1] && previous[current - 1] === -2) { previous[current - 1] = current; queue[tail++] = current - 1 }
      if (x < width - 1 && open[current + 1] && previous[current + 1] === -2) { previous[current + 1] = current; queue[tail++] = current + 1 }
      if (current + width < open.length && open[current + width] && previous[current + width] === -2) { previous[current + width] = current; queue[tail++] = current + width }
    }
    return { previous, queue, tail, found: false }
  }
  const pointsOf = (queue: Int32Array, tail: number) => Array.from(queue.subarray(0, tail), point)

  if (!reachable) {
    let visited: HalfGridPoint[] | null = null
    return { path: null, get visited() { if (!visited) { const flood = search(-1); visited = pointsOf(flood.queue, flood.tail) } return visited } }
  }
  const result = search(goalIndex)
  const path: HalfGridPoint[] = []
  for (let cursor = goalIndex; cursor >= 0; cursor = result.previous[cursor]) path.push(point(cursor))
  path.reverse()
  let visited: HalfGridPoint[] | null = null
  return { path, get visited() { visited ??= pointsOf(result.queue, result.tail); return visited } }
}
