import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { createTownSimulation, tickTownSimulation } from '../simulation/townSimulation'
import { clearTown, loadTown, mapKeyOf, saveTown } from './townSave'

const project = createTownProject('save-test')

function memoryStorage() {
  const data = new Map<string, string>()
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
}

function livedTown(seconds = 400) {
  let simulation = createTownSimulation(project, { seed: 7, newcomers: true, weather: true, incidents: true, gameDays: 7 })
  for (let step = 0; step < seconds; step += 1) simulation = tickTownSimulation(simulation, project, 1)
  return simulation
}

describe('town save', () => {
  it.each(['772246:44100834', '852234:63caa39e'])('增建二樓和新增活動後能接續舊進度和路線 %s', (mapKey) => {
    const storage = memoryStorage()
    const simulation = livedTown(80)
    storage.setItem('town-save:v1', JSON.stringify({ version: 1, mapKey, simulation }))
    expect(loadTown(project, storage)?.simulation).toEqual(simulation)
  })

  it('從南岸版接續，保留舊行程並補上東區三站', () => {
    const storage = memoryStorage()
    const simulation = livedTown(0)
    simulation.bikes = { ...simulation.bikes, shore: 1 }
    for (const id of ['theatre', 'bazaar', 'arena']) delete simulation.bikes[id]
    storage.setItem('town-save:v1', JSON.stringify({ version: 1, mapKey: '724434:4ee839a8', simulation }))
    const restored = loadTown(project, storage)!.simulation
    expect(restored.residents).toEqual(simulation.residents)
    expect(restored.bikes).toMatchObject({ shore: 1, theatre: 2, bazaar: 2, arena: 2 })
  })
  it('擴建南岸只補新站，沿用十站版庫存與行程', () => {
    const storage = memoryStorage()
    const simulation = livedTown(80)
    delete simulation.bikes!.shore
    storage.setItem('town-save:v1', JSON.stringify({ version: 1, mapKey: '691565:cfd89068', simulation }))
    const restored = loadTown(project, storage)!.simulation
    expect(restored).toEqual({ ...simulation, bikes: { ...simulation.bikes, shore: 2 } })
  })

  it('舊站搬遷後保留借出的車，重新規劃還車路線並補上新站', () => {
    const storage = memoryStorage()
    const simulation = livedTown(0)
    const rider = simulation.residents[0]
    rider.sceneId = project.scenes[0].id
    rider.position = { x: 60, y: 48 }
    rider.travel = { kind: 'bike', stage: 'riding', fromStation: 'plaza', toStation: 'cafe', dropAt: { x: 6, y: 40 } }
    rider.path = [{ x: 59, y: 48 }]
    simulation.bikes = { plaza: 1, cafe: 3, lake: 1 }
    storage.setItem('town-save:v1', JSON.stringify({ version: 1, mapKey: '691177:bfd13d95', simulation }))
    const state = loadTown(project, storage)!.simulation
    expect(state.bikes).toMatchObject({ plaza: 1, cafe: 3, lake: 1, north: 2, post: 2 })
    expect(state.residents[0]).toMatchObject({ path: [], destination: null, travel: { stage: 'riding' } })
    const next = tickTownSimulation(state, project, 1)
    expect(next.residents[0].travel?.dropAt).not.toEqual({ x: 6, y: 40 })
  })

  it('restores the same town after a reload and keeps living the same life', () => {
    const storage = memoryStorage()
    const simulation = livedTown()
    const events = [{ id: 4, residentId: 'lin', residentIds: ['lin'], kind: 'action' as const, text: '小霖 · 沖泡咖啡', time: '09:00', day: 1, chatKey: 'lin|an|500' }]
    expect(saveTown(project, { simulation, events, endingDone: true }, storage)).toBe(true)

    // 重新整理後地圖是重新建出來的另一個物件。
    const reloaded = createTownProject('save-test')
    const restored = loadTown(reloaded, storage)!
    expect(restored.simulation).toEqual(simulation)
    expect(restored.endingDone).toBe(true)
    expect(restored.events).toEqual([{ ...events[0], chatKey: undefined }].map(({ chatKey: _dropped, ...rest }) => rest))

    let original = simulation
    let resumed = restored.simulation
    for (let step = 0; step < 300; step += 1) {
      original = tickTownSimulation(original, project, 1)
      resumed = tickTownSimulation(resumed, reloaded, 1)
    }
    expect(resumed).toEqual(original)
    expect(resumed.timeMinutes).toBeGreaterThan(simulation.timeMinutes)
  })

  it('starts over when there is no save, the save is damaged, or the map changed', () => {
    const storage = memoryStorage()
    expect(loadTown(project, storage)).toBeNull()

    storage.setItem('town-save:v1', '{not json')
    expect(loadTown(project, storage)).toBeNull()

    saveTown(project, { simulation: livedTown(20), events: [], endingDone: false }, storage)
    const stored = JSON.parse(storage.getItem('town-save:v1')!)
    storage.setItem('town-save:v1', JSON.stringify({ ...stored, simulation: { ...stored.simulation, residents: [{ ...stored.simulation.residents[0], sceneId: 'gone' }] } }))
    expect(loadTown(project, storage)).toBeNull()

    saveTown(project, { simulation: livedTown(20), events: [], endingDone: false }, storage)
    const changed = createTownProject('save-test')
    changed.scenes[0].name = '改版後的小鎮'
    expect(mapKeyOf(changed)).not.toBe(mapKeyOf(project))
    expect(loadTown(changed, storage)).toBeNull()
    expect(loadTown(project, storage)).not.toBeNull()
  })

  it('a new game clears the save, and a full browser store does not break the town', () => {
    const storage = memoryStorage()
    saveTown(project, { simulation: livedTown(20), events: [], endingDone: false }, storage)
    clearTown(storage)
    expect(loadTown(project, storage)).toBeNull()

    const full = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError') } }
    expect(saveTown(project, { simulation: livedTown(20), events: [], endingDone: false }, full)).toBe(false)
  })
})
