import { describe, expect, it } from 'vitest'
import { assets, townSource } from '../assets/manifest'
import { buildWalkGrid } from '../preview/navigation'
import { createTownProject, eastActivities, leisureSpots } from '../domain/townProject'
import { allResidentDefinitions } from '../simulation/residents'
import { actionPoseFor, poseAtlasOf, poseSpotKey, poseSpotsOf } from './actionPoses'
import { armFits, leisureFor, reelGrip, seatedArm, trackStride, type LeisureKind } from './leisureMotion'

const scene = createTownProject('leisure').scenes[0]
const spots = poseSpotsOf(scene.objects, () => ({ x: 0, y: 0, width: 24, height: 24 }))
const locations: Record<LeisureKind, string[]> = {
  fish: ['lake-pier', 'lake-rock-fishing', 'river-fishing-spot'],
  hike: ['summit-lookout', 'summit-bench'],
  picnic: ['picnic-a', 'picnic-b'],
  shop: ['street-craft', 'street-snack', 'street-produce', 'street-flowers'],
  stroll: ['lake-bench-west', 'lake-bench-south'],
  row: ['lake-boat-rental'],
  sing: ['arts-sing-157', 'arts-sing-167'],
  cinema: ['arts-cinema-152', 'arts-cinema-166'],
  snack: ['arts-snack-152', 'arts-snack-168'],
  flowers: ['arts-flowers-159', 'arts-flowers-168'],
  sprint: ['arts-sprint-159', 'arts-sprint-170'],
}

describe('resident leisure', () => {
  it('兩條跑道整個折返週期都在可走範圍內，跑完回到起點', () => {
    const grid = buildWalkGrid(scene, assets)
    for (const id of locations.sprint) {
      const point = scene.objects.find(object => object.id === id)!.interaction!.standAt
      for (let frame = 0; frame <= 360; frame++) {
        const stride = trackStride(frame / 30)
        expect(grid.walkable[point.y][point.x + Math.round(stride.x / 12)]).toBe(true)
        expect(stride.frame).toBeGreaterThanOrEqual(0)
        expect(stride.frame).toBeLessThan(4)
      }
    }
    expect(trackStride(12).x).toBeCloseTo(0)
  })

  it('uses the stroll animation for the fog detour', () => {
    expect(leisureFor({ activity: 'visiting', currentAction: '霧太濃看不到風景，在湖邊散散步', path: [] }, null)).toBe('stroll')
  })

  it('has the seated and standing artwork for founders, newcomers and service residents', () => {
    for (const { id } of allResidentDefinitions) {
      expect(poseAtlasOf(id), id).toBeTruthy()
      expect(townSource(`walk-${id}`), id).toBeTruthy()
      expect(armFits[id], id).toBeDefined()
    }
  })

  it('keeps the winding hand on the crank and clear of the casting hand through a full turn', () => {
    for (const angle of [-2.95, -2.2, -1.55]) {
      for (let step = 0; step < 360; step++) {
        const { rx, ry, hx, hy } = reelGrip(80, 150, angle, step * Math.PI / 180)
        expect(Math.hypot(hx - rx, hy - ry)).toBeCloseTo(8)
        expect(Math.hypot(hx - 80, hy - 150)).toBeGreaterThan(21.99)
      }
    }
  })

  it('keeps the wrist clear of the elbow while lifting food, drinking and waving', () => {
    for (const { id } of allResidentDefinitions) {
      let minimum = Infinity
      for (let step = 0; step <= 100; step++) {
        const progress = step / 100
        const poses = [
          seatedArm(armFits[id], true, true, progress, 0, 0),
          seatedArm(armFits[id], true, false, progress, 0, 0),
        ]
        for (const picnic of [true, false]) {
          for (const sway of [-1, 0, 1]) poses.push(seatedArm(armFits[id], picnic, false, 0, progress, sway))
        }
        for (const { handX, handY, elbowX, elbowY } of poses) {
          minimum = Math.min(minimum, Math.hypot(handX - elbowX, handY - elbowY))
        }
      }
      // 掌心半徑約 9，前臂半寬約 8，另留 3 像素給袖口。
      expect(minimum, id).toBeGreaterThanOrEqual(20)
    }
  })

  for (const { id, action } of [...leisureSpots, ...eastActivities]) {
    it(`recognizes ${id} at each destination and releases the sprite when interrupted`, () => {
      for (const key of locations[id]) {
        const interaction = scene.objects.find(object => object.id === key)!.interaction!
        const spot = spots.get(poseSpotKey(interaction.standAt))
        for (const currentAction of [action, interaction.action]) {
          const resident = { currentAction, activity: 'visiting' as const, path: [] }
          const pose = actionPoseFor(resident, spot)
          expect(leisureFor(resident, pose), currentAction).toBe(id)
          expect(leisureFor({ ...resident, activity: 'chatting' }, pose)).toBeNull()
          expect(leisureFor({ ...resident, activity: 'waiting' }, pose)).toBeNull()
          expect(leisureFor({ ...resident, path: [interaction.standAt] }, pose)).toBeNull()
        }
      }
    })
  }
})
