import { describe, expect, it } from 'vitest'

import { getAsset, type AssetDefinition } from '../assets/manifest'
import type { CardinalRotation } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
import { objectVisualBounds } from './objectVisualBounds'

describe('proportional furniture rendering', () => {
  const bookshelf: AssetDefinition = {
    ...getAsset('cafe-bookshelf'),
    visualSizeByRotation: {
      0: { width: 84, height: 156 },
      90: { width: 60, height: 156 },
      180: { width: 84, height: 156 },
      270: { width: 60, height: 156 },
    },
  }

  it('keeps a tall bookshelf upright at every direction instead of flattening it to the footprint', () => {
    for (const rotation of [0, 90, 180, 270] satisfies CardinalRotation[]) {
      const bounds = objectVisualBounds(bookshelf, rotation)
      expect(bounds.height).toBe(13)
      expect(bounds.width).toBe(rotation === 0 || rotation === 180 ? 7 : 5)
    }
    expect(objectVisualBounds(bookshelf, 90)).toEqual({ x: -9, y: -6, width: 5, height: 13 })
  })

  it('anchors the sprite bottom center to the original rotation geometry', () => {
    for (const rotation of [0, 90, 180, 270] satisfies CardinalRotation[]) {
      const footprint = rotatedBounds(7, 13, { x: 0, y: 0 }, rotation)
      const visual = objectVisualBounds(bookshelf, rotation)
      expect(visual.y + visual.height).toBe(footprint.y + footprint.height)
      expect(visual.x + visual.width / 2).toBe(footprint.x + footprint.width / 2)
    }
    expect(bookshelf.sizeInHalfGrid).toEqual({ width: 7, height: 13 })
    expect(bookshelf.anchor).toEqual({ x: 0, y: 0 })
  })

  it('retains legacy rendering when an asset has no visual-size override', () => {
    const legacy = { ...bookshelf, visualSizeByRotation: undefined }
    expect(objectVisualBounds(legacy, 90)).toEqual({ x: -13, y: 0, width: 13, height: 7 })
    expect(objectVisualBounds(getAsset('missing-workshop-item'), 90)).toEqual({ x: -2, y: 0, width: 2, height: 2 })
  })

  it('also preserves non-directional lamps, plants, rugs and outdoor furniture proportions', () => {
    for (const id of ['cafe-pendant-light', 'cafe-wall-light', 'cafe-plant', 'cafe-rug', 'table']) {
      const asset = getAsset(id)
      for (const rotation of [0, 90, 180, 270] satisfies CardinalRotation[]) {
        const visual = objectVisualBounds(asset, rotation)
        expect(visual.width).toBe(asset.sizeInHalfGrid.width)
        expect(visual.height).toBe(asset.sizeInHalfGrid.height)
      }
    }
  })

  it('extends only the room artwork to cover existing entrance furniture, preserving the saved footprint', () => {
    const shell = getAsset('cafe-room-shell')
    expect(shell.sizeInHalfGrid).toEqual({ width: 64, height: 43 })
    expect(objectVisualBounds(shell, 0)).toEqual({ x: 0, y: 0, width: 64, height: 48 })
  })
})
