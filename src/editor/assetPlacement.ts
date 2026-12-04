import { assets, type AssetDefinition } from '../assets/manifest'
import type { HalfGridPoint, MapScene } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
import { buildWalkGrid, findPath } from '../preview/navigation'

/** Preserve the preferred position when usable, otherwise find space inside this scene. */
export function findAssetPlacement(scene: MapScene, definition: AssetDefinition, preferred: HalfGridPoint, reachableFrom?: HalfGridPoint): HalfGridPoint | null {
  const bounds = rotatedBounds(definition.sizeInHalfGrid.width, definition.sizeInHalfGrid.height, definition.anchor, 0)
  const minX = Math.max(-bounds.x, definition.category === 'interaction' ? 1 : 0)
  const minY = -bounds.y
  const maxX = Math.min(scene.width * 2 - 1, scene.width * 2 - bounds.x - bounds.width)
  const maxY = Math.min(scene.height * 2 - 1, scene.height * 2 - bounds.y - bounds.height)
  if (maxX < minX || maxY < minY) return null
  const grid = buildWalkGrid(scene, assets)
  const free = (point: HalfGridPoint) => {
    if (point.x < minX || point.x > maxX || point.y < minY || point.y > maxY) return false
    if (definition.category === 'portal' && (!grid.walkable[point.y]?.[point.x]
      || scene.spawnPoints.some(({ position }) => position.x === point.x && position.y === point.y)
      || scene.portals.some(({ position }) => position.x === point.x && position.y === point.y))) return false
    for (let y = point.y + bounds.y; y < point.y + bounds.y + bounds.height; y += 1) {
      for (let x = point.x + bounds.x; x < point.x + bounds.x + bounds.width; x += 1) {
        if (!grid.walkable[y][x]) return false
        if (scene.spawnPoints.some(({ position }) => position.x === x && position.y === y)
          || scene.portals.some(({ position }) => position.x === x && position.y === y)) return false
      }
    }
    return (definition.category !== 'interaction' || grid.walkable[point.y]?.[point.x - 1] === true)
      && (!reachableFrom || findPath(grid, reachableFrom, point).path !== null)
  }
  if (free(preferred)) return preferred
  for (let y = minY; y <= maxY; y += 1) for (let x = minX; x <= maxX; x += 1) {
    const point = { x, y }
    if (free(point)) return point
  }
  return null
}
