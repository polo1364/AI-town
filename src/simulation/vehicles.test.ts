import { describe, expect, it } from 'vitest'
import { assets } from '../assets/manifest'
import { BIKE_DOCKS, BIKE_STATIONS, BIKES_AT_START, BRIDGE_DECK_ROWS, createTownProject } from '../domain/townProject'
import { buildWalkGrid, findPath } from '../preview/navigation'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'
import { bikeAvailability, curbNear, distancesFrom, planBikeTrip, roadGridOf, VEHICLE_HOMES } from './vehicles'

const project = createTownProject('vehicle-test')
const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')!
const grid = buildWalkGrid(outdoor, assets)
const road = roadGridOf(outdoor, grid)
const totalBikes = (state: TownSimulationState) => Object.values(state.bikes ?? {}).reduce((sum, count) => sum + count, 0)
  // 刷卡借到車（還沒騎走）和騎在路上的人，手上各有一台。
  + state.residents.filter(({ travel }) => (travel?.stage === 'boarding' || travel?.stage === 'riding') && travel.kind === 'bike').length

describe('路網與租借站', () => {
  it('預留最後一台好車和還車位，刷卡後保留退車位，還車後釋放預約', () => {
    const bikes = { cafe: 2, pine: 3 }
    const good = { cafe: 1, pine: 3 }
    const trip = { kind: 'bike', fromStation: 'cafe', toStation: 'pine', dropAt: BIKE_STATIONS[4].dock } as const
    const walking = { id: 'a', travel: { ...trip, stage: 'walk-to-ride' } } as const
    const next = bikeAvailability(bikes, good, [walking])
    expect(next.available.cafe).toBe(0)
    expect(next.occupied.pine).toBe(BIKE_DOCKS)
    expect(bikeAvailability(bikes, good, [walking], 'a').available.cafe).toBe(1)
    const boarding = { id: 'a', travel: { ...trip, stage: 'boarding' } } as const
    expect(bikeAvailability({ ...bikes, cafe: 1 }, { ...good, cafe: 0 }, [boarding]).occupied.cafe).toBe(2)
    expect(bikeAvailability(bikes, good, [{ id: 'a', travel: { ...trip, stage: 'alighting' } }]).occupied).toEqual(bikes)
  })

  it('每個租借站的借還車點都在路上，站與站之間騎得到；警消車的停車位也連得上路', () => {
    for (const station of BIKE_STATIONS) expect(road.walkable[station.dock.y][station.dock.x], station.id).toBe(true)
    const fromPlaza = distancesFrom(road, BIKE_STATIONS[0].dock)
    for (const station of BIKE_STATIONS) expect(fromPlaza[station.dock.y * road.width + station.dock.x], station.id).toBeGreaterThan(-1)
    for (const { home } of Object.values(VEHICLE_HOMES)) {
      expect(grid.walkable[home.y][home.x]).toBe(true)
      expect(fromPlaza[home.y * road.width + home.x]).toBeGreaterThan(-1)
    }
  })

  it('路近不騎；路遠、站裡有車才騎；借車站沒車就不從那裡借', () => {
    const bikes = Object.fromEntries(BIKE_STATIONS.map(({ id }) => [id, BIKES_AT_START]))
    const cafeDoor = outdoor.portals.find(({ targetSceneId }) => targetSceneId === 'cafe-interior')!.position
    const pineDoor = outdoor.portals.find(({ targetSceneId }) => targetSceneId === 'home-pine')!.position
    const walk = findPath(grid, cafeDoor, pineDoor).path!
    const plan = planBikeTrip(grid, road, cafeDoor, pineDoor, walk.length, bikes)!
    expect(plan.travel).toMatchObject({ kind: 'bike', stage: 'walk-to-ride', fromStation: 'cafe' })
    expect(plan.path.at(-1)).toEqual(BIKE_STATIONS.find(({ id }) => id === 'cafe')!.dock)
    expect(planBikeTrip(grid, road, cafeDoor, pineDoor, walk.length, { ...bikes, cafe: 0 })?.travel.fromStation).not.toBe('cafe')
    const near = outdoor.portals.find(({ targetSceneId }) => targetSceneId === 'florist-interior')!.position
    expect(planBikeTrip(grid, road, cafeDoor, near, findPath(grid, cafeDoor, near).path!.length, bikes)).toBeNull()
  })

  it('過橋只走在橋面上（欄杆之間），兩座橋都過得去', () => {
    const tiles = outdoor.tileLayers[0].tiles
    for (const [id, rows] of [['town-bridge-east', BRIDGE_DECK_ROWS.east], ['south-bridge', BRIDGE_DECK_ROWS.south]] as const) {
      const bridge = outdoor.objects.find((object) => object.id === id)!
      const onWater: number[] = []
      for (let y = bridge.position.y - 2; y < bridge.position.y + 9; y += 1) for (let x = bridge.position.x; x < bridge.position.x + 16; x += 1) {
        if (grid.walkable[y]?.[x] && tiles[`${Math.floor(x / 2)},${Math.floor(y / 2)}`] === 'town-water') onWater.push(y)
      }
      expect(onWater.length, id).toBeGreaterThan(0)
      expect([...new Set(onWater)].sort(), id).toEqual([...rows])
    }
    // 橋兩頭都走得通：從噴泉廣場走得到每個租借站。
    for (const station of BIKE_STATIONS) expect(findPath(grid, BIKE_STATIONS[0].dock, station.dock).path, station.id).not.toBeNull()
  })

  it('車子停在離現場最近的路邊', () => {
    const door = outdoor.portals.find(({ targetSceneId }) => targetSceneId === 'library-interior')!.position
    const curb = curbNear(grid, road, door)!
    expect(road.walkable[curb.y][curb.x]).toBe(true)
    expect(findPath(grid, curb, door).path!.length).toBeLessThan(8)
  })
})

describe('騎腳踏車、開警消車過日子', () => {
  it('三天裡有人騎車；腳踏車總數不變、每站不超過車位；騎車只騎在路上；騎著車不會進屋', () => {
    let state = createTownSimulation(project, { seed: 21, minutesPerSecond: 1, newcomers: true, weather: false, incidents: false })
    const riders = new Set<string>()
    let ridingMinutes = 0
    for (let minute = 0; minute < 1440 * 3; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      if (!state.bikes) continue
      expect(totalBikes(state)).toBe(BIKE_STATIONS.length * BIKES_AT_START)
      for (const count of Object.values(state.bikes)) expect(count).toBeGreaterThanOrEqual(0)
      for (const count of Object.values(state.bikes)) expect(count).toBeLessThanOrEqual(BIKE_DOCKS)
      for (const resident of state.residents) {
        if (resident.travel?.stage !== 'riding') continue
        riders.add(resident.id)
        ridingMinutes += 1
        expect(resident.sceneId).toBe(outdoor.id)
        expect(road.walkable[resident.position.y][resident.position.x], `${resident.id} ${resident.position.x},${resident.position.y}`).toBe(true)
        expect(resident.interaction).toBeNull()
      }
    }
    expect(riders.size).toBeGreaterThanOrEqual(3)
    expect(ridingMinutes).toBeGreaterThan(30)
  })

  it('下雨天不借腳踏車', () => {
    let state = createTownSimulation(project, { seed: 21, minutesPerSecond: 1, weather: false })
    state = { ...state, weather: 'drizzle' }
    for (let minute = 0; minute < 720; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      state.weather = 'drizzle'
      for (const resident of state.residents) expect(resident.travel?.kind === 'bike' && resident.travel.stage === 'riding').toBe(false)
    }
  })

  it('出事時警察、消防員開車到現場旁邊，處理完把車開回局裡停好', () => {
    let state = createTownSimulation(project, { seed: 4, minutesPerSecond: 1, weather: true, incidents: true })
    const drove = new Set<string>()
    for (let minute = 0; minute < 1440 * 5; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      for (const vehicle of state.vehicles ?? []) {
        if (vehicle.driverId) {
          drove.add(vehicle.id)
          const driver = state.residents.find(({ id }) => id === vehicle.driverId)!
          expect(driver.role).toBe(vehicle.role)
          expect(vehicle.position).toEqual(driver.position)
          expect(road.walkable[vehicle.position.y][vehicle.position.x]).toBe(true)
        }
      }
    }
    expect(drove.size).toBeGreaterThan(0)
    // 最後一天晚上：車子都停回局裡（沒人在開）。
    let night = state
    while (night.timeMinutes % 1440 < 23 * 60) night = tickTownSimulation(night, project, 1)
    for (const vehicle of night.vehicles ?? []) {
      expect(vehicle.driverId, vehicle.id).toBeNull()
      expect(vehicle.position, vehicle.id).toEqual(VEHICLE_HOMES[vehicle.id].home)
    }
  })
})
