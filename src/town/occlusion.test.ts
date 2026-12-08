import { describe, expect, it } from 'vitest'
import type { MapObject } from '../domain/mapProject'
import { frontOccluders, occludersOf, residentBox } from './occlusion'

const piece = (id: string, collision: MapObject['collision']): MapObject => ({
  id, assetId: 'town-tree', name: id, position: { x: 0, y: 0 }, layerId: 'objects', visible: true, locked: false, collision, rotation: 0, interaction: null,
})
const rects: Record<string, { x: number; y: number; width: number; height: number }> = {
  tree: { x: 100, y: 40, width: 60, height: 80 },
  bridge: { x: 80, y: 60, width: 120, height: 60 },
}

describe('居民走到東西後面時被擋住', () => {
  const occluders = occludersOf([piece('tree', [{ x: 0, y: 0, width: 1, height: 1 }]), piece('bridge', [])], (object) => rects[object.id])

  it('只有會擋路的東西算；橋、棧橋這種要踩上去的不算', () => {
    expect(occluders.map(({ id }) => id)).toEqual(['tree'])
    expect(occluders[0].base).toBe(120)
  })

  it('站在樹後面（腳比樹根靠上）被擋；站在樹前面、或離得遠，不被擋', () => {
    expect(frontOccluders(occluders, residentBox(130, 100, 36), 100).map(({ id }) => id)).toEqual(['tree'])
    expect(frontOccluders(occluders, residentBox(130, 130, 36), 130)).toEqual([])
    expect(frontOccluders(occluders, residentBox(300, 100, 36), 100)).toEqual([])
  })
})
