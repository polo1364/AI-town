import { describe, expect, it } from 'vitest'

import { rotateCollisionRect, rotatedBounds, rotatePoint } from './rotation'

describe('cardinal rotation geometry', () => {
  it('rotates integer points around the origin', () => {
    expect(rotatePoint({ x: 2, y: 1 }, 0)).toEqual({ x: 2, y: 1 })
    expect(rotatePoint({ x: 2, y: 1 }, 90)).toEqual({ x: -1, y: 2 })
    expect(rotatePoint({ x: 2, y: 1 }, 180)).toEqual({ x: -2, y: -1 })
    expect(rotatePoint({ x: 2, y: 1 }, 270)).toEqual({ x: 1, y: -2 })
  })

  it.each([
    [0, { x: -3, y: -2, width: 6, height: 2 }],
    [90, { x: 0, y: -3, width: 2, height: 6 }],
    [180, { x: -3, y: 0, width: 6, height: 2 }],
    [270, { x: -2, y: -3, width: 2, height: 6 }],
  ] as const)('rotates non-square bounds around their anchor at %i degrees', (rotation, expected) => {
    expect(rotatedBounds(6, 2, { x: 3, y: 2 }, rotation)).toEqual(expected)
  })

  it('rotates collision edges around the asset anchor', () => {
    expect(rotateCollisionRect(
      { x: 0, y: 1, width: 4, height: 1 },
      { x: 2, y: 2 },
      90,
    )).toEqual({ x: 0, y: -2, width: 1, height: 4 })
  })

  it.each([
    [0, { x: -1, y: -1, width: 2, height: 1 }],
    [90, { x: 0, y: -1, width: 1, height: 2 }],
    [180, { x: -1, y: 0, width: 2, height: 1 }],
    [270, { x: -1, y: -1, width: 1, height: 2 }],
  ] as const)('rotates a 2 by 1 collision rectangle at %i degrees', (rotation, expected) => {
    expect(rotateCollisionRect(
      { x: 0, y: 0, width: 2, height: 1 },
      { x: 1, y: 1 },
      rotation,
    )).toEqual(expected)
  })
})
