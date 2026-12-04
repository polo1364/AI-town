import { expect, it } from 'vitest'
import { terrainContours } from './terrainContours'

it('joins adjacent cells into one antialiased outline and smooths tile corners', () => {
  const [outline] = terrainContours(['0,0', '1,0'], 24)
  expect(outline.length).toBe(24)
  expect(outline.some(({ x, y }) => x === 12 && y === 0)).toBe(false)
})

it('preserves disconnected terrain regions as separate outlines', () => {
  expect(terrainContours(['0,0', '4,4'], 24)).toHaveLength(2)
})

it('relaxes staircase banks into a gradual slope while pinning scene-edge points', () => {
  const keys = [1, 1, 2, 2, 3, 3].flatMap((width, y) => Array.from({ length: width }, (_, x) => `${x},${y}`))
  const bounds = { width: 6, height: 6 }
  const [stepped] = terrainContours(keys, 24, 0)
  const [relaxed] = terrainContours(keys, 24, 0, { relax: 12, bounds })
  const rightAt = (outline: Array<{ x: number; y: number }>, y: number) => Math.max(...outline.filter((point) => Math.abs(point.y - y) < 1e-6).map(({ x }) => x))
  // 右緣在 y=2 格處從 x=1 跳到 x=2；鬆弛後該轉角不再停在格線上。
  expect(stepped.some(({ x, y }) => x === 48 && y === 48)).toBe(true)
  expect(relaxed.some(({ x, y }) => x === 48 && y === 48)).toBe(false)
  expect(rightAt(relaxed, 0)).toBe(24)
})
