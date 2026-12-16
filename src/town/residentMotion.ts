import type { HalfGridPoint } from '../domain/mapProject'
import type { WalkGrid } from '../preview/navigation'
import { HALF_GRID_STEPS_PER_MINUTE, rideSpeedOf } from '../simulation/vehicles'
import type { ResidentState } from '../simulation/townSimulation'

export type ResidentFacing = ResidentState['facing']
export interface ResidentMotionClock {
  timeMinutes: number
  remainderMinutes: number
  minutesPerSecond: number
  speed: number
  running: boolean
  sampledAt: number
}

export interface ResidentRouteSample {
  position: HalfGridPoint
  facing: ResidentFacing
  walking: boolean
  sampleMinutes?: number
  /** 接下來幾段路的方向（從目前這段開始），平滑模式用來決定面向。 */
  upcoming?: ResidentFacing[]
}

export interface ResidentPose extends ResidentRouteSample {
  sceneId: string
  distance: number
  frame: number
  /** 平滑模式：這一幀想走到的路線位置（畫面位置會柔順地追上它）。 */
  target?: HalfGridPoint
  /** 平滑模式：上一次畫的時間（performance.now）。 */
  paintedAt?: number
}

/** 平滑模式的參數：每一幀的時間，和現在走一個半格要幾秒。 */
export interface PoseSmoothing { now: number; stepSeconds: number }

export const WALK_FRAME_ROWS: Readonly<Record<ResidentFacing, number>> = { down: 0, left: 1, right: 2, up: 3 }
export const IDLE_WALK_FRAME = 1
// Match the existing simulation's two half-grid steps per simulation minute.
export { HALF_GRID_STEPS_PER_MINUTE }
export const MOTION_SAMPLE_INTERVAL_MS = 50
/**
 * 模擬每 100 ms 才更新一次，畫面要能一路往前補到下一次更新，否則會「走一下停一下」。
 * 留一點餘裕給計時器延遲；背景分頁或卡住的幀仍不會一口氣跳太遠。
 */
export const MOTION_SPECULATION_CAP_MS = MOTION_SAMPLE_INTERVAL_MS * 5
/** 平滑時一次最多算這麼久，切回分頁不會突然滑一大段。 */
const MAX_SMOOTHING_DT = 0.1
/** 一下子差太遠（傳送、換場景、重新開局）就直接跳過去，不要滑過整張地圖。 */
const SNAP_DISTANCE = 4

function direction(from: HalfGridPoint, to: HalfGridPoint): ResidentFacing {
  return to.x < from.x ? 'left' : to.x > from.x ? 'right' : to.y < from.y ? 'up' : 'down'
}

const LOOKAHEAD_EDGES = 6

/** Sample only actual, orthogonally adjacent route edges, including at 4× speed. */
export function sampleResidentRoute(
  resident: ResidentState,
  remainderMinutes: number,
  additionalMinutes = 0,
  grid?: WalkGrid,
): ResidentRouteSample {
  const start = { ...resident.position }
  if (resident.activity !== 'walking' || !resident.path.length) return { position: start, facing: resident.facing, walking: false }
  const standable = (point: HalfGridPoint) => !grid || grid.walkable[point.y]?.[point.x] === true
  if (!standable(start)) return { position: start, facing: resident.facing, walking: false }
  const points = [start]
  for (const next of resident.path) {
    const last = points[points.length - 1]
    if (Math.abs(next.x - last.x) + Math.abs(next.y - last.y) !== 1 || !standable(next)) break
    points.push(next)
  }
  const edges = points.length - 1
  if (!edges) return { position: start, facing: resident.facing, walking: false }
  // 騎車、開車的人照車速往前補。
  const remaining = Math.max(0, resident.movementCredit + (remainderMinutes + additionalMinutes) * HALF_GRID_STEPS_PER_MINUTE * rideSpeedOf(resident))
  if (remaining >= edges) return { position: { ...points[edges] }, facing: direction(points[edges - 1], points[edges]), walking: false }
  const edge = Math.floor(remaining)
  const fraction = remaining - edge
  const from = points[edge], to = points[edge + 1]
  const position = fraction === 0 ? { ...from } : { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction }
  const upcoming: ResidentFacing[] = []
  for (let index = edge; index < Math.min(edges, edge + LOOKAHEAD_EDGES); index += 1) upcoming.push(direction(points[index], points[index + 1]))
  return { position, facing: direction(from, to), walking: true, upcoming }
}

export function sampleResidentMotion(resident: ResidentState, clock: ResidentMotionClock, now: number, grid?: WalkGrid): ResidentRouteSample {
  // A late/background frame never speculates past a few sample intervals.
  const elapsed = clock.running ? Math.min(MOTION_SPECULATION_CAP_MS, Math.max(0, now - clock.sampledAt)) / 1000 : 0
  const additionalMinutes = elapsed * clock.minutesPerSecond * clock.speed
  return {
    ...sampleResidentRoute(resident, clock.remainderMinutes, additionalMinutes, grid),
    sampleMinutes: clock.timeMinutes + clock.remainderMinutes + additionalMinutes,
  }
}

/** Animation phase follows distance, so pause and speed changes cannot cause moonwalking. */
export function advanceResidentPose(
  previous: ResidentPose | null,
  sample: ResidentRouteSample,
  sceneId: string,
  running: boolean,
  stridePixels: number,
  smoothing?: PoseSmoothing,
): ResidentPose {
  if (smoothing) return advanceSmoothPose(previous, sample, sceneId, running, stridePixels, smoothing)
  if (!previous || previous.sceneId !== sceneId) return { ...sample, sceneId, distance: 0, frame: IDLE_WALK_FRAME }
  // Pausing freezes the actual pose, including a raised foot during a stride.
  // The caller reports motionWalking=false separately while the clock is paused.
  if (!running) return previous
  // The rendered feet may be up to one sample ahead of the logical clock. On
  // resume or a speed change, hold them until that clock catches up; never rewind.
  if (sample.sampleMinutes !== undefined && previous.sampleMinutes !== undefined
    && sample.sampleMinutes < previous.sampleMinutes) return previous
  const traveled = (Math.abs(sample.position.x - previous.position.x) + Math.abs(sample.position.y - previous.position.y)) * 12
  const distance = previous.distance + traveled
  const frame = sample.walking ? Math.floor(distance / Math.max(1, stridePixels / 4)) % 4 : IDLE_WALK_FRAME
  return { ...sample, sceneId, distance, frame }
}

/**
 * 走路時的面向：直直走就面向前進方向；路線是一格橫一格直的鋸齒（斜著走）時，
 * 維持原本的面向，不會左右上下一直閃。
 */
export function steadyFacing(previous: ResidentFacing, upcoming: readonly ResidentFacing[] | undefined, fallback: ResidentFacing): ResidentFacing {
  if (!upcoming?.length) return fallback
  const [current, next] = upcoming
  if (next === undefined || current === next) return current
  if (previous === current || previous === next) return previous
  const counts = new Map<ResidentFacing, number>()
  for (const facing of upcoming) counts.set(facing, (counts.get(facing) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/**
 * 平滑走路：畫面位置用指數追隨路線上的位置。
 * 轉角自然變圓、斜向的鋸齒路線變成斜線，模擬的時間誤差也不會變成一頓一頓。
 */
function advanceSmoothPose(
  previous: ResidentPose | null,
  sample: ResidentRouteSample,
  sceneId: string,
  running: boolean,
  stridePixels: number,
  { now, stepSeconds }: PoseSmoothing,
): ResidentPose {
  const fresh = (): ResidentPose => ({ ...sample, sceneId, distance: 0, frame: IDLE_WALK_FRAME, target: sample.position, paintedAt: now })
  if (!previous || previous.sceneId !== sceneId) return fresh()
  if (!running) return previous
  // 模擬時鐘比畫面慢（剛恢復、剛換速度）：目標先停在原地，不往回走。
  const behind = sample.sampleMinutes !== undefined && previous.sampleMinutes !== undefined && sample.sampleMinutes < previous.sampleMinutes
  const target = behind ? previous.target ?? previous.position : sample.position
  const sampleMinutes = behind ? previous.sampleMinutes : sample.sampleMinutes
  const gap = Math.hypot(target.x - previous.position.x, target.y - previous.position.y)
  if (gap > SNAP_DISTANCE) return { ...fresh(), facing: sample.facing }
  const dt = Math.min(MAX_SMOOTHING_DT, Math.max(0, (now - (previous.paintedAt ?? now)) / 1000))
  const tau = Math.max(0.05, stepSeconds * 0.8)
  const follow = 1 - Math.exp(-dt / tau)
  let position = {
    x: previous.position.x + (target.x - previous.position.x) * follow,
    y: previous.position.y + (target.y - previous.position.y) * follow,
  }
  const remaining = Math.hypot(target.x - position.x, target.y - position.y)
  const walking = (sample.walking && !behind) || remaining > 0.04
  if (!walking) position = { ...target }
  const facing = walking ? steadyFacing(previous.facing, behind ? undefined : sample.upcoming, behind ? previous.facing : sample.facing) : sample.facing
  const traveled = Math.hypot(position.x - previous.position.x, position.y - previous.position.y) * 12
  const distance = previous.distance + traveled
  const frame = walking ? Math.floor(distance / Math.max(1, stridePixels / 4)) % 4 : IDLE_WALK_FRAME
  return { position, facing, walking, sampleMinutes, sceneId, distance, frame, target, paintedAt: now }
}

export function walkFrameCrop(facing: ResidentFacing, frame: number, imageWidth: number, imageHeight: number) {
  const width = imageWidth / 4, height = imageHeight / 4
  return { x: frame * width, y: WALK_FRAME_ROWS[facing] * height, width, height }
}

export function idleFrameCrop(facing: ResidentFacing, imageWidth: number, imageHeight: number) {
  const width = imageWidth / 4
  return { x: WALK_FRAME_ROWS[facing] * width, y: 0, width, height: imageHeight }
}

/**
 * 幾個人站在同一個位置（例如一起去看同一個攤位）時，畫面上左右排開，不會疊成一個人。
 * 只排停下來的人；走路經過的不動。回傳往左右移幾個像素。
 */
export function crowdOffset(id: string, pose: ResidentPose, others: Iterable<[string, ResidentPose]>, visible: (id: string) => boolean, spacing: number) {
  if (pose.walking) return 0
  const crowd = [id]
  for (const [otherId, other] of others) {
    if (otherId === id || other.walking || other.sceneId !== pose.sceneId || !visible(otherId)) continue
    if (Math.abs(other.position.x - pose.position.x) < 1.5 && Math.abs(other.position.y - pose.position.y) < 1.5) crowd.push(otherId)
  }
  if (crowd.length < 2) return 0
  crowd.sort()
  return (crowd.indexOf(id) - (crowd.length - 1) / 2) * spacing
}

/** 對面有人走過來，離多遠（半格）就開始往自己的右邊靠；左右差多少以內才算同一條路上的人。 */
const PASS_AHEAD_REACH = 4
const PASS_SIDE_REACH = 1.5
const OPPOSITE: Readonly<Record<ResidentFacing, ResidentFacing>> = { left: 'right', right: 'left', up: 'down', down: 'up' }

/**
 * 走路、騎車的人在路上靠得很近時，畫面上怎麼錯開（像素），不會疊成一個人。
 * 對向的：各自往自己的右手邊靠，擦身而過。
 * 其他的（同方向，或在轉角、斜著走時面向暫時不一樣）：左右排開，橫著走就是一前一後、直著走就是並肩；原本走在前面的還是在前面。
 * 只管正在移動的人；停下來的人用 crowdOffset。
 */
export function passingOffset(id: string, pose: ResidentPose, others: Iterable<[string, ResidentPose]>, visible: (id: string) => boolean, spacing: number, tile = 12) {
  if (!pose.walking) return { x: 0, y: 0 }
  const horizontal = pose.facing === 'left' || pose.facing === 'right'
  const row = [{ id, x: pose.position.x }]
  let oncoming = false
  for (const [otherId, other] of others) {
    if (otherId === id || !other.walking || other.sceneId !== pose.sceneId || !visible(otherId)) continue
    const dx = Math.abs(other.position.x - pose.position.x), dy = Math.abs(other.position.y - pose.position.y)
    if (other.facing === OPPOSITE[pose.facing]) {
      if ((horizontal ? dx : dy) < PASS_AHEAD_REACH && (horizontal ? dy : dx) < PASS_SIDE_REACH) oncoming = true
    } else if (dx * tile < spacing && dy < PASS_SIDE_REACH) row.push({ id: otherId, x: other.position.x })
  }
  let x = 0, y = 0
  if (row.length > 1) {
    row.sort((left, right) => left.x - right.x || (left.id < right.id ? -1 : 1))
    const middle = row.reduce((sum, member) => sum + member.x, 0) / row.length
    const rank = row.findIndex((member) => member.id === id) - (row.length - 1) / 2
    x = (middle - pose.position.x) * tile + rank * spacing
  }
  if (oncoming) {
    // 靠右走：往右走的人靠畫面下方、往左的靠上方；往下走的人靠畫面左邊、往上的靠右邊。
    const lane = spacing * 0.5
    if (horizontal) y = pose.facing === 'right' ? lane : -lane
    else x += pose.facing === 'up' ? lane : -lane
  }
  return { x, y }
}

export const isRowingAction = (action: string) => action.includes('划船')


// 舊存檔未分船號，依居民順序補到空船，超額者留在岸上。
export function rowingSlots(residents: readonly ResidentState[]) {
  const slots = new Map<string, 0 | 1>()
  const occupied = new Set<number>()
  for (const resident of residents) {
    if (resident.path.length || resident.travel || !isRowingAction(resident.currentAction)
      || ['walking', 'waiting', 'chatting'].includes(resident.activity)) continue
    const preferred = resident.destination?.kind === 'activity' ? resident.destination.boatSlot ?? 0 : 0
    const slot = occupied.has(preferred) ? (preferred === 0 ? 1 : 0) : preferred
    if (occupied.has(slot)) continue
    occupied.add(slot)
    slots.set(resident.id, slot)
  }
  return slots
}

// 共用小鎮時間，兩船永遠相隔半圈。航道避開東側和南側停泊的小船。
export function rowingSpot(slot: 0 | 1, nowMs: number, lake: { x: number; y: number; rx: number; ry: number }, tile = 24) {
  const angle = (nowMs / 1000) * (Math.PI * 2 / 80) + slot * Math.PI
  const centerX = (lake.x + 0.5) * tile
  const centerY = (lake.y + 0.5) * tile
  const x = centerX + Math.cos(angle) * lake.rx * tile * 0.42
  const y = centerY + Math.sin(angle) * lake.ry * tile * 0.3
  const facing: ResidentFacing = -Math.sin(angle) < 0 ? 'left' : 'right'
  return { x, y, facing }
}
