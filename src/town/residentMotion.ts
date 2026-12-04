import type { HalfGridPoint } from '../domain/mapProject'
import type { WalkGrid } from '../preview/navigation'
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
}

export interface ResidentPose extends ResidentRouteSample {
  sceneId: string
  distance: number
  frame: number
}

export const WALK_FRAME_ROWS: Readonly<Record<ResidentFacing, number>> = { down: 0, left: 1, right: 2, up: 3 }
export const IDLE_WALK_FRAME = 1
// Match the existing simulation's two half-grid steps per simulation minute.
const HALF_GRID_STEPS_PER_MINUTE = 2
export const MOTION_SAMPLE_INTERVAL_MS = 50

function direction(from: HalfGridPoint, to: HalfGridPoint): ResidentFacing {
  return to.x < from.x ? 'left' : to.x > from.x ? 'right' : to.y < from.y ? 'up' : 'down'
}

/** Sample only actual, orthogonally adjacent route edges, including at 4× speed. */
export function sampleResidentRoute(
  resident: ResidentState,
  remainderMinutes: number,
  additionalMinutes = 0,
  grid?: WalkGrid,
): ResidentRouteSample {
  let position = { ...resident.position }
  let facing = resident.facing
  if (resident.activity !== 'walking' || !resident.path.length) return { position, facing, walking: false }
  const standable = (point: HalfGridPoint) => !grid || grid.walkable[point.y]?.[point.x] === true
  if (!standable(position)) return { position, facing, walking: false }
  let remaining = Math.max(0, resident.movementCredit + (remainderMinutes + additionalMinutes) * HALF_GRID_STEPS_PER_MINUTE)
  for (const next of resident.path) {
    if (Math.abs(next.x - position.x) + Math.abs(next.y - position.y) !== 1 || !standable(next)) break
    facing = direction(position, next)
    if (remaining < 1) {
      position = { x: position.x + (next.x - position.x) * remaining, y: position.y + (next.y - position.y) * remaining }
      return { position, facing, walking: true }
    }
    position = { ...next }
    remaining -= 1
  }
  return { position, facing, walking: false }
}

export function sampleResidentMotion(resident: ResidentState, clock: ResidentMotionClock, now: number, grid?: WalkGrid): ResidentRouteSample {
  // A late/background frame never speculates past one normal sample interval.
  const elapsed = clock.running ? Math.min(MOTION_SAMPLE_INTERVAL_MS, Math.max(0, now - clock.sampledAt)) / 1000 : 0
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
): ResidentPose {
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

export function walkFrameCrop(facing: ResidentFacing, frame: number, imageWidth: number, imageHeight: number) {
  const width = imageWidth / 4, height = imageHeight / 4
  return { x: frame * width, y: WALK_FRAME_ROWS[facing] * height, width, height }
}

export function idleFrameCrop(facing: ResidentFacing, imageWidth: number, imageHeight: number) {
  const width = imageWidth / 4
  return { x: WALK_FRAME_ROWS[facing] * width, y: 0, width, height: imageHeight }
}
