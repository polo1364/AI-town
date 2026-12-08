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
