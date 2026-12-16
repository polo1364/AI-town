import Konva from 'konva'
import { useEffect, useRef } from 'react'
import { Circle, Group, Image as KonvaImage, Rect, Shape, Text } from 'react-konva'
import { getTownSprite } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import type { MapObject } from '../domain/mapProject'
import { BIKE_DOCKS, BIKE_POSTS, BIKE_STATIONS } from '../domain/townProject'
import type { Incident } from '../simulation/incidents'
import { rentableBikes } from '../simulation/repairs'
import { bikeAvailability, initialBikes, initialVehicles, type Travel, type Vehicle } from '../simulation/vehicles'
import type { PixelRect } from './ambientMotion'
import { drawVehicleBeacons, RIDE_SPRITES, rideSize } from './vehicleSprites'
import { stationBikeBox } from './roadTraffic'

/**
 * 沒人開的警車、消防車（停在局裡，或停在出事地點旁的路邊），以及租借站裡還有幾台腳踏車。
 * 有人在開的車由駕駛的 ResidentSprite 畫。
 */
export function ParkedVehicles({ residents, vehicles, bikes, brokenBikes, incidents, objects, visualOf, onStation }: {
  onStation(rect: PixelRect): void
  residents: readonly { id: string; travel?: Travel }[]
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
  const { available, occupied } = bikeAvailability(counts, rentableBikes({ bikes: counts, brokenBikes }), residents)
  return <Group name="parked-vehicles">
    {/* 租借站：車位由左到右停著還在站裡的腳踏車。 */}
    {bikeImage && BIKE_STATIONS.map((station) => {
      const object = objects.find(({ id }) => id === `bike-station-${station.id}`)
      if (!object?.visible) return null
      const rect = visualOf(object)
      const count = Math.min(BIKE_DOCKS, counts[station.id] ?? 0)
      const broken = Math.min(count, brokenBikes?.[station.id] ?? 0)
      const free = Math.max(0, BIKE_DOCKS - occupied[station.id])
      const ready = available[station.id]
      return <Group key={station.id} name={`station-${station.id}`} x={rect.x} y={rect.y}>
        <Rect x={31} y={-3} width={78} height={17} cornerRadius={5} fill="#613e2e" />
        <Rect x={32} y={-3} width={76} height={15} cornerRadius={4} fill="#17494a" stroke="#ffcf78" strokeWidth={1.2} />
        <Text x={33} y={0} width={38} align="center" text={station.name} fontSize={9} fontStyle="bold" fill="#fff4ce" />
        <Text x={72} y={0} text={`借${ready}`} fontSize={10} fontStyle="bold" fill={ready ? '#92ffcd' : '#ffa28a'} />
        <Text x={90} y={0} text={`還${free}`} fontSize={10} fontStyle="bold" fill={free ? '#ffdc83' : '#ffa28a'} />
        {BIKE_POSTS.map((_, index) => {
          const box = stationBikeBox(rect, index)
          const isBroken = index < count && index >= count - broken
          const light = isBroken ? '#e44334' : index < ready ? '#60efae' : index < occupied[station.id] ? '#ffbd48' : '#fff5d9'
          return <Group key={index} x={box.x - rect.x + box.width / 2} y={box.y - rect.y + box.height}
            name={isBroken ? `broken-bike-${station.id}` : index < count ? `station-bike-${station.id}` : 'empty-post'}>
            {index < count && <KonvaImage image={bikeImage} x={-box.width / 2} y={-box.height} width={box.width} height={box.height} opacity={isBroken ? 0.55 : 1} />}
            <Circle y={-20} radius={isBroken ? 4.5 : 2.3} fill={light} stroke="#653b25" strokeWidth={0.9} />
            {isBroken && <Text x={-5} y={-24.5} width={10} align="center" text="!" fontSize={9} fontStyle="bold" fill="#fff" />}
          </Group>
        })}
        <Rect y={-4} width={rect.width} height={rect.height + 4} fill="transparent"
          onClick={() => onStation(rect)} onTap={() => onStation(rect)} />
      </Group>
    })}
    {parked.map((vehicle) => {
      const image = vehicle.kind === 'fire-engine' ? fireEngine : policeCar
      if (!image) return null
      const size = rideSize(vehicle.kind)
      return <KonvaImage listening={false} key={vehicle.id} name={`parked-${vehicle.id}`} image={image} x={vehicle.position.x * 12 + 6} y={vehicle.position.y * 12 + 12 + 4}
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
