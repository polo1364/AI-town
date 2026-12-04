import type { HalfGridPoint } from '../domain/mapProject'

type TileValues = Record<string, string | undefined>
type TerrainPatch = { before: TileValues; after: TileValues }

const tileKey = ({ x, y }: HalfGridPoint) => `${x},${y}`

export function snapToHalfGrid(pixel: number, gridSize: number): number {
  return Math.round(pixel / (gridSize / 2))
}

export function brushTileKeys(points: readonly HalfGridPoint[]): string[] {
  return [...new Set(points.map(tileKey))]
}

export function rectangleTileKeys(start: HalfGridPoint, end: HalfGridPoint): string[] {
  const left = Math.min(start.x, end.x)
  const right = Math.max(start.x, end.x)
  const top = Math.min(start.y, end.y)
  const bottom = Math.max(start.y, end.y)
  const keys: string[] = []
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) keys.push(`${x},${y}`)
  }
  return keys
}

export function paintTerrain(
  tiles: Readonly<Record<string, string>>,
  keys: readonly string[],
  assetId: string,
): TerrainPatch {
  const before: TileValues = {}
  const after: TileValues = {}
  for (const key of new Set(keys)) {
    if (tiles[key] === assetId) continue
    before[key] = tiles[key]
    after[key] = assetId
  }
  return { before, after }
}

export function eraseTerrain(
  tiles: Readonly<Record<string, string>>,
  keys: readonly string[],
): TerrainPatch {
  const before: TileValues = {}
  const after: TileValues = {}
  for (const key of new Set(keys)) {
    if (tiles[key] === undefined) continue
    before[key] = tiles[key]
    after[key] = undefined
  }
  return { before, after }
}

export function floodFillTerrain(
  tiles: Readonly<Record<string, string>>,
  start: HalfGridPoint,
  assetId: string,
  width: number,
  height: number,
): TerrainPatch {
  if (start.x < 0 || start.y < 0 || start.x >= width || start.y >= height) {
    return { before: {}, after: {} }
  }
  const target = tiles[tileKey(start)]
  if (target === assetId) return { before: {}, after: {} }

  const keys: string[] = []
  const queue = [start]
  const visited = new Set<string>()
  while (queue.length > 0) {
    const point = queue.shift()!
    const key = tileKey(point)
    if (visited.has(key)) continue
    visited.add(key)
    if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) continue
    if (tiles[key] !== target) continue
    keys.push(key)
    queue.push(
      { x: point.x - 1, y: point.y },
      { x: point.x + 1, y: point.y },
      { x: point.x, y: point.y - 1 },
      { x: point.x, y: point.y + 1 },
    )
  }
  return paintTerrain(tiles, keys, assetId)
}
