import { describe, expect, it } from 'vitest'
import type { MapObject } from '../domain/mapProject'
import { getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { createTownProject } from '../domain/townProject'
import { actionPoseFor, poseSpotKey, poseSpotsOf } from './actionPoses'
import { frontOccluders, occludersOf, residentBox, seatedBox } from './occlusion'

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

describe('坐在沙發上，腳不會踩在前面的茶几上', () => {
  const visual = (object: MapObject) => {
    const bounds = objectVisualBounds(getAsset(object.assetId), object.rotation)
    return { x: (object.position.x + bounds.x) * 12, y: (object.position.y + bounds.y) * 12, width: bounds.width * 12, height: bounds.height * 12 }
  }

  it('坐著的人腳垂在臀部下面三分之一個身高的地方', () => {
    expect(seatedBox(100, 200, 72)).toEqual({ footY: 224, box: { x: 76, y: 152, width: 48, height: 72 } })
  })

  it('每一張前面擺了茶几的沙發：坐下來以後茶几擋在腳前面，自己坐的沙發不算', () => {
    const project = createTownProject('sofa')
    let sofas = 0
    for (const scene of project.scenes) {
      const table = scene.objects.find(({ assetId }) => assetId === 'town-home-coffee-table')
      const sofa = scene.objects.find(({ assetId, interaction }) => assetId === 'town-couch' && interaction)
      if (!table || !sofa) continue
      sofas += 1
      const spot = poseSpotsOf(scene.objects, visual).get(poseSpotKey(sofa.interaction!.standAt))!
      const pose = actionPoseFor({ currentAction: sofa.interaction!.action, activity: 'visiting' }, spot)!
      expect(pose.kind, scene.id).toBe('sit')
      const { box, footY } = seatedBox(pose.x, pose.y, 72)
      const front = frontOccluders(occludersOf(scene.objects, visual), box, footY).map(({ id }) => id)
      expect(front, scene.id).toContain(table.id)
      expect(front, scene.id).not.toContain(sofa.id)
    }
    // 咖啡館、兩間獨棟的家、兩棟大樓的大廳和每一戶公寓。
    expect(sofas).toBeGreaterThan(20)
  })
})
