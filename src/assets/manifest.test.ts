import { describe, expect, it } from 'vitest'

import { assets, getAsset, getAssetSource } from './manifest'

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

  it('provides generated sources for all four directions on asymmetric furniture', () => {
    const directionalIds = [
      'cafe-counter',
      'cafe-display-case',
      'cafe-machine',
      'cafe-sofa',
      'cafe-bookshelf',
      'cafe-cabinet',
      'cafe-square-table',
      'cafe-chair',
    ]

    for (const id of directionalIds) {
      expect(Object.keys(getAsset(id).directionalSources ?? {}).sort()).toEqual(['0', '180', '270', '90'])
    }

    const registeredDirectionalIds = assets
      .filter((asset) => asset.directionalSources !== undefined)
      .map((asset) => asset.id)
      .sort()

    expect(registeredDirectionalIds).toEqual([...directionalIds].sort())
    for (const asset of assets.filter((asset) => !directionalIds.includes(asset.id))) {
      expect(asset.directionalSources).toBeUndefined()
    }
  })

  it('keeps symmetric assets on their base source', () => {
    const roundTable = getAsset('cafe-round-table')

    expect(roundTable.directionalSources).toBeUndefined()
    expect(getAssetSource(roundTable, 90)).toBe(roundTable.src)
  })

  it('resolves the requested generated direction source', () => {
    expect(getAssetSource(getAsset('cafe-counter'), 90)).toContain('cafe-counter-90')
  })
})
