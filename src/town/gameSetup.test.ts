import { describe, expect, it } from 'vitest'
import { alternateAis, defaultSetup, loadSetup, SETUP_RESIDENT_IDS } from './gameSetup'

const memory = (value: unknown) => ({ getItem: () => JSON.stringify(value), setItem: () => undefined })

describe('game setup', () => {
  it('splits the residents between Claude and DeepSeek by default', () => {
    const ais = defaultSetup().ais
    expect(Object.keys(ais)).toEqual(SETUP_RESIDENT_IDS)
    expect(ais[SETUP_RESIDENT_IDS[0]]).toBe('claude')
    expect(ais[SETUP_RESIDENT_IDS[1]]).toBe('deepseek')
    expect(alternateAis(['a', 'b', 'c'])).toEqual({ a: 'claude', b: 'deepseek', c: 'claude' })
  })

  it('keeps saved AI choices, drops unknown ones and gives each personality to one resident only', () => {
    const [first, second] = SETUP_RESIDENT_IDS
    const setup = loadSetup(memory({ ais: { [first]: 'deepseek', [second]: 'gpt' }, personalities: { [first]: 'schemer', [second]: 'schemer' }, gameDays: 5 }))
    expect(setup.ais[first]).toBe('deepseek')
    expect(setup.ais[second]).toBe('deepseek')
    expect(setup.personalities[first]).toBe('schemer')
    expect(setup.personalities[second]).toBe('original')
    expect(setup.gameDays).toBe(5)
  })
})

describe('automatic AI assignment for a new game', () => {
  it('splits residents evenly between the two AIs, or gives everyone the only one that is set up', async () => {
    const { randomAis } = await import('./gameSetup')
    let seed = 7
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const both = Object.values(randomAis(SETUP_RESIDENT_IDS, ['claude', 'deepseek'], random))
    expect(Math.abs(both.filter((ai) => ai === 'claude').length - both.filter((ai) => ai === 'deepseek').length)).toBeLessThanOrEqual(1)
    expect(new Set(Object.values(randomAis(SETUP_RESIDENT_IDS, ['deepseek'], random)))).toEqual(new Set(['deepseek']))
    expect(new Set(Object.values(randomAis(SETUP_RESIDENT_IDS, ['claude'], random)))).toEqual(new Set(['claude']))
    expect(Object.values(randomAis(['a', 'b'], [], random)).sort()).toEqual(['claude', 'deepseek'])
  })
})
