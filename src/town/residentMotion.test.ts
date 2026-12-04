import { describe, expect, it } from 'vitest'
import type { WalkGrid } from '../preview/navigation'
import type { ResidentState } from '../simulation/townSimulation'
import { createTownSimulation, tickTownSimulation } from '../simulation/townSimulation'
import { createTownProject } from '../domain/townProject'
import { advanceResidentPose, idleFrameCrop, IDLE_WALK_FRAME, sampleResidentMotion, sampleResidentRoute, walkFrameCrop, type ResidentMotionClock } from './residentMotion'

const resident = (overrides: Partial<ResidentState> = {}): ResidentState => ({
  id: 'lin', name: '小琳', role: 'coffee', spriteId: 'npc-lin', homeSceneId: 'home-river',
  sceneId: 'town-square', position: { x: 2, y: 2 }, activity: 'walking', currentAction: '走路',
  targetSceneId: 'cafe-interior', facing: 'down', routineIndex: 0, phase: 'day',
  path: [{ x: 3, y: 2 }, { x: 3, y: 3 }, { x: 3, y: 4 }], destination: null,
  activityUntil: 480, retryAtMinutes: 480, movementCredit: 0,
  interaction: null, speech: null, impulse: null, socialCooldownUntil: 480, plan: null, seekingId: null, nextUp: null,
  ...overrides,
})
const clock: ResidentMotionClock = { timeMinutes: 480, remainderMinutes: 0, minutesPerSecond: 2, speed: 1, running: true, sampledAt: 1000 }
const grid = (): WalkGrid => ({ width: 6, height: 6, walkable: Array.from({ length: 6 }, () => Array<boolean>(6).fill(true)) })

describe('resident route presentation', () => {
  it('starts actual simulation residents without retroactively jumping half a cell', () => {
    const project = createTownProject()
    let simulation = createTownSimulation(project)
    let previous = sampleResidentRoute(simulation.residents[0], simulation.remainderMinutes).position
    const distances: number[] = []
    for (let tick = 0; tick < 20; tick += 1) {
      simulation = tickTownSimulation(simulation, project, 0.05)
      const current = sampleResidentRoute(simulation.residents[0], simulation.remainderMinutes).position
      distances.push((Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y)) * 12)
      previous = current
    }
    expect(distances.some((distance) => distance > 0)).toBe(true)
    // 2 minutes/sec × 2 half-grid steps/minute × 12 px × 50 ms.
    expect(Math.max(...distances)).toBeLessThanOrEqual(2.4 + 1e-8)
  })

  it('fills fractional motion between logical half-grid steps', () => {
    const sample = sampleResidentRoute(resident({ movementCredit: 0.5 }), 0.1)
    expect(sample.position).toEqual({ x: 2.7, y: 2 })
    expect(sample.facing).toBe('right')
    expect(sample.walking).toBe(true)
  })

  it('follows both legs of a turn instead of cutting diagonally across the corner', () => {
    const sample = sampleResidentRoute(resident({ movementCredit: 0.5 }), 0.1, 0.5)
    expect(sample.position.x).toBe(3)
    expect(sample.position.y).toBeCloseTo(2.7)
    expect(sample.facing).toBe('down')
  })

  it('faces each of the four travel directions before the next logical position update', () => {
    for (const [next, facing] of [
      [{ x: 1, y: 2 }, 'left'], [{ x: 3, y: 2 }, 'right'],
      [{ x: 2, y: 1 }, 'up'], [{ x: 2, y: 3 }, 'down'],
    ] as const) expect(sampleResidentRoute(resident({ path: [next] }), 0.1).facing).toBe(facing)
  })

  it('never animates through blocked cells, missing cells, or a nonadjacent route jump', () => {
    const blocked = grid()
    blocked.walkable[2][3] = false
    for (const sample of [
      sampleResidentRoute(resident(), 0.2, 0.2, blocked),
      sampleResidentRoute(resident({ path: [{ x: 4, y: 2 }] }), 0.2),
      sampleResidentRoute(resident({ path: [{ x: 3, y: 3 }] }), 0.2),
      sampleResidentRoute(resident({ position: { x: 5, y: 2 }, path: [{ x: 6, y: 2 }] }), 0.2, 0, grid()),
    ]) expect(sample.walking).toBe(false)
    expect(sampleResidentRoute(resident(), 0.2, 0.2, blocked).position).toEqual({ x: 2, y: 2 })
  })

  it('stops at the final route point and does not extrapolate across a portal', () => {
    expect(sampleResidentRoute(resident(), 10)).toEqual({ position: { x: 3, y: 4 }, facing: 'down', walking: false })
    expect(sampleResidentRoute(resident({ activity: 'waiting', path: [] }), 10).position).toEqual({ x: 2, y: 2 })
  })

  it('scales walking speed and caps speculation after a background or delayed frame', () => {
    expect(sampleResidentMotion(resident(), clock, 1050).position.x).toBeCloseTo(2.2)
    expect(sampleResidentMotion(resident(), { ...clock, speed: 4 }, 1050).position.x).toBeCloseTo(2.8)
    expect(sampleResidentMotion(resident(), clock, 90000)).toEqual(sampleResidentMotion(resident(), clock, 1050))
  })

  it('preserves foot position and the exact animation frame when paused or editing', () => {
    const first = advanceResidentPose(null, sampleResidentRoute(resident(), 0), 'town-square', true, 24)
    const walking = advanceResidentPose(first, sampleResidentRoute(resident(), 0.4), 'town-square', true, 24)
    const paused = advanceResidentPose(walking, sampleResidentRoute(resident(), 0.8), 'town-square', false, 24)
    expect(paused.position).toEqual(walking.position)
    expect(paused.frame).toBe(walking.frame)
    expect(paused.distance).toBe(walking.distance)
    expect(paused.walking).toBe(true)
    expect(paused).toBe(walking)
  })

  it('advances all four gait frames by traveled distance, not wall-clock time', () => {
    let pose = advanceResidentPose(null, sampleResidentRoute(resident(), 0), 'town-square', true, 24)
    const frames = []
    for (let step = 1; step <= 8; step += 1) {
      const position = { x: 2 + step * 0.5, y: 2 }
      pose = advanceResidentPose(pose, { position, facing: 'right', walking: true }, 'town-square', true, 24)
      frames.push(pose.frame)
    }
    expect(frames).toEqual([1, 2, 3, 0, 1, 2, 3, 0])
    const samePosition = advanceResidentPose(pose, pose, 'town-square', true, 24)
    expect(samePosition.frame).toBe(pose.frame)
    const stopped = advanceResidentPose(pose, { ...pose, facing: 'up', walking: false }, 'town-square', true, 24)
    expect(stopped.frame).toBe(IDLE_WALK_FRAME)
    expect(stopped.facing).toBe('up')
  })

  it('holds an interrupted fractional stride until the resumed or slower clock catches up', () => {
    const first = advanceResidentPose(null, sampleResidentMotion(resident(), clock, 1000), 'town-square', true, 24)
    const ahead = advanceResidentPose(first, sampleResidentMotion(resident(), { ...clock, speed: 4 }, 1050), 'town-square', true, 24)
    const paused = advanceResidentPose(ahead, sampleResidentMotion(resident(), { ...clock, running: false }, 9000), 'town-square', false, 24)
    const catchingUp = advanceResidentPose(paused, sampleResidentMotion(resident(), clock, 1050), 'town-square', true, 24)
    expect(catchingUp.position).toEqual(ahead.position)
    expect(catchingUp.frame).toBe(ahead.frame)
    expect(catchingUp.distance).toBe(ahead.distance)
    const resumed = advanceResidentPose(catchingUp, { position: { x: 2.9, y: 2 }, facing: 'right', walking: true, sampleMinutes: 480.45 }, 'town-square', true, 24)
    expect(resumed.position.x).toBeGreaterThan(catchingUp.position.x)
  })

  it('resets the presentation at a new scene spawn without sweeping through other objects', () => {
    const previous = advanceResidentPose(null, sampleResidentRoute(resident(), 0.2), 'town-square', true, 24)
    const destination = { position: { x: 20, y: 30 }, facing: 'up' as const, walking: false }
    const entered = advanceResidentPose(previous, destination, 'cafe-interior', true, 48)
    expect(entered.position).toEqual(destination.position)
    expect(entered.distance).toBe(0)
    expect(entered.frame).toBe(IDLE_WALK_FRAME)
  })

  it('crops the correct row and frame at both native atlas resolutions', () => {
    expect(walkFrameCrop('left', 2, 384, 576)).toEqual({ x: 192, y: 144, width: 96, height: 144 })
    const rows = { down: 0, left: 1, right: 2, up: 3 } as const
    for (const [facing, row] of Object.entries(rows) as [keyof typeof rows, number][]) {
      for (let frame = 0; frame < 4; frame += 1) {
        expect(walkFrameCrop(facing, frame, 768, 1152)).toEqual({
          x: frame * 192, y: row * 288, width: 192, height: 288,
        })
      }
    }
  })

  it('uses a separate neutral standing column for all four idle orientations', () => {
    for (const [facing, column] of [['down', 0], ['left', 1], ['right', 2], ['up', 3]] as const) {
      expect(idleFrameCrop(facing, 384, 144)).toEqual({ x: column * 96, y: 0, width: 96, height: 144 })
      expect(idleFrameCrop(facing, 768, 288)).toEqual({ x: column * 192, y: 0, width: 192, height: 288 })
      for (const activity of ['waiting', 'working', 'resting', 'visiting'] as const) {
        const stopped = sampleResidentRoute(resident({ activity, path: [], facing }), 0.2)
        expect(stopped).toEqual({ position: { x: 2, y: 2 }, facing, walking: false })
      }
    }
  })
})
