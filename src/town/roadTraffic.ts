import type Konva from 'konva'
import { BIKE_POSTS, BIKE_STATIONS } from '../domain/townProject'
import type { WalkGrid } from '../preview/navigation'
import { initialBikes, initialVehicles, type RideKind, type Vehicle } from '../simulation/vehicles'
import type { PixelRect } from './ambientMotion'
import { seatedBox } from './occlusion'
import { rideSize } from './vehicleSprites'

type Point = { x: number; y: number }
type RoadUser = RideKind | 'person'
export const RIDE_CELL = 44
const sizes = {
  person: { width: 24, height: 36, bottom: 0 },
  bike: { width: RIDE_CELL, height: RIDE_CELL, bottom: 1 },
  'police-car': { ...rideSize('police-car'), bottom: 4 },
  'fire-engine': { ...rideSize('fire-engine'), bottom: 4 },
}

export function trafficBox(point: Point, kind: RoadUser): PixelRect {
  const { width, height, bottom } = sizes[kind]
  return { x: point.x - width / 2, y: point.y + bottom - height, width, height }
}

function intersects(a: PixelRect, b: PixelRect) {
  // 車身有半像素起伏，額外留兩像素空隙。
  return a.x < b.x + b.width + 2 && a.x + a.width + 2 > b.x
    && a.y < b.y + b.height + 2 && a.y + a.height + 2 > b.y
}

// 從原路線往旁邊讓，優先貼著鄰車的邊緣；擁擠時向外找最近的可通行位置。
export function trafficSpot(anchor: Point, kind: RoadUser, occupied: readonly PixelRect[], grid: WalkGrid,
  fixtures: readonly PixelRect[] = [], previous?: Point) {
  const box = trafficBox(anchor, kind)
  const near = occupied.filter(rect => intersects(box, rect))
  const open = (x: number, y: number) => grid.walkable[Math.round(y / 12) - 1]?.[Math.floor(x / 12)]
  // 預先靠右的位移也可能把車推出窄路，即使當下還沒碰到其他人。
  if (!near.length && open(anchor.x, anchor.y)) return anchor
  let best: Point | undefined
  let score = Infinity
  const trySpot = (x: number, y: number) => {
    const cost = (x - anchor.x) ** 2 + (y - anchor.y) ** 2
      + (previous ? 0.55 * ((x - previous.x) ** 2 + (y - previous.y) ** 2) : 0)
    if (cost >= score || !open(x, y)) return
    const candidate = trafficBox({ x, y }, kind)
    if (candidate.x < 0 || candidate.x + box.width > grid.width * 12
      || candidate.y < 0 || candidate.y + box.height > grid.height * 12 + 6) return
    if (occupied.some(rect => intersects(candidate, rect)) || fixtures.some(rect => intersects(candidate, rect))) return
    best = { x, y }
    score = cost
  }
  if (previous) trySpot(previous.x, previous.y)
  for (const rect of near) {
    trySpot(rect.x - box.width / 2 - 2, anchor.y)
    trySpot(rect.x + rect.width + box.width / 2 + 2, anchor.y)
    trySpot(anchor.x, rect.y - sizes[kind].bottom - 2)
    trySpot(anchor.x, rect.y + rect.height + box.height - sizes[kind].bottom + 2)
  }
  for (let r = 1; r <= Math.max(grid.width, grid.height) && (r * 12) ** 2 < score; r++) {
    for (let i = -r; i <= r; i++) {
      for (const edge of [-r, r]) {
        trySpot(anchor.x + edge * 12, anchor.y + i * 12)
        trySpot(anchor.x + i * 12, anchor.y + edge * 12)
      }
    }
  }
  return best ?? anchor
}

export function stationBikeBox(rect: PixelRect, index: number): PixelRect {
  return { x: rect.x + rect.width * BIKE_POSTS[index] - 8.5, y: rect.y + 24 - index * 1.4, width: 17, height: 16 }
}

// 停放位置也參與避讓。只回傳繪圖用的車輛副本，保留模擬的上車點。
export function roadParking(road: WalkGrid, stations: ReadonlyMap<string, PixelRect>, bikes = initialBikes(), vehicles: readonly Vehicle[] = initialVehicles()) {
  const boxes: PixelRect[] = []
  for (const { id } of BIKE_STATIONS) {
    const rect = stations.get(id)
    if (rect) for (let i = 0; i < Math.min(BIKE_POSTS.length, bikes[id] ?? 0); i++) boxes.push(stationBikeBox(rect, i))
  }
  const displayed = vehicles.map(vehicle => {
    if (vehicle.driverId) return vehicle
    const anchor = { x: vehicle.position.x * 12 + 6, y: vehicle.position.y * 12 + 12 }
    const point = trafficSpot(anchor, vehicle.kind, boxes, road)
    boxes.push(trafficBox(point, vehicle.kind))
    return point === anchor ? vehicle : { ...vehicle, position: { x: (point.x - 6) / 12, y: (point.y - 12) / 12 } }
  })
  return { boxes, displayed }
}

export interface TrafficActor {
  group: Konva.Group
  hit: Konva.Rect
  hitSize: number
  paint: () => boolean
  followBubble: () => void
  target?: Point
}

// 保留單人觸控範圍；相鄰時在兩個外框之間切開，不讓前景的透明按鈕蓋住後方人物。
export function trafficHit(box: PixelRect, others: readonly PixelRect[], size: number) {
  let x = box.x - Math.max(0, size - box.width) / 2
  let y = box.y - Math.max(0, size - box.height) / 2
  let right = x + Math.max(size, box.width)
  let bottom = y + Math.max(size, box.height)
  for (const other of others) {
    if (other === box) continue
    const dx = Math.max(other.x - box.x - box.width, box.x - other.x - other.width)
    const dy = Math.max(other.y - box.y - box.height, box.y - other.y - other.height)
    if (dx >= dy && dx >= 0) {
      if (other.x > box.x) right = Math.min(right, other.x - dx / 2)
      else x = Math.max(x, box.x - dx / 2)
    } else if (dy >= 0) {
      if (other.y > box.y) bottom = Math.min(bottom, other.y - dy / 2)
      else y = Math.max(y, box.y - dy / 2)
    }
  }
  return { x, y, width: right - x, height: bottom - y }
}

// 同幀先更新所有姿勢，再依固定順序排車、人，避免各自讀到上一幀的位置。
export function paintTraffic(actors: ReadonlyMap<string, TrafficActor>, grid: WalkGrid, road: WalkGrid,
  parked: readonly PixelRect[], fixtures: readonly PixelRect[]) {
  const occupied = [...parked]
  const targets = new Map<TrafficActor, PixelRect>()
  const moving: { actor: TrafficActor; id: string; kind: RoadUser; target: Point; priority: number }[] = []
  let changed = false
  for (const [id, actor] of actors) {
    changed = actor.paint() || changed
    const { group, target } = actor
    if (!target) {
      const { x, y } = group.position()
      const seated = group.getAttr('motionPose') === 'sit' || group.getAttr('leisureSeat')
      const box = seated ? seatedBox(x, y, 36).box : trafficBox({ x, y }, 'person')
      targets.set(actor, box)
      occupied.push(box)
    } else {
      const kind: RoadUser = group.getAttr('ride') ?? 'person'
      moving.push({ actor, id, kind, target, priority: kind === 'person' ? 2 : kind === 'bike' ? 1 : 0 })
    }
  }
  moving.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
  for (const { actor, kind, target } of moving) {
    const before = actor.group.position()
    const spot = trafficSpot(target, kind, occupied, kind === 'person' ? grid : road, fixtures, before)
    const box = trafficBox(spot, kind)
    targets.set(actor, box)
    occupied.push(box)
    if (spot.x !== before.x || spot.y !== before.y) {
      actor.group.position(spot)
      changed = true
    }
  }
  const bodies = [...targets.values()]
  for (const [actor, box] of targets) {
    const hit = trafficHit(box, bodies, actor.hitSize)
    actor.hit.setAttrs({ ...hit, x: hit.x - actor.group.x(), y: hit.y - actor.group.y() })
    actor.followBubble()
  }
  return changed
}
