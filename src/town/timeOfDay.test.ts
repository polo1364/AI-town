import { describe, expect, it } from 'vitest'
import { townTimePhase } from './timeOfDay'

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
