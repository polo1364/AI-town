import { describe, expect, it } from 'vitest'
import { stackBubbles, type BubbleSlot } from './bubbleLayout'

const slot = (id: string, x: number, bottom: number, width = 40, height = 16): BubbleSlot => ({ id, left: x - width / 2, right: x + width / 2, top: bottom - height, bottom })
const placedRects = (slots: BubbleSlot[], lifts: Map<string, number>) => slots.map((item) => ({ ...item, top: item.top - lifts.get(item.id)!, bottom: item.bottom - lifts.get(item.id)! }))
const overlaps = (a: BubbleSlot, b: BubbleSlot) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

describe('對話泡泡互相排開', () => {
  it('沒碰到的泡泡不動', () => {
    const lifts = stackBubbles([slot('a', 0, 100), slot('b', 100, 100), slot('c', 0, 40)], 2)
    expect([...lifts.values()]).toEqual([0, 0, 0])
  })

  it('疊在一起時，畫面下面（比較近）的泡泡不動，後面的往上移到它上方', () => {
    const lifts = stackBubbles([slot('back', 10, 95), slot('front', 0, 100)], 2)
    expect(lifts.get('front')).toBe(0)
    // front 的頂是 84，back 的底要在 82：往上移 13。
    expect(lifts.get('back')).toBe(13)
  })

  it('一群人擠在一起說話，排完後沒有任何兩個泡泡重疊', () => {
    const slots = Array.from({ length: 8 }, (_, index) => slot(`r${index}`, (index * 13) % 37, 100 - (index * 7) % 11, 30 + (index % 3) * 10, 14 + (index % 2) * 10))
    const lifts = stackBubbles(slots, 2)
    const rects = placedRects(slots, lifts)
    for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) expect(overlaps(rects[i], rects[j]), `${i}-${j}`).toBe(false)
    for (const lift of lifts.values()) expect(lift).toBeGreaterThanOrEqual(0)
  })
})
