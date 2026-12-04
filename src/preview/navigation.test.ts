import { describe, expect, it } from 'vitest'

import type { AssetDefinition } from '../assets/manifest'
import type { MapScene } from '../domain/mapProject'
import { buildWalkGrid, findPath } from './navigation'

const manifest: AssetDefinition[] = [{
  id: 'wall', name: 'Wall', category: 'building', src: '', kind: 'asset',
  rendering: 'pixel',
  sizeInHalfGrid: { width: 2, height: 2 }, anchor: { x: 0, y: 0 },
  defaultCollision: [{ x: 0, y: 0, width: 2, height: 2 }],
}]

const scene = (collision: MapScene['objects'][number]['collision'] = []): MapScene => ({
  id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 2, height: 2,
  tileLayers: [], spawnPoints: [], portals: [],
  objects: [{
    id: 'wall-1', assetId: 'wall', name: 'Wall', position: { x: 1, y: 1 },
    layerId: 'objects', visible: true, locked: false, collision, interaction: null, rotation: 0,
  }],
})

describe('navigation', () => {
  it('rasterizes asset collision defaults on the half-grid walk grid', () => {
    const grid = buildWalkGrid(scene(), manifest)
    expect(grid).toMatchObject({ width: 4, height: 4 })
    expect(grid.walkable[1][1]).toBe(false)
    expect(grid.walkable[2][2]).toBe(false)
    expect(grid.walkable[0][0]).toBe(true)
  })

  it('uses a per-object collision override instead of the asset default', () => {
    const grid = buildWalkGrid(scene([{ x: 0, y: 0, width: 1, height: 1 }]), manifest)
    expect(grid.walkable[1][1]).toBe(false)
    expect(grid.walkable[2][2]).toBe(true)
  })

  it('rasterizes collision rectangles from the asset anchored origin', () => {
    const anchored = [{ ...manifest[0], anchor: { x: 1, y: 1 } }]
    const grid = buildWalkGrid(scene(), anchored)
    expect(grid.walkable[0][0]).toBe(false)
    expect(grid.walkable[2][2]).toBe(true)
  })

  it('rotates a horizontal collision into vertical blocked cells', () => {
    const rotatedManifest = [{
      ...manifest[0],
      sizeInHalfGrid: { width: 4, height: 2 },
      anchor: { x: 2, y: 2 },
      defaultCollision: [{ x: 0, y: 1, width: 4, height: 1 }],
    }]
    const rotatedScene = scene()
    rotatedScene.width = 3
    rotatedScene.height = 3
    rotatedScene.objects[0].position = { x: 2, y: 2 }
    rotatedScene.objects[0].rotation = 90

    const grid = buildWalkGrid(rotatedScene, rotatedManifest)

    expect([0, 1, 2, 3].map((y) => grid.walkable[y][2])).toEqual([false, false, false, false])
    expect(grid.walkable[2][1]).toBe(true)
    expect(grid.walkable[2][3]).toBe(true)
  })

  it('finds a deterministic shortest four-direction path and reports visited cells', () => {
    const grid = {
      width: 3, height: 3,
      walkable: [[true, false, true], [true, true, true], [true, true, true]],
    }
    const result = findPath(grid, { x: 0, y: 0 }, { x: 2, y: 0 })
    expect(result.path).toEqual([
      { x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 },
      { x: 2, y: 1 }, { x: 2, y: 0 },
    ])
    expect(result.visited).toContainEqual({ x: 2, y: 0 })
  })

  it('returns no path for blocked or out-of-bounds endpoints', () => {
    const grid = { width: 2, height: 1, walkable: [[true, false]] }
    expect(findPath(grid, { x: 0, y: 0 }, { x: 1, y: 0 }).path).toBeNull()
    expect(findPath(grid, { x: -1, y: 0 }, { x: 0, y: 0 })).toEqual({ path: null, visited: [] })
  })
})
