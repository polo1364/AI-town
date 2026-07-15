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

const key = ({ x, y }: HalfGridPoint) => `${x},${y}`

export function buildWalkGrid(
  scene: MapScene,
  manifest: readonly AssetDefinition[],
): WalkGrid {
  const width = scene.width * 2
  const height = scene.height * 2
  const walkable = Array.from({ length: height }, () => Array<boolean>(width).fill(true))
  const assetsById = new Map(manifest.map((asset) => [asset.id, asset]))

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

export function findPath(grid: WalkGrid, start: HalfGridPoint, goal: HalfGridPoint): PathResult {
  const inBounds = ({ x, y }: HalfGridPoint) => x >= 0 && y >= 0 && x < grid.width && y < grid.height
  if (!inBounds(start) || !inBounds(goal) || !grid.walkable[start.y]?.[start.x] || !grid.walkable[goal.y]?.[goal.x]) {
    return { path: null, visited: [] }
  }

  const queue: HalfGridPoint[] = [{ ...start }]
  const visited: HalfGridPoint[] = [{ ...start }]
  const previous = new Map<string, HalfGridPoint | null>([[key(start), null]])
  const directions = [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index]
    if (current.x === goal.x && current.y === goal.y) {
      const path: HalfGridPoint[] = []
      let cursor: HalfGridPoint | null = current
      while (cursor) {
        path.push(cursor)
        cursor = previous.get(key(cursor)) ?? null
      }
      return { path: path.reverse(), visited }
    }
    for (const direction of directions) {
      const next = { x: current.x + direction.x, y: current.y + direction.y }
      if (!inBounds(next) || !grid.walkable[next.y][next.x] || previous.has(key(next))) continue
      previous.set(key(next), current)
      queue.push(next)
      visited.push(next)
    }
  }
  return { path: null, visited }
}
