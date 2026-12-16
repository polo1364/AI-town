import { describe, expect, it } from 'vitest'

import { assets, getAsset, getAssetSource, townSource } from './manifest'

it('小鎮地圖、居民及原有動作都使用繪本版素材', () => {
  const original = import.meta.glob(['./town/*.png', './town-walk/*.png', './town-ride/*.png', './town-pose/*.png'])
  const storybook = import.meta.glob<string>('./storybook/*.{png,webp}', { eager: true, import: 'default', query: '?url' })
  for (const path of Object.keys(original)) {
    const id = path.replace('./town-walk/npc-', './town-walk/walk-').split('/').pop()!.replace(/\.png$/, '')
    const expected = storybook[`./storybook/${id}.webp`] ?? storybook[`./storybook/${id}.png`]
    expect(expected, path).toBeTruthy()
    expect(townSource(id), path).toBe(expected)
  }
})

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

describe('town outdoor prop display scale', () => {
  it('keeps the existing IDs and categories with the round-three scale frames', () => {
    const expected: Record<string, { category: string; width: number; height: number }> = {
      'town-tree': { category: 'decor', width: 129, height: 161 },
      'town-shrub': { category: 'decor', width: 49, height: 31 },
      'town-flowerbed': { category: 'decor', width: 74, height: 24 },
      'town-bench': { category: 'furniture', width: 36, height: 21 },
      'town-fountain': { category: 'decor', width: 76, height: 64 },
      'town-fence': { category: 'decor', width: 65, height: 23 },
      'town-market-stall': { category: 'furniture', width: 59, height: 74 },
      'town-street-lamp': { category: 'decor', width: 23, height: 85 },
      'town-mailbox': { category: 'decor', width: 13, height: 27 },
      'town-signpost': { category: 'decor', width: 19, height: 51 },
      'town-crates': { category: 'decor', width: 27, height: 26 },
      'town-garden-bed': { category: 'decor', width: 53, height: 28 },
      'town-patio-table': { category: 'furniture', width: 46, height: 65 },
    }

    for (const [id, dimensions] of Object.entries(expected)) {
      const asset = getAsset(id)
      expect(asset.category).toBe(dimensions.category)
      expect(asset.visualSizeByRotation?.[0]).toEqual({ width: dimensions.width, height: dimensions.height })
    }
  })

  it('uses smooth rendering only for town assets while legacy packs remain pixel rendered', () => {
    expect(getAsset('town-tree').rendering).toBe('smooth')
    expect(getAsset('town-water').rendering).toBe('smooth')
    expect(getAsset('town-bridge').rendering).toBe('smooth')
    expect(getAsset('town-bridge').visualSizeByRotation?.[0]).toEqual({ width: 192, height: 72 })
    expect(getAsset('town-bridge').defaultCollision).toEqual([])
    expect(getAsset('cafe-chair').rendering).toBe('pixel')
    expect(getAsset('missing-legacy-asset').rendering).toBe('pixel')
  })
})


describe('town interior furniture display scale', () => {
  it('keeps the interior IDs and categories at their registered physical display bounds', () => {
    const expected: Record<string, { category: string; width: number; height: number }> = {
      'town-bed': { category: 'furniture', width: 61, height: 65 },
      'town-kitchen': { category: 'furniture', width: 97, height: 51 },
      'town-dining-table': { category: 'furniture', width: 61, height: 49 },
      'town-stool': { category: 'furniture', width: 28, height: 32 },
      'town-flower-workbench': { category: 'furniture', width: 60, height: 53 },
      'town-grocery-shelf': { category: 'furniture', width: 65, height: 95 },
      'town-reading-desk': { category: 'furniture', width: 52, height: 47 },
      'town-bookcase': { category: 'furniture', width: 55, height: 96 },
      'town-couch': { category: 'furniture', width: 76, height: 43 },
      'town-easel': { category: 'furniture', width: 40, height: 85 },
      'town-coffee-counter': { category: 'furniture', width: 231, height: 56 },
      'town-coffee-machine': { category: 'furniture', width: 17, height: 29 },
      'town-pastry-case': { category: 'furniture', width: 40, height: 50 },
      'town-sideboard': { category: 'furniture', width: 57, height: 48 },
      'town-cafe-chair': { category: 'furniture', width: 24, height: 46 },
      'town-window': { category: 'decor', width: 44, height: 51 },
      'town-rug': { category: 'decor', width: 72, height: 50 },
      'town-round-rug': { category: 'decor', width: 85, height: 85 },
      'town-pendant': { category: 'decor', width: 24, height: 38 },
      'town-wall-art': { category: 'decor', width: 36, height: 38 },
      'town-room-plant': { category: 'decor', width: 34, height: 42 },
    }

    for (const [id, dimensions] of Object.entries(expected)) {
      const asset = getAsset(id)
      expect(asset.category).toBe(dimensions.category)
      expect(asset.visualSizeByRotation?.[0] ?? {
        width: asset.sizeInHalfGrid.width * 12,
        height: asset.sizeInHalfGrid.height * 12,
      }).toEqual({ width: dimensions.width, height: dimensions.height })
    }
  })
})
