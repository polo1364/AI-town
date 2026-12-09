import { describe, expect, it } from 'vitest'
import { assets } from '../assets/manifest'
import { BIKE_STATIONS, BIKES_AT_START, createTownProject } from '../domain/townProject'
import { buildWalkGrid } from '../preview/navigation'
import { brokenBikeSpot, mechanicOf, rentableBikes, VEHICLE_SERVICE_TRIPS } from './repairs'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'
import { doorSideOf, initialBikes, initialVehicles, planBikeTrip, roadGridOf } from './vehicles'

const project = createTownProject('repairs')
const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')!
const grid = buildWalkGrid(outdoor, assets)
const totalBikes = (state: TownSimulationState) => Object.values(state.bikes ?? {}).reduce((sum, count) => sum + count, 0)
  + state.residents.filter(({ travel }) => (travel?.stage === 'boarding' || travel?.stage === 'riding') && travel.kind === 'bike').length

describe('交通工具維修', () => {
  it('站裡只剩壞車就借不到', () => {
    const road = roadGridOf(outdoor, grid)
    const start = { x: 6, y: 40 }
    const goal = { x: 128, y: 106 }
    const walk = 400
    const bikes = initialBikes()
    expect(planBikeTrip(grid, road, start, goal, walk, bikes)).not.toBeNull()
    const allBroken = Object.fromEntries(Object.keys(bikes).map((id) => [id, 0]))
    expect(planBikeTrip(grid, road, start, goal, walk, bikes, allBroken)).toBeNull()
  })

  it('沒有維修師（沒開小鎮事件）時腳踏車不會壞', () => {
    let state = createTownSimulation(project, { seed: 4, minutesPerSecond: 1, weather: false, newcomers: true })
    expect(mechanicOf(state)).toBeUndefined()
    for (let minute = 0; minute < 1440 * 2; minute += 1) state = tickTownSimulation(state, project, 1)
    expect(Object.values(state.brokenBikes ?? {}).every((count) => count === 0)).toBe(true)
  })

  it('腳踏車會壞、壞的不能借，維修師走到那一站修好', () => {
    let state = createTownSimulation(project, { seed: 4, minutesPerSecond: 1, weather: false, incidents: true, newcomers: true })
    expect(mechanicOf(state)).toMatchObject({ id: 'lun', role: 'mechanic' })
    let sawBroken = false
    let fixedAtStation = false
    for (let minute = 0; minute < 1440 * 4; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      expect(totalBikes(state)).toBe(BIKE_STATIONS.length * BIKES_AT_START)
      const rentable = rentableBikes(state)
      for (const station of BIKE_STATIONS) {
        const broken = state.brokenBikes?.[station.id] ?? 0
        expect(broken).toBeLessThanOrEqual(state.bikes?.[station.id] ?? 0)
        expect(rentable[station.id]).toBe((state.bikes?.[station.id] ?? 0) - broken)
        if (broken > 0) sawBroken = true
      }
      const mechanic = mechanicOf(state)!
      const job = state.repairJob
      // 修租借站的車：站在那一站的車位上動手修。
      if (job?.working && job.job.kind === 'bike' && mechanic.activity === 'working') {
        const station = BIKE_STATIONS.find(({ id }) => id === job.job.target)!
        // 站在壞車那根車柱旁邊（壞車停在哪根車柱，看站裡停了幾台）。
        const spots = [1, 2, 3, 4].map((parked) => brokenBikeSpot(grid, station, parked).standAt)
        expect(spots).toContainEqual(mechanic.position)
        fixedAtStation = true
      }
    }
    expect(sawBroken).toBe(true)
    expect(fixedAtStation).toBe(true)
    const repairs = state.journal.filter(({ ref }) => ref?.startsWith('repair-'))
    expect(repairs.some(({ text }) => text.includes('故障腳踏車修好了'))).toBe(true)
  })

  it('警車出勤滿幾趟、停回局裡後，維修師走到車門旁保養，保養完歸零', () => {
    let state = createTownSimulation(project, { seed: 4, minutesPerSecond: 1, weather: false, incidents: true, startTimeMinutes: 8 * 60 })
    state.vehicles = initialVehicles().map((vehicle) => vehicle.id === 'police-car' ? { ...vehicle, trips: VEHICLE_SERVICE_TRIPS } : vehicle)
    let servicedAtDoor = false
    for (let minute = 0; minute < 1440; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      const mechanic = mechanicOf(state)!
      const car = state.vehicles!.find(({ id }) => id === 'police-car')!
      if (state.repairJob?.working && state.repairJob.job.target === 'police-car' && mechanic.activity === 'working') {
        expect(mechanic.position).toEqual(doorSideOf(grid, car))
        servicedAtDoor = true
      }
      if (servicedAtDoor && !state.repairJob) break
    }
    expect(servicedAtDoor).toBe(true)
    expect(state.vehicles!.find(({ id }) => id === 'police-car')!.trips).toBe(0)
    expect(state.journal.some(({ text, ref }) => ref?.startsWith('repair-police-car') && text.includes('幫警車') && text.includes('保養好了'))).toBe(true)
  })

  it('警消人員走到車門旁、先上車再開走；到了先停好下車再走開', () => {
    let state = createTownSimulation(project, { seed: 4, minutesPerSecond: 1, weather: false, incidents: true })
    const seen = new Set<string>()
    for (let minute = 0; minute < 1440 * 2; minute += 1) {
      const before = new Map(state.residents.map((resident) => [resident.id, resident.travel?.stage]))
      state = tickTownSimulation(state, project, 1)
      for (const resident of state.residents) {
        const travel = resident.travel
        if (!travel || travel.kind === 'bike') continue
        const vehicle = state.vehicles!.find(({ id }) => id === travel.vehicleId)!
        seen.add(travel.stage)
        // 上車、下車都站在車門旁（車子那一格的旁邊），不是站在車子上。
        if (travel.stage === 'boarding' || travel.stage === 'alighting') {
          expect(resident.position).toEqual(doorSideOf(grid, vehicle))
          expect(vehicle.driverId).toBeNull()
        }
        // 開車一定是先坐進車裡（boarding）才開走。
        if (travel.stage === 'riding' && before.get(resident.id) !== 'riding') expect(before.get(resident.id)).toBe('boarding')
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['walk-to-ride', 'boarding', 'riding', 'alighting']))
  })
})
