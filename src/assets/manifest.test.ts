import { describe, expect, it } from 'vitest'

import { assets, getAsset } from './manifest'

describe('cafe asset pack', () => {
  it('registers a complete original cafe pack with usable geometry', () => {
    const cafeIds = assets.map(({ id }) => id).filter((id) => id.startsWith('cafe-'))

    expect(cafeIds.length).toBeGreaterThanOrEqual(15)
    for (const id of [...cafeIds, 'wood-floor', 'warm-wall']) {
      const asset = getAsset(id)
      expect(asset.kind).toBe('asset')
      expect(asset.src).toMatch(/\.(png|webp)$/)
      expect(asset.sizeInHalfGrid.width).toBeGreaterThan(0)
      expect(asset.sizeInHalfGrid.height).toBeGreaterThan(0)
    }
  })
})
