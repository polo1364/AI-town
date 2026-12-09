import Konva from 'konva'
import { useEffect, useRef } from 'react'
import { Circle, Group, Image as KonvaImage, Shape, Text } from 'react-konva'
import { getTownSprite } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import type { MapObject } from '../domain/mapProject'
import { BIKE_DOCKS, BIKE_STATIONS } from '../domain/townProject'
import type { Incident } from '../simulation/incidents'
import { initialBikes, initialVehicles, type Vehicle } from '../simulation/vehicles'
import type { PixelRect } from './ambientMotion'
import { drawVehicleBeacons, RIDE_SPRITES, rideSize } from './vehicleSprites'

/** 租借站圖上四根車柱的位置（0～1 的寬度比例）。 */
const DOCK_POSTS = [0.37, 0.53, 0.7, 0.86]

/**
 * 沒人開的警車、消防車（停在局裡，或停在出事地點旁的路邊），以及租借站裡還有幾台腳踏車。
 * 有人在開的車由駕駛的 ResidentSprite 畫。
 */
export function ParkedVehicles({ vehicles, bikes, brokenBikes, incidents, objects, visualOf }: {
  vehicles?: readonly Vehicle[]
  bikes?: Readonly<Record<string, number>>
  /** 每站壞掉、等維修的車：停在最右邊幾個車位，畫得暗一點、頭上有紅色驚嘆號。 */
  brokenBikes?: Readonly<Record<string, number>>
  incidents?: readonly Incident[]
  objects: readonly MapObject[]
  visualOf(object: MapObject): PixelRect
}) {
  const policeCar = useAssetImage(getTownSprite(RIDE_SPRITES['police-car']))
  const fireEngine = useAssetImage(getTownSprite(RIDE_SPRITES['fire-engine']))
  const bikeImage = useAssetImage(getTownSprite(RIDE_SPRITES.bike))
  const beaconRef = useRef<Konva.Shape>(null)
  const parked = (vehicles ?? initialVehicles()).filter(({ driverId }) => !driverId)
  const counts = bikes ?? initialBikes()
  // 車停在現場、事情還沒處理完：警示燈繼續閃。
  const flashing = parked.filter((vehicle) => (vehicle.position.x !== vehicle.home.x || vehicle.position.y !== vehicle.home.y)
    && incidents?.some(({ responderId }) => responderId === (vehicle.role === 'police' ? 'zheng' : 'yong')))
  const flashingKey = flashing.map(({ id, position }) => `${id}:${position.x},${position.y}`).join('|')
  useEffect(() => {
    const shape = beaconRef.current
    if (!shape || !flashingKey) return
    const animation = new Konva.Animation(() => { shape.setAttr('seconds', performance.now() / 1000) }, shape.getLayer())
    animation.start()
    return () => { animation.stop() }
  }, [flashingKey])
  const bikeSize = rideSize('bike')
  return <Group name="parked-vehicles" listening={false}>
    {/* 租借站：車位由左到右停著還在站裡的腳踏車。 */}
    {bikeImage && BIKE_STATIONS.map((station) => {
      const object = objects.find(({ id }) => id === `bike-station-${station.id}`)
      if (!object) return null
      const rect = visualOf(object)
      const count = Math.min(BIKE_DOCKS, counts[station.id] ?? 0)
      const broken = Math.min(count, brokenBikes?.[station.id] ?? 0)
      // 一台停在一根車柱前（車柱在圖上的位置）。
      return Array.from({ length: count }, (_, index) => {
        const x = rect.x + rect.width * DOCK_POSTS[index]
        const y = rect.y + rect.height * 0.86
        const isBroken = index >= count - broken
        return <Group key={`${station.id}:${index}`} name={isBroken ? `broken-bike-${station.id}` : `station-bike-${station.id}`}>
          <KonvaImage image={bikeImage} x={x} y={y} offsetX={bikeSize.width * 0.42} offsetY={bikeSize.height * 0.85}
            width={bikeSize.width * 0.85} height={bikeSize.height * 0.85} opacity={isBroken ? 0.6 : 1} />
          {isBroken && <>
            <Circle x={x} y={y - bikeSize.height * 0.95} radius={5} fill="#d23b2f" stroke="#fff" strokeWidth={1.2} />
            <Text x={x - 5} y={y - bikeSize.height * 0.95 - 4.5} width={10} align="center" text="!" fontSize={9} fontStyle="bold" fill="#fff" />
          </>}
        </Group>
      })
    })}
    {parked.map((vehicle) => {
      const image = vehicle.kind === 'fire-engine' ? fireEngine : policeCar
      if (!image) return null
      const size = rideSize(vehicle.kind)
      return <KonvaImage key={vehicle.id} name={`parked-${vehicle.id}`} image={image} x={vehicle.position.x * 12 + 6} y={vehicle.position.y * 12 + 12 + 4}
        offsetX={size.width / 2} offsetY={size.height} width={size.width} height={size.height} scaleX={vehicle.facing === 'left' ? -1 : 1} />
    })}
    {flashing.length > 0 && <Shape ref={beaconRef} sceneFunc={(context, shape) => {
      const seconds = shape.getAttr('seconds') ?? 0
      for (const vehicle of flashing) {
        const size = rideSize(vehicle.kind)
        drawVehicleBeacons(context._context, vehicle.kind, vehicle.facing, vehicle.position.x * 12 + 6, vehicle.position.y * 12 + 16 - size.height, size, seconds)
      }
    }} />}
  </Group>
}
