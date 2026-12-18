import { describe, expect, it } from 'vitest'
import { createTownProject, groundFloorOf, upstairsActivities } from '../domain/townProject'
import { createTownSimulation, moveInResident, shopOpen, tickTownSimulation } from './townSimulation'

const project = createTownProject('upstairs')

describe('居民的二樓活動', () => {
  it('工作、作客和在家休息都能走上樓，使用對應家具，再回到同棟一樓', () => {
    let state = createTownSimulation(project, { seed: 7, incidents: true, weather: true })
    for (const id of ['bo', 'mei', 'mi', 'qin']) state = moveInResident(state, project, id).state
    const expected = Object.values(upstairsActivities).flat().map(task => task.action)
    const completed = new Set<string>()
    const active = new Map<string, string>()
    const previous = new Map(state.residents.map(r => [r.id, r.sceneId]))
    for (let step = 0; step < 3600 && completed.size < expected.length; step++) {
      state = tickTownSimulation(state, project, 1)
      const occupied = new Set<string>()
      for (const r of state.residents) {
        const before = previous.get(r.id)!
        previous.set(r.id, r.sceneId)
        const ground = groundFloorOf(r.sceneId)
        if (before !== r.sceneId && groundFloorOf(before) !== before) {
          expect(r.sceneId).toBe(groundFloorOf(before))
          const action = active.get(r.id)
          if (action) completed.add(action)
          active.delete(r.id)
        }
        if (ground === r.sceneId) continue
        if (before !== r.sceneId) expect(before).toBe(ground)
        if (ground.startsWith('home-')) expect(r.homeSceneId).toBe(ground)
        if (r.destination?.kind !== 'activity' || r.activity === 'walking') continue
        const task = upstairsActivities[ground].find(task => task.action === r.currentAction)
        if (!task) continue
        expect(r.destination.objectId).toBe(`${r.sceneId}-${task.furniture}`)
        expect(r.position).toEqual(task.standAt)
        expect(occupied.has(r.destination.objectId!)).toBe(false)
        occupied.add(r.destination.objectId!)
        if (task.kind === 'staff') expect(r.activity).toBe('working')
        active.set(r.id, task.action)
      }
    }
    expect(Object.keys(upstairsActivities)).toHaveLength(11)
    expect(completed).toEqual(new Set(expected))
  }, 15000)

  it('店員在樓上仍營業，離開後兩層一起打烊，公寓樓層維持獨立', () => {
    const lin = createTownSimulation(project).residents.find(r => r.id === 'lin')!
    const upstairs = { ...lin, sceneId: 'cafe-interior-2f', targetSceneId: null }
    for (const id of ['cafe-interior', 'cafe-interior-2f']) {
      expect(shopOpen([upstairs], id)).toBe(true)
      expect(shopOpen([], id)).toBe(false)
    }
    expect(groundFloorOf('apartment-b-2f')).toBe('apartment-b-2f')
  })
})
