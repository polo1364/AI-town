import { describe, expect, it } from 'vitest'
import { getAsset } from '../assets/manifest'
import { createEmptyProject } from '../domain/mapProject'
import { createTownProject } from '../domain/townProject'
import { rotatedBounds } from '../domain/rotation'
import { findAssetPlacement } from './assetPlacement'

describe('asset placement inside populated scenes', () => {
  it('finds a valid position when the old object-count offset exceeds town width', () => {
    const scene = createTownProject().scenes[0]
    const asset = getAsset('town-stool')
    const preferred = { x: 2 + (scene.objects.length + scene.spawnPoints.length + scene.portals.length + 1) * 2, y: 6 }
    expect(preferred.x).toBeGreaterThan(scene.width * 2)
    const point = findAssetPlacement(scene, asset, preferred)!
    expect(point).not.toBeNull()
    expect(point.x + asset.sizeInHalfGrid.width).toBeLessThanOrEqual(scene.width * 2)
    expect(point.y + asset.sizeInHalfGrid.height).toBeLessThanOrEqual(scene.height * 2)
  })

  it('honors building entrance anchors and preserves usable preferred positions', () => {
    const scene = createEmptyProject('Empty').scenes[0]
    const house = getAsset('town-cafe')
    const point = findAssetPlacement(scene, house, { x: 2, y: 6 })!
    const bounds = rotatedBounds(house.sizeInHalfGrid.width, house.sizeInHalfGrid.height, house.anchor, 0)
    expect(point.x + bounds.x).toBeGreaterThanOrEqual(0)
    expect(point.y + bounds.y).toBeGreaterThanOrEqual(0)
    expect(findAssetPlacement(scene, getAsset('table'), { x: 12, y: 6 })).toEqual({ x: 12, y: 6 })
  })

  it('rejects an oversized asset without creating an invalid object', () => {
    const scene = createEmptyProject('Small').scenes[0]
    expect(findAssetPlacement(scene, getAsset('cafe-room-shell'), { x: 2, y: 6 })).toBeNull()
  })

  it('keeps a building entrance inside the grid even when its footprint fits at the bottom edge', () => {
    const scene = createEmptyProject('Edge').scenes[0]
    const point = findAssetPlacement(scene, getAsset('town-cafe'), { x: 8, y: scene.height * 2 })!
    expect(point.y).toBeLessThan(scene.height * 2)
  })

  it('does not place a building entrance on an existing collision below its footprint', () => {
    const scene = createTownProject().scenes[0]
    const point = findAssetPlacement(scene, getAsset('town-cafe'), { x: 16, y: 12 })!
    // The original cafe collider starts at y=12; a second house must not use it as its door.
    expect(point).not.toEqual({ x: 16, y: 12 })
  })
})
