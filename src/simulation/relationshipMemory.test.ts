import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { loadTown, saveTown } from '../town/townSave'
import { finishInteractions, startInteractions } from './interactions'
import { approach, bondOf, memoryLine, pairKey, readRelationships, remember } from './relationshipMemory'
import { createTownSimulation } from './townSimulation'

const project = createTownProject('memory-test')
function fixture() {
  const town = createTownSimulation(project, { seed: 11 })
  const [a, b] = town.residents
  function meet(after: number) {
    if (a.interaction) finishInteractions([a, b], a.interaction.until)
    town.timeMinutes += after
    for (const r of [a, b]) {
      r.sceneId = 'town-square'
      r.activity = 'visiting'
      r.position = { x: 10, y: 10 }
    }
    a.seekingId = b.id
    for (let i = 0; i < 100 && !a.interaction; i++) startInteractions(town, [a, b], town.timeMinutes, a.sceneId)
    expect(a.interaction?.kind).toBe('chat')
    return a.interaction
  }
  return { town, a, b, meet }
}

describe('居民共同回憶', () => {
  it('受助者下次見面先道謝，對話前的回憶不包含這次道謝', () => {
    const { town, a, b, meet } = fixture()
    remember(town, a.id, b.id, 'help')
    const before = { ...town }
    expect(approach(town, b.id, a.id)).toBeGreaterThan(approach(town, a.id, b.id))
    expect(meet(1440)?.topic).toContain('道謝')
    expect(b.speech?.text).toContain('幫忙')
    expect(b.interaction?.sharedHistory).toContain('對方幫過我')
    expect(b.interaction?.sharedHistory).not.toContain('道謝')
    expect(bondOf(before, a.id, b.id)?.help?.thanked).toBe(false)
    expect(bondOf(town, a.id, b.id)?.help?.thanked).toBe(true)
    expect(meet(1440)?.topic).not.toContain('道謝')
  })

  it('爭吵後先冷靜，普通招呼不會清除衝突，跨日後能和好', () => {
    const { town, a, b, meet } = fixture()
    remember(town, b.id, a.id, 'quarrel', '吵了一架')
    const cold = approach(town, a.id, b.id)
    expect(cold).toBeLessThan(1)
    remember(town, a.id, b.id, 'greeting')
    expect(meet(60)?.topic).not.toContain('言和')
    expect(bondOf(town, a.id, b.id)?.conflict).toBeDefined()
    expect(approach({ ...town, timeMinutes: town.timeMinutes + 4320 }, a.id, b.id)).toBeGreaterThanOrEqual(1)
    expect(meet(1440)?.topic).toContain('言和')
    expect(bondOf(town, a.id, b.id)?.conflict).toBeUndefined()
    expect(memoryLine(town, a.id, b)).toContain('已和好')
    expect(meet(1440)?.topic).not.toContain('言和')
  })

  it('造謠者主動道歉，雙方記得各自角色', () => {
    const { town, a, b, meet } = fixture()
    remember(town, b.id, a.id, 'slander')
    expect(memoryLine(town, a.id, b)).toContain('對方散播')
    expect(approach(town, a.id, b.id)).toBeLessThan(approach(town, b.id, a.id))
    meet(360)
    expect(b.speech?.text).toContain('對不起')
  })

  it('存檔不依賴日誌，接受舊進度並逐筆過濾損壞資料', () => {
    const { town, a, b } = fixture()
    let raw = ''
    const storage = { getItem: () => raw, setItem: (_: string, value: string) => { raw = value }, removeItem: () => { raw = '' } }
    const reload = () => {
      expect(saveTown(project, { simulation: town, events: [], endingDone: false }, storage)).toBe(true)
      return loadTown(project, storage)!.simulation
    }
    expect(bondOf(reload(), a.id, b.id)).toBeUndefined()
    for (const r of town.residents.slice(1)) remember(town, a.id, r.id, 'service')
    remember(town, a.id, b.id, 'help')
    expect(reload().relationships).toEqual(town.relationships)
    const key = pairKey(a.id, b.id)
    const bad = { ...town.relationships, [key]: { ...town.relationships![key], help: { at: 1, helper: 'unknown', thanked: false } } }
    const valid = readRelationships(bad, town.residents, town.timeMinutes)
    expect(valid[key]).toBeUndefined()
    expect(Object.keys(valid)).toHaveLength(town.residents.length - 2)
  })
})
