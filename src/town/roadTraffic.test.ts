import { expect, it } from 'vitest'
import { assets, getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { BIKE_DOCKS, BIKE_STATIONS, createTownProject } from '../domain/townProject'
import { buildWalkGrid } from '../preview/navigation'
import { initialVehicles, roadGridOf } from '../simulation/vehicles'
import type { PixelRect } from './ambientMotion'
import { roadParking, trafficBox, trafficHit, trafficSpot } from './roadTraffic'

const scene = createTownProject().scenes.find(scene => scene.kind === 'outdoor')!
const grid = buildWalkGrid(scene, assets)
const road = roadGridOf(scene, grid)
const overlaps = (a: PixelRect, b: PixelRect) => a.x < b.x + b.width && a.x + a.width > b.x
  && a.y < b.y + b.height && a.y + a.height > b.y

it('每個可行車半格同時有警車、消防車、腳踏車和行人，外框分開且定位點可通行', () => {
  let checked = 0
  for (let y = 0; y < road.height; y++) for (let x = 0; x < road.width; x++) {
    if (!road.walkable[y][x]) continue
    const anchor = { x: x * 12 + 6, y: y * 12 + 12 }
    const occupied: PixelRect[] = []
    for (const kind of ['fire-engine', 'police-car', 'bike', 'person'] as const) {
      const surface = kind === 'person' ? grid : road
      const point = trafficSpot(anchor, kind, occupied, surface)
      const box = trafficBox(point, kind)
      if (!surface.walkable[Math.round(point.y / 12) - 1]?.[Math.floor(point.x / 12)] || occupied.some(other => overlaps(box, other))) {
        throw new Error(`${kind} at ${x},${y}`)
      }
      occupied.push(box)
    }
    checked++
  }
  expect(checked).toBeGreaterThan(0)
})

it('租借站全滿、兩輛緊急車輛同地停車，留下乘客上下車的空間且不改原始停車點', () => {
  const stations = new Map(BIKE_STATIONS.map(({ id }) => {
    const object = scene.objects.find(o => o.id === 'bike-station-' + id)!
    const rect = objectVisualBounds(getAsset(object.assetId), object.rotation)
    return [id, { x: (object.position.x + rect.x) * 12, y: (object.position.y + rect.y) * 12,
      width: rect.width * 12, height: rect.height * 12 }]
  }))
  const counts = Object.fromEntries(BIKE_STATIONS.map(({ id }) => [id, BIKE_DOCKS]))
  for (const { dock } of BIKE_STATIONS) {
    const vehicles = initialVehicles().map(v => ({ ...v, position: { ...dock } }))
    const { boxes } = roadParking(road, stations, counts, vehicles)
    const anchor = { x: dock.x * 12 + 6, y: dock.y * 12 + 12 }
    for (const kind of ['bike', 'person', 'person'] as const) {
      boxes.push(trafficBox(trafficSpot(anchor, kind, boxes, kind === 'bike' ? road : grid), kind))
    }
    expect(boxes.some((box, i) => boxes.slice(i + 1).some(other => overlaps(box, other)))).toBe(false)
    expect(vehicles.map(v => v.position)).toEqual([dock, dock])
  }
})

it('窄路上預先靠邊也不能離開車道', () => {
  const lane = { width: 20, height: 20, walkable: Array.from({ length: 20 }, (_, i) => Array(20).fill(i === 9)) }
  expect(trafficSpot({ x: 114, y: 132 }, 'bike', [], lane).y).toBe(120)
})

it('縮小地圖時，鄰近居民和車輛的透明點選範圍不互搶', () => {
  const boxes = [
    trafficBox({ x: 100, y: 100 }, 'person'),
    trafficBox({ x: 126, y: 100 }, 'person'),
    trafficBox({ x: 100, y: 147 }, 'bike'),
  ]
  const hits = boxes.map(box => trafficHit(box, boxes, 120))
  for (const [i, hit] of hits.entries()) {
    expect(hits.slice(i + 1).some(other => overlaps(hit, other))).toBe(false)
    expect(hit.width).toBeGreaterThanOrEqual(boxes[i].width)
    expect(hit.height).toBeGreaterThanOrEqual(boxes[i].height)
  }
  expect(trafficHit(boxes[0], [boxes[0]], 120).width).toBe(120)
})
