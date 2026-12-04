import { describe, expect, it } from 'vitest'
import { getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import type { MapObject } from '../domain/mapProject'
import { createTownProject } from '../domain/townProject'
import {
  bobberPosition, buildAmbientEmitters, doorAperture, easeDoor, fountainDrop, isFishingAction, isSteamingAction,
  smokePuff, stepDoorProgress, windSway,
} from './ambientMotion'

const visualOf = (object: MapObject) => {
  const visual = objectVisualBounds(getAsset(object.assetId), object.rotation)
  return { x: (object.position.x + visual.x) * 12, y: (object.position.y + visual.y) * 12, width: visual.width * 12, height: visual.height * 12 }
}

describe('ambient motion', () => {
  const project = createTownProject()
  const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')!

  it('finds the fountain, chimneys, lamps, butterflies, trees and river glints in the town', () => {
    const emitters = buildAmbientEmitters(outdoor, visualOf)
    expect(emitters.fountains).toHaveLength(1)
    expect(emitters.chimneys.map(({ sceneId }) => sceneId).sort()).toEqual(['cafe-interior', 'home-hill', 'home-pine', 'home-river'])
    expect(emitters.lamps.length).toBeGreaterThan(3)
    expect(emitters.trees.length).toBeGreaterThan(5)
    expect(emitters.flowers.length).toBeGreaterThan(0)
    expect(emitters.flowers.length).toBeLessThanOrEqual(8)
    expect(emitters.glints.length).toBeGreaterThan(10)
    for (const glint of emitters.glints) expect(emitters.water.has(`${Math.floor(glint.x / 24 - 0.2 - glint.seed * 2 + 1e-9)},${Math.floor(glint.y / 24)}`)).toBe(true)
  })

  it('sways trees gently, in a wave across the town, anchored at the trunk', () => {
    const samples = Array.from({ length: 400 }, (_, index) => windSway(500, index * 0.25, 0.035))
    expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(0.035)
    expect(Math.max(...samples)).toBeGreaterThan(0.01)
    expect(Math.min(...samples)).toBeLessThan(-0.01)
    expect(windSway(100, 10, 0.035)).not.toBeCloseTo(windSway(900, 10, 0.035), 4)
  })

  it('lets smoke rise and fade, and fountain drops fall back into the basins', () => {
    for (let second = 0; second < 12; second += 0.37) {
      const puff = smokePuff(2, 7, second, 0.3)
      expect(puff.dy).toBeLessThanOrEqual(0)
      expect(puff.alpha).toBeGreaterThanOrEqual(0)
      expect(puff.alpha).toBeLessThanOrEqual(0.42)
      for (let index = 0; index < 18; index += 1) {
        const drop = fountainDrop(index, 18, second)
        expect(drop.x).toBeGreaterThan(0.2)
        expect(drop.x).toBeLessThan(0.8)
        expect(drop.y).toBeGreaterThan(0)
        expect(drop.y).toBeLessThan(0.8)
      }
    }
  })

  it('opens and closes doors smoothly over about half a second', () => {
    let progress = 0
    for (let frame = 0; frame < 10; frame += 1) progress = stepDoorProgress(progress, true, 16)
    expect(progress).toBeGreaterThan(0.3)
    expect(progress).toBeLessThan(0.4)
    expect(stepDoorProgress(progress, true, 1000)).toBe(1)
    expect(stepDoorProgress(0.2, false, 1000)).toBe(0)
    expect(easeDoor(0)).toBe(0)
    expect(easeDoor(1)).toBe(1)
    expect(easeDoor(0.5)).toBeCloseTo(0.5)
  })

  it('finds the door leaf by comparing the open and closed pictures', () => {
    const width = 20
    const height = 30
    const closed = new Uint8ClampedArray(width * height * 4).fill(200)
    const opened = closed.slice()
    for (let y = 5; y < 28; y += 1) for (let x = 6; x < 14; x += 1) opened.set([30, 40, 50, 255], (y * width + x) * 4)
    expect(doorAperture(closed, opened, width, height)).toEqual({ x: 6, y: 5, width: 8, height: 23 })
    expect(doorAperture(closed, closed.slice(), width, height)).toBeNull()
    expect(doorAperture(closed, new Uint8ClampedArray(width * height * 4), width, height)).toBeNull()
  })

  it('puts the fishing float in the river in front of the angler and steams hot drinks', () => {
    const emitters = buildAmbientEmitters(outdoor, visualOf)
    const spot = outdoor.objects.find(({ id }) => id === 'river-fishing-spot')!
    const bobber = bobberPosition({ position: spot.interaction!.standAt, facing: 'left' }, emitters.water)
    expect(bobber).not.toBeNull()
    expect(emitters.water.has(`${Math.floor(bobber!.x / 24)},${Math.floor(bobber!.y / 24)}`)).toBe(true)
    expect(bobber!.x).toBeLessThan(spot.interaction!.standAt.x * 12)
    expect(bobberPosition({ position: { x: 4, y: 4 }, facing: 'up' }, emitters.water)).toBeNull()
    expect(isFishingAction('在溪邊釣魚')).toBe(true)
    expect(isSteamingAction('小麥咖啡館沖泡咖啡')).toBe(true)
    expect(isSteamingAction('整理書架')).toBe(false)
  })
})
