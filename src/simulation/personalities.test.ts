import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { ENDING_MINUTE, endingDue, townEnding, townMetrics, type TownMetrics } from './endings'
import { isVillain, NEUTRAL_TRAITS, ORIGINAL_PERSONALITIES, PERSONALITIES, PERSONALITY_GROUPS, personalityFor, randomPersonalities, isPersonalityId, traitTags, uniquePersonalities } from './personalities'
import { newcomerDefinitions, residentDefinitions } from './residents'
import { createTownSimulation, stayMinutes, tickTownSimulation } from './townSimulation'

const project = createTownProject('personality-test')
const ids = [...residentDefinitions, ...newcomerDefinitions].map(({ id }) => id)
const everyone = (personality: string) => Object.fromEntries(ids.map((id) => [id, personality]))

function runDay(personalities?: Record<string, string>) {
  let state = createTownSimulation(project, { seed: 4242, personalities })
  for (let second = 0; second < 720; second += 1) state = tickTownSimulation(state, project, 1)
  return state
}

describe('personality database', () => {
  it('has many distinct, well-formed personalities', () => {
    expect(PERSONALITIES.length).toBeGreaterThanOrEqual(120)
    expect(new Set(PERSONALITIES.map(({ id }) => id)).size).toBe(PERSONALITIES.length)
    for (const personality of PERSONALITIES) {
      expect(personality.persona.length).toBeLessThanOrEqual(40)
      expect(personality.lines.length).toBeGreaterThan(0)
      expect(personality.thoughts.length).toBeGreaterThan(0)
      for (const value of Object.values(personality.traits)) expect(Math.abs(value)).toBeLessThanOrEqual(2)
    }
    for (const id of ids) expect(ORIGINAL_PERSONALITIES[id], id).toBeDefined()
  })

  it('puts every personality in exactly one menu group', () => {
    const grouped = PERSONALITY_GROUPS.flatMap(({ ids }) => ids)
    expect(new Set(grouped).size).toBe(grouped.length)
    expect([...grouped].sort()).toEqual(PERSONALITIES.map(({ id }) => id).sort())
    const villains = PERSONALITY_GROUPS.find(({ label }) => label.includes('壞心眼'))!.ids
    expect([...villains].sort()).toEqual(PERSONALITIES.filter(isVillain).map(({ id }) => id).sort())
  })

  it('randomizes everyone with different personalities and falls back to the original', () => {
    let seed = 1
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const chosen = randomPersonalities(ids, random)
    expect(Object.keys(chosen)).toEqual(ids)
    expect(new Set(Object.values(chosen)).size).toBe(ids.length)
    expect(Object.values(chosen).every(isPersonalityId)).toBe(true)
    expect(personalityFor('lin', 'original')).toBe(ORIGINAL_PERSONALITIES.lin)
    expect(personalityFor('lin', 'no-such-personality')).toBe(ORIGINAL_PERSONALITIES.lin)
    expect(personalityFor('lin', 'hothead').id).toBe('hothead')
  })

  it('has villains, pushovers, saints and extremes, and every new resident has their own personality', () => {
    const villains = PERSONALITIES.filter(isVillain).map(({ id }) => id)
    expect(villains).toEqual(expect.arrayContaining(['schemer', 'bully', 'trickster', 'liar', 'sticky', 'jealous', 'greedy', 'twofaced', 'selfish']))
    for (const id of ['pushover', 'saint']) expect(PERSONALITIES.find((personality) => personality.id === id)!.traits.malice).toBe(-2)
    for (const id of ['volcano', 'hermit', 'hyper', 'drama', 'glass', 'control', 'paranoid']) expect(PERSONALITIES.some((personality) => personality.id === id)).toBe(true)
    expect(traitTags(PERSONALITIES.find(({ id }) => id === 'schemer')!.traits)).toContain('壞心眼')
    for (const id of ['hu', 'bao', 'wei']) expect(isVillain(ORIGINAL_PERSONALITIES[id]), id).toBe(true)
    expect(isVillain(ORIGINAL_PERSONALITIES.mi)).toBe(false)
  })

  it('gives each personality to only one resident per game', () => {
    expect(uniquePersonalities(['lin', 'yu', 'chen', 'an'], { lin: 'schemer', yu: 'schemer', chen: 'original', an: 'original' }))
      .toEqual({ lin: 'schemer', yu: 'original', chen: 'original', an: 'original' })
    const many = Array.from({ length: PERSONALITIES.length + 3 }, (_, index) => `r${index}`)
    const chosen = Object.values(randomPersonalities(many)).filter((id) => id !== 'original')
    expect(new Set(chosen).size).toBe(chosen.length)
  })
})

describe('personalities change how the town lives', () => {
  it('keeps the plain simulation free of personality state', () => {
    const state = createTownSimulation(project, { seed: 1 })
    expect(state.personalities).toBeUndefined()
    expect(state.stats).toBeUndefined()
    expect(stayMinutes(state, 'lin', { activity: 'working', durationMinutes: 60 })).toBe(60)
  })

  it('makes hot-tempered towns quarrel and shy towns quiet', () => {
    const hot = runDay(everyone('hothead'))
    const sunny = runDay(everyone('sunny'))
    const shy = runDay(everyone('shy'))
    const total = (state: typeof hot, key: 'chats' | 'quarrels') => Object.values(state.stats!).reduce((sum, stats) => sum + stats[key], 0)
    expect(total(hot, 'quarrels')).toBeGreaterThan(0)
    expect(hot.journal.some(({ kind, text }) => kind === 'quarrel' && text.includes('吵了一架'))).toBe(true)
    expect(total(sunny, 'quarrels')).toBe(0)
    expect(total(sunny, 'chats')).toBeGreaterThan(total(shy, 'chats') * 2)
    expect(sunny.journal.some(({ kind, text }) => kind === 'thought' && text.includes('心想'))).toBe(true)

  }, 20000)

  it('lets diligent residents work longer and homebodies visit less', () => {
    const state = createTownSimulation(project, { seed: 1, personalities: { lin: 'workaholic', yu: 'lazy', an: 'shy' } })
    expect(stayMinutes(state, 'lin', { activity: 'working', durationMinutes: 100 })).toBeGreaterThan(100)
    expect(stayMinutes(state, 'yu', { activity: 'working', durationMinutes: 100 })).toBeLessThan(100)
    expect(stayMinutes(state, 'an', { activity: 'visiting', durationMinutes: 100 })).toBeLessThan(100)
  })
})

describe('town endings', () => {
  const base: TownMetrics = {
    days: 5, residents: 8, averageFriendship: 35, chats: 90, quarrels: 1, told: 10, greetings: 20, impulses: 60,
    bestPair: { ids: ['lin', 'xia'], value: 80 }, worstPair: null, loneliest: { id: 'an', best: 40 },
    schemes: 0, mostChats: null, mostQuarrels: null, mostTold: null, mostSchemes: null, traits: { ...NEUTRAL_TRAITS },
  }
  const ending = (changes: Partial<TownMetrics>) => townEnding({ ...base, ...changes }).id

  it('ends on the last evening of the chosen length', () => {
    expect(endingDue({ gameDays: null, timeMinutes: 99999 })).toBe(false)
    expect(endingDue({ gameDays: 3, timeMinutes: 2 * 1440 + ENDING_MINUTE - 1 })).toBe(false)
    expect(endingDue({ gameDays: 3, timeMinutes: 2 * 1440 + ENDING_MINUTE })).toBe(true)
  })

  it('picks different endings for different towns', () => {
    expect(ending({})).toBe('calm')
    expect(ending({ quarrels: 10 })).toBe('feud')
    expect(ending({ averageFriendship: 50 })).toBe('family')
    expect(ending({ averageFriendship: 20, chats: 20 })).toBe('lonely')
    expect(ending({ loneliest: { id: 'an', best: 10 } })).toBe('leaving')
    expect(ending({ traits: { ...NEUTRAL_TRAITS, gossip: 1 } })).toBe('gossip')
    expect(ending({ traits: { ...NEUTRAL_TRAITS, diligence: 1 } })).toBe('thriving')
    expect(ending({ traits: { ...NEUTRAL_TRAITS, energy: -1, diligence: -0.5 } })).toBe('slow')
    expect(ending({ chats: 150 })).toBe('lively')
    expect(ending({ bestPair: { ids: ['lin', 'xia'], value: 100 } })).toBe('pair')
    expect(ending({ schemes: 9, mostSchemes: { id: 'hu', count: 6 }, averageFriendship: 25 })).toBe('shadow')
    expect(ending({ schemes: 9, mostSchemes: { id: 'hu', count: 6 }, averageFriendship: 45 })).toBe('united')
  })

  it('measures a real town', () => {
    const state = runDay(everyone('original'))
    const metrics = townMetrics(state)
    expect(metrics.residents).toBeGreaterThan(3)
    expect(metrics.chats).toBeGreaterThan(0)
    expect(townEnding(metrics, (id) => id).title.length).toBeGreaterThan(0)
  })
})
