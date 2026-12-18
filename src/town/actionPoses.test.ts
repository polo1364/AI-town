import { describe, expect, it } from 'vitest'
import { getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { createTownProject } from '../domain/townProject'
import type { MapObject } from '../domain/mapProject'
import { actionPoseFor, poseAtlasOf, POSE_PIVOT, poseSpotKey, poseSpotsOf, rodTipAt, rodTipOf, tablewareFor, type PoseSpot } from './actionPoses'

const bounds = (object: MapObject) => {
  const visual = objectVisualBounds(getAsset(object.assetId), object.rotation)
  return { x: (object.position.x + visual.x) * 12, y: (object.position.y + visual.y) * 12, width: visual.width * 12, height: visual.height * 12 }
}
const spot = (assetId: string, action: string, facing: PoseSpot['facing'] = 'up'): PoseSpot =>
  ({ objectId: assetId, assetId, action, facing, bounds: { x: 100, y: 200, width: 60, height: 40 } })

describe('桌上的碗盤', () => {
  const project = createTownProject('tableware')
  const seatsOf = (sceneId: string) => {
    const scene = project.scenes.find(({ id }) => id === sceneId)!
    const spots = poseSpotsOf(scene.objects, bounds)
    return scene.objects.filter(({ assetId, interaction }) => assetId === 'town-home-chair-back' && interaction && /用餐|喝咖啡|麵包/.test(interaction.action))
      .map((chair) => spots.get(poseSpotKey(chair.interaction!.standAt))!)
  }

  it('每張餐桌、咖啡桌、麵包坊小圓桌前的椅子都找得到自己的桌子，碗盤擺在桌面上、這個人面前', () => {
    const sceneIds = ['cafe-interior', 'bakery-interior', 'fire-station', 'home-hill', 'home-river', 'home-pine', 'apartment-2f-a', 'apartment-b-2f-b']
    for (const sceneId of sceneIds) {
      const seats = seatsOf(sceneId)
      expect(seats.length, sceneId).toBeGreaterThan(0)
      for (const seat of seats) {
        expect(seat.table, `${sceneId} ${seat.objectId}`).toBeDefined()
        const eating = seat.action === '用餐' ? '吃晚餐' : seat.action
        const pose = actionPoseFor({ currentAction: eating, activity: 'visiting' }, seat)!
        const ware = tablewareFor(pose, eating)!
        expect(ware, `${sceneId} ${seat.objectId}`).not.toBeNull()
        const table = seat.table!.bounds
        // 整組碗盤在桌子範圍內，底落在桌面上（桌子圖的上半段），而且正對著這個人：頭擋住中間那段空隙，兩邊的碗盤露在肩膀外。
        expect(ware.x - ware.width / 2).toBeGreaterThanOrEqual(table.x)
        expect(ware.x + ware.width / 2).toBeLessThanOrEqual(table.x + table.width)
        expect(ware.y).toBeGreaterThan(table.y)
        expect(ware.y).toBeLessThan(table.y + table.height / 2)
        expect(Math.abs(ware.x - (seat.bounds.x + seat.bounds.width / 2)), `${sceneId} ${seat.objectId} 碗盤沒有正對著人`).toBeLessThanOrEqual(1)
      }
    }
  })

  it('坐在餐桌前不是在吃東西（例如坐著休息）就不擺碗盤；書桌前看書也不擺', () => {
    const [seat] = seatsOf('home-river')
    const pose = actionPoseFor({ currentAction: '休息', activity: 'resting' }, seat)!
    expect(tablewareFor(pose, '休息')).toBeNull()
    const scene = project.scenes.find(({ id }) => id === 'library-interior')!
    const spots = poseSpotsOf(scene.objects, bounds)
    const desk = scene.objects.find(({ assetId, interaction }) => assetId === 'town-home-chair-back' && interaction?.action === '閱讀')!
    const reading = spots.get(poseSpotKey(desk.interaction!.standAt))!
    expect(tablewareFor(actionPoseFor({ currentAction: '閱讀', activity: 'visiting' }, reading)!, '閱讀')).toBeNull()
  })
})

describe('action poses', () => {
  it('sits on benches, sofas and picnic blankets, sleeps in bed and fishes from crates, rocks and the pier', () => {
    expect(actionPoseFor({ currentAction: '在廣場休息', activity: 'visiting' }, spot('town-bench', '在廣場休息'))).toMatchObject({ kind: 'sit', mirror: false, x: 130, y: 200 + 40 * 0.62 })
    expect(actionPoseFor({ currentAction: '安靜休息', activity: 'resting' }, spot('town-couch', '安靜休息', 'right'))?.kind).toBe('sit')
    expect(actionPoseFor({ currentAction: '在鏡湖邊野餐', activity: 'visiting' }, spot('town-picnic', '在鏡湖邊野餐'))?.kind).toBe('sit')
    expect(actionPoseFor({ currentAction: '回家睡覺', activity: 'resting', phase: 'night' }, spot('town-bed', '休息', 'left'))).toMatchObject({ kind: 'sleep', x: 130, y: 200 + 40 * 0.41 })
    expect(actionPoseFor({ currentAction: '回家休息', activity: 'resting', phase: 'day' }, spot('town-bed', '休息'))?.kind).toBe('sleep')
    expect(actionPoseFor({ currentAction: '在溪邊釣魚', activity: 'working' }, spot('town-crates', '在溪邊釣魚', 'left'))).toMatchObject({ kind: 'fish', mirror: false })
    expect(actionPoseFor({ currentAction: '去鏡湖釣魚', activity: 'visiting' }, spot('town-boulder', '坐在湖邊岩石上釣魚', 'right'))).toMatchObject({ kind: 'fish', mirror: true })
    expect(actionPoseFor({ currentAction: '去鏡湖釣魚', activity: 'visiting' }, spot('town-pier', '在鏡湖棧橋上釣魚', 'down'))?.kind).toBe('fish')
    // 在山頂岩石上看風景：背對我們。
    expect(actionPoseFor({ currentAction: '爬松風山到山頂看風景', activity: 'visiting' }, spot('town-boulder', '坐在山頂岩石上看風景'))?.kind).toBe('sitBack')
  })

  it('stands while walking, chatting or waiting, and at places that are not seats', () => {
    const bench = spot('town-bench', '在廣場休息')
    for (const activity of ['walking', 'chatting', 'waiting']) expect(actionPoseFor({ currentAction: '在廣場休息', activity }, bench)).toBeNull()
    expect(actionPoseFor({ currentAction: '整理貨架', activity: 'working' }, undefined)).toBeNull()
    expect(actionPoseFor({ currentAction: '看看風景', activity: 'visiting' }, spot('town-crates', '在溪邊釣魚'))).toBeNull()
    // 在長椅旁做體能訓練、巡邏的人不會坐下來。
    expect(actionPoseFor({ currentAction: '在湖邊做體能訓練', activity: 'working' }, bench)).toBeNull()
    expect(actionPoseFor({ currentAction: '騎腳踏車沿街巡邏', activity: 'working' }, bench)).toBeNull()
  })

  it('has a pose sheet for every resident, and the fishing line starts at the tip of their rod', () => {
    for (const id of ['lin', 'yu', 'hai', 'mayor']) expect(poseAtlasOf(id)).toBeTruthy()
    const pose = actionPoseFor({ currentAction: '在溪邊釣魚', activity: 'working' }, spot('town-crates', '在溪邊釣魚', 'left'))!
    const tip = rodTipAt(pose, 'lin', 36)
    // 面朝左：竿尖在人的左上方。
    expect(tip.x).toBeLessThan(pose.x)
    expect(tip.y).toBeLessThan(pose.y - 36 * 0.3)
    expect(tip.x).toBeCloseTo(pose.x + (rodTipOf('lin').x - POSE_PIVOT.fish.x) / 192 * 24)
    // 面朝右時左右對調。
    const mirrored = rodTipAt({ ...pose, mirror: true }, 'lin', 36)
    expect(mirrored.x - pose.x).toBeCloseTo(pose.x - tip.x)
  })

  it('finds every bed, bench, sofa, picnic blanket and fishing spot in the town by where residents stand', () => {
    const project = createTownProject('poses')
    const spots = project.scenes.flatMap((scene) => [...poseSpotsOf(scene.objects, bounds).values()])
    const count = (assetId: string) => spots.filter((item) => item.assetId === assetId).length
    expect(count('town-bed')).toBeGreaterThan(10)
    expect(count('town-bench')).toBeGreaterThanOrEqual(4)
    expect(count('town-couch')).toBeGreaterThanOrEqual(2)
    expect(count('town-picnic')).toBe(5) // 西岸兩張、南岸兩處營位和野餐草地
    expect(count('town-pier')).toBe(1)
    expect(count('town-crates')).toBeGreaterThanOrEqual(1)
    const outside = project.scenes[0]
    const pier = outside.objects.find(({ assetId }) => assetId === 'town-pier')!
    expect(poseSpotsOf(outside.objects, bounds).get(poseSpotKey(pier.interaction!.standAt))?.objectId).toBe(pier.id)
  })
})
