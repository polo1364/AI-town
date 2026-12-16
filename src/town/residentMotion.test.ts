import { describe, expect, it } from 'vitest'
import { buildWalkGrid, type WalkGrid } from '../preview/navigation'
import { assets } from '../assets/manifest'
import type { ResidentState } from '../simulation/townSimulation'
import { createTownSimulation, tickTownSimulation } from '../simulation/townSimulation'
import { createTownProject, LAKE } from '../domain/townProject'
import { rowingSlots, rowingSpot } from './residentMotion'
import { trafficBox, trafficSpot } from './roadTraffic'
import { advanceResidentPose, crowdOffset, HALF_GRID_STEPS_PER_MINUTE, passingOffset, idleFrameCrop, IDLE_WALK_FRAME, sampleResidentMotion, sampleResidentRoute, steadyFacing, walkFrameCrop, type ResidentMotionClock, type ResidentPose } from './residentMotion'

const resident = (overrides: Partial<ResidentState> = {}): ResidentState => ({
  id: 'lin', name: '小霖', role: 'coffee', spriteId: 'npc-lin', homeSceneId: 'home-river',
  sceneId: 'town-square', position: { x: 2, y: 2 }, activity: 'walking', currentAction: '走路',
  targetSceneId: 'cafe-interior', facing: 'down', routineIndex: 0, phase: 'day',
  path: [{ x: 3, y: 2 }, { x: 3, y: 3 }, { x: 3, y: 4 }], destination: null,
  activityUntil: 480, retryAtMinutes: 480, movementCredit: 0,
  interaction: null, speech: null, impulse: null, socialCooldownUntil: 480, plan: null, seekingId: null, nextUp: null,
  ...overrides,
})
const clock: ResidentMotionClock = { timeMinutes: 480, remainderMinutes: 0, minutesPerSecond: 2, speed: 1, running: true, sampledAt: 1000 }

it('兩船錯時出發或補位，共用同一航道且整圈保持間距', () => {
  const visitors = ['le', 'hu', 'yu'].map(id => resident({ id, path: [], activity: 'visiting', currentAction: '划船遊鏡湖' }))
  expect([...rowingSlots(visitors)]).toEqual([['le', 0], ['hu', 1]])
  let minDistance = Infinity
  for (let frame = 0; frame < 4800; frame++) {
    const a = rowingSpot(0, frame * 1000 / 60, LAKE)
    const b = rowingSpot(1, frame * 1000 / 60, LAKE)
    minDistance = Math.min(minDistance, Math.hypot(a.x - b.x, a.y - b.y))
  }
  expect(minDistance).toBeGreaterThan(80)
})

it('廣場和西岸各自容納 22 人時，避開障礙且人物矩形不相交', () => {
  const grid = buildWalkGrid(createTownProject().scenes[0], assets)
  for (const anchor of [{ x: 46 * 12 + 6, y: 44 * 12 }, { x: 67 * 12 + 6, y: 111 * 12 }]) {
    const positions: typeof anchor[] = []
    for (let i = 0; i < 22; i++) {
      const spot = trafficSpot(anchor, 'person', positions.map(p => trafficBox(p, 'person')), grid)
      expect(grid.walkable[Math.round(spot.y / 12) - 1][Math.floor(spot.x / 12)]).toBe(true)
      expect(positions.every(p => Math.abs(p.x - spot.x) >= 24 || Math.abs(p.y - spot.y) >= 36)).toBe(true)
      positions.push(spot)
    }
  }
})
/** 一路往右走的路線（不轉彎），量走了多遠比較單純。 */
const straight = () => resident({ path: [{ x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }] })
const STEPS = HALF_GRID_STEPS_PER_MINUTE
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
    // 2 minutes/sec × half-grid steps/minute × 12 px × 50 ms.
    expect(Math.max(...distances)).toBeLessThanOrEqual(2 * STEPS * 12 * 0.05 + 1e-8)
  })

  it('fills fractional motion between logical half-grid steps', () => {
    const sample = sampleResidentRoute(resident({ movementCredit: 0.5 }), 0.1)
    expect(sample.position.x).toBeCloseTo(2 + 0.5 + 0.1 * STEPS)
    expect(sample.position.y).toBe(2)
    expect(sample.facing).toBe('right')
    expect(sample.walking).toBe(true)
  })

  it('follows both legs of a turn instead of cutting diagonally across the corner', () => {
    const sample = sampleResidentRoute(resident({ movementCredit: 0.5 }), 0.1, 0.5)
    expect(sample.position.x).toBe(3)
    expect(sample.position.y).toBeCloseTo(2 + 0.5 + 0.6 * STEPS - 1)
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
    // 50 ms × 2 分鐘/秒 = 0.1 分鐘；四倍速是 0.4 分鐘。
    expect(sampleResidentMotion(straight(), clock, 1050).position.x).toBeCloseTo(2 + 0.1 * STEPS)
    expect(sampleResidentMotion(straight(), { ...clock, speed: 4 }, 1050).position.x).toBeCloseTo(2 + 0.4 * STEPS)
    expect(sampleResidentMotion(resident(), clock, 90000)).toEqual(sampleResidentMotion(resident(), clock, 1250))
  })

  it('keeps moving through the whole gap between two simulation updates', () => {
    // 模擬每 100 ms 更新一次：80 ms 時仍要比 50 ms 時更前面，不能停住。
    const at50 = sampleResidentMotion(resident(), clock, 1050).position.x
    const at80 = sampleResidentMotion(resident(), clock, 1080).position.x
    expect(at80).toBeGreaterThan(at50)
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
    const first = advanceResidentPose(null, sampleResidentMotion(straight(), clock, 1000), 'town-square', true, 24)
    const ahead = advanceResidentPose(first, sampleResidentMotion(straight(), { ...clock, speed: 4 }, 1050), 'town-square', true, 24)
    const paused = advanceResidentPose(ahead, sampleResidentMotion(straight(), { ...clock, running: false }, 9000), 'town-square', false, 24)
    const catchingUp = advanceResidentPose(paused, sampleResidentMotion(straight(), clock, 1050), 'town-square', true, 24)
    expect(catchingUp.position).toEqual(ahead.position)
    expect(catchingUp.frame).toBe(ahead.frame)
    expect(catchingUp.distance).toBe(ahead.distance)
    const resumed = advanceResidentPose(catchingUp, { position: { x: ahead.position.x + 0.1, y: 2 }, facing: 'right', walking: true, sampleMinutes: 480.45 }, 'town-square', true, 24)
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

describe('smooth walking', () => {
  const smooth = (previous: ResidentPose | null, sample: { position: { x: number; y: number }; walking?: boolean; facing?: ResidentPose['facing']; upcoming?: ResidentPose['facing'][] }, now: number) =>
    advanceResidentPose(previous, { facing: 'right', walking: true, ...sample }, 'town-square', true, 24, { now, stepSeconds: 0.25 })

  it('glides toward the route position every frame instead of moving in bursts', () => {
    let pose = smooth(null, { position: { x: 2, y: 2 } }, 0)
    const xs: number[] = []
    // 路線位置一頓一頓地更新（每 4 幀才前進一次），畫面上仍每一幀都往前一點。
    for (let frame = 1; frame <= 16; frame += 1) {
      pose = smooth(pose, { position: { x: 2 + 0.25 * Math.ceil(frame / 4), y: 2 } }, frame * 16)
      xs.push(pose.position.x)
    }
    for (let index = 1; index < xs.length; index += 1) {
      expect(xs[index]).toBeGreaterThan(xs[index - 1])
      expect(xs[index] - xs[index - 1]).toBeLessThan(0.25)
    }
  })

  it('walks a diagonal staircase route along a smooth line with one steady facing', () => {
    const path = Array.from({ length: 24 }, (_, index) => ({ x: Math.ceil((index + 1) / 2), y: Math.floor((index + 1) / 2) }))
    const walker = resident({ position: { x: 0, y: 0 }, path, facing: 'down' })
    let pose = smooth(null, sampleResidentRoute(walker, 0), 0)
    const facings = new Set<string>()
    const offsets: number[] = []
    for (let frame = 1; frame <= 150; frame += 1) {
      // 1× 速度：每秒 2 分鐘、每分鐘 2 個半格；一幀 16 ms。
      pose = smooth(pose, sampleResidentRoute(walker, frame * 0.016 * 2), frame * 16)
      if (frame > 20) { facings.add(pose.facing); offsets.push(Math.abs(pose.position.x - pose.position.y - 0.5)) }
    }
    expect(facings.size).toBe(1)
    // 鋸齒路線離斜線最多半格，平滑後畫面位置離斜線更近。
    expect(Math.max(...offsets)).toBeLessThan(0.45)
  })

  it('settles exactly on the final spot with the standing pose when the route ends', () => {
    let pose = smooth(null, { position: { x: 2, y: 2 } }, 0)
    pose = smooth(pose, { position: { x: 3, y: 2 } }, 16)
    for (let frame = 2; frame < 80; frame += 1) pose = smooth(pose, { position: { x: 3, y: 2 }, walking: false, facing: 'up' }, frame * 16)
    expect(pose.position).toEqual({ x: 3, y: 2 })
    expect(pose.walking).toBe(false)
    expect(pose.frame).toBe(IDLE_WALK_FRAME)
    expect(pose.facing).toBe('up')
  })

  it('jumps straight to a far-away spot (portal or reset) and freezes while paused', () => {
    const start = smooth(null, { position: { x: 2, y: 2 } }, 0)
    const moved = smooth(start, { position: { x: 40, y: 30 } }, 16)
    expect(moved.position).toEqual({ x: 40, y: 30 })
    const paused = advanceResidentPose(moved, { position: { x: 41, y: 30 }, facing: 'right', walking: true }, 'town-square', false, 24, { now: 32, stepSeconds: 0.25 })
    expect(paused).toBe(moved)
  })

  it('faces a straight run, keeps its facing on a zigzag, and turns at a real corner', () => {
    expect(steadyFacing('down', ['right', 'right', 'down'], 'down')).toBe('right')
    expect(steadyFacing('right', ['down', 'right', 'down', 'right'], 'down')).toBe('right')
    expect(steadyFacing('up', ['down', 'right', 'down', 'right', 'down'], 'down')).toBe('down')
    expect(steadyFacing('right', ['right', 'down', 'down'], 'right')).toBe('right')
    expect(steadyFacing('right', ['down', 'down'], 'right')).toBe('down')
    expect(steadyFacing('up', undefined, 'left')).toBe('left')
  })
})

describe('crowded residents', () => {
  const pose = (x: number, y: number, walking = false) => ({ sceneId: 'town', position: { x, y }, facing: 'down' as const, frame: 1, walking, distance: 0 }) as ResidentPose
  it('spreads residents standing on the same spot side by side, and leaves walkers alone', () => {
    const poses = new Map<string, ResidentPose>([['an', pose(10, 10)], ['lin', pose(10, 10)], ['yu', pose(10.5, 10)], ['chen', pose(10, 10, true)], ['far', pose(20, 10)]])
    const offsets = ['an', 'lin', 'yu'].map((id) => crowdOffset(id, poses.get(id)!, poses, () => true, 20))
    expect(offsets).toEqual([-20, 0, 20])
    expect(crowdOffset('chen', poses.get('chen')!, poses, () => true, 20)).toBe(0)
    expect(crowdOffset('far', poses.get('far')!, poses, () => true, 20)).toBe(0)
    expect(crowdOffset('an', poses.get('an')!, poses, (id) => id === 'an', 20)).toBe(0)
  })

  const walker = (x: number, y: number, facing: ResidentPose['facing'], sceneId = 'town') => ({ ...pose(x, y, true), facing, sceneId }) as ResidentPose
  const offsetsOf = (poses: Map<string, ResidentPose>, visible: (id: string) => boolean = () => true) =>
    Object.fromEntries([...poses.keys()].map((id) => [id, passingOffset(id, poses.get(id)!, poses, visible, 20)]))

  it('走同一條路、同方向的人不會疊成一個人：橫著走排成一前一後，直著走並肩', () => {
    // 兩個人疊在同一格往右走：一前一後，隔開一個人的寬度。
    const together = offsetsOf(new Map([['chen', walker(10, 10, 'right')], ['an', walker(10, 10, 'right')]]))
    expect(together).toEqual({ an: { x: -10, y: 0 }, chen: { x: 10, y: 0 } })
    // 原本走在前面的還是在前面（不會互相穿過去），兩人拉開到一個人的寬度。
    const inLine = new Map([['an', walker(11, 10, 'right')], ['chen', walker(10, 10, 'right')]])
    const lined = offsetsOf(inLine)
    expect(lined.an.x).toBeGreaterThan(0)
    expect(lined.chen.x).toBeLessThan(0)
    expect((11 * 12 + lined.an.x) - (10 * 12 + lined.chen.x)).toBeCloseTo(20)
    // 往上走、一個跟在另一個後面一格：左右並肩。
    const upward = offsetsOf(new Map([['an', walker(10, 10, 'up')], ['chen', walker(10, 11, 'up')]]))
    expect(upward).toEqual({ an: { x: -10, y: 0 }, chen: { x: 10, y: 0 } })
    // 在轉角一個已經轉向、一個還沒：照樣排開，不會在轉彎的瞬間又疊回去。
    const corner = offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(10, 10, 'down')]]))
    expect(corner).toEqual({ an: { x: -10, y: 0 }, chen: { x: 10, y: 0 } })
    // 三個人疊在一起：排成一列。
    const three = offsetsOf(new Map([['a', walker(5, 5, 'left')], ['b', walker(5, 5, 'left')], ['c', walker(5, 5, 'left')]]))
    expect([three.a.x, three.b.x, three.c.x]).toEqual([-20, 0, 20])
  })

  it('對向走來的人各靠自己的右邊，擦身而過', () => {
    const sideways = offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(12, 10, 'left')]]))
    expect(sideways.an).toEqual({ x: 0, y: 10 })
    expect(sideways.chen).toEqual({ x: 0, y: -10 })
    const vertical = offsetsOf(new Map([['an', walker(10, 10, 'down')], ['chen', walker(10, 13, 'up')]]))
    expect(vertical.an).toEqual({ x: -10, y: 0 })
    expect(vertical.chen).toEqual({ x: 10, y: 0 })
  })

  it('離得夠遠、不同場景、看不到的人，還有停下來的人，都不用錯開', () => {
    const zero = { x: 0, y: 0 }
    expect(offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(13, 10, 'right')]]))).toEqual({ an: zero, chen: zero })
    expect(offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(10, 13, 'right')]]))).toEqual({ an: zero, chen: zero })
    expect(offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(16, 10, 'left')]]))).toEqual({ an: zero, chen: zero })
    expect(offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(10, 10, 'right', 'cafe')]]))).toEqual({ an: zero, chen: zero })
    expect(offsetsOf(new Map([['an', walker(10, 10, 'right')], ['chen', walker(10, 10, 'right')]]), (id) => id === 'an').an).toEqual(zero)
    // 走路的人經過站著的人：站著的人照 crowdOffset 排，走路的不被他擠開。
    const mixed = new Map([['an', walker(10, 10, 'right')], ['chen', pose(10, 10)]])
    expect(offsetsOf(mixed)).toEqual({ an: zero, chen: zero })
  })
})
