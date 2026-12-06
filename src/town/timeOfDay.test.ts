import { describe, expect, it } from 'vitest'
import { skyColor, townTimePhase } from './timeOfDay'

describe('townTimePhase', () => {
  it.each([
    [0, 'night'], [359, 'night'], [360, 'dawn'], [419, 'dawn'], [420, 'day'],
    [1079, 'day'], [1080, 'dusk'], [1139, 'dusk'], [1140, 'night'], [1440, 'night'],
  ] as const)('maps minute %i to %s', (minute, phase) => {
    expect(townTimePhase(minute)).toBe(phase)
  })

  it('wraps across days without changing the phase', () => {
    expect(townTimePhase(1800)).toBe('dawn')
  })
})

describe('skyColor', () => {
  it('is clear at midday, golden at sunrise, orange at sunset and deep blue at night', () => {
    expect(skyColor(12 * 60)).toBe('rgb(255, 255, 255)')
    expect(skyColor(6 * 60 + 30)).toBe('rgb(255, 208, 164)')
    expect(skyColor(18 * 60 + 15)).toBe('rgb(255, 186, 128)')
    expect(skyColor(23 * 60)).toBe('rgb(104, 118, 176)')
    expect(skyColor(2 * 60)).toBe(skyColor(23 * 60))
  })

  it('changes gradually, repeats every day and is gentler indoors', () => {
    const channels = (color: string) => color.match(/\d+/g)!.map(Number)
    for (let minute = 0; minute < 1440; minute += 1) {
      const [now, next] = [channels(skyColor(minute)), channels(skyColor(minute + 1))]
      for (let index = 0; index < 3; index += 1) expect(Math.abs(now[index] - next[index])).toBeLessThanOrEqual(3)
    }
    expect(skyColor(1440 * 3 + 400)).toBe(skyColor(400))
    expect(skyColor(23 * 60, true)).toBe('rgb(180, 187, 216)')
    expect(skyColor(12 * 60, true)).toBe('rgb(255, 255, 255)')
  })
})
