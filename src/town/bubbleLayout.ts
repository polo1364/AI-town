import type Konva from 'konva'

/**
 * 好幾個人同時說話、站得很近時，泡泡會疊在一起。
 * 從畫面最下面（離鏡頭最近）的泡泡開始擺：原本的位置被佔了，就往上移到擋住它的泡泡上方。
 * 回傳每個泡泡要往上移多少（沒被擋住是 0）；泡泡的尾巴會拉長，還是指著說話的人。
 */
export interface BubbleSlot {
  id: string
  /** 泡泡的左右範圍與上下範圍（沒有往上移時）。 */
  left: number
  right: number
  top: number
  bottom: number
}

export function stackBubbles(slots: readonly BubbleSlot[], gap: number): Map<string, number> {
  const order = [...slots].sort((a, b) => b.bottom - a.bottom || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const placed: Array<{ left: number; right: number; top: number; bottom: number }> = []
  const lifts = new Map<string, number>()
  for (const slot of order) {
    let lift = 0
    // 每次撞到一個就移到它上面，再檢查一次；最多移過所有已經擺好的泡泡。
    for (let tries = 0; tries <= placed.length; tries += 1) {
      const top = slot.top - lift
      const bottom = slot.bottom - lift
      const hit = placed.find((other) => other.left < slot.right && other.right > slot.left && other.top < bottom + gap && other.bottom > top - gap)
      if (!hit) break
      lift = slot.bottom - (hit.top - gap)
    }
    placed.push({ left: slot.left, right: slot.right, top: slot.top - lift, bottom: slot.bottom - lift })
    lifts.set(slot.id, lift)
  }
  return lifts
}

/** 泡泡往上移 lift（和別人的泡泡重疊時）：框和字整組上移，尾巴拉長，還是指著說話的人的頭頂。 */
export function liftBubble(bubble: Konva.Group, lift: number) {
  if (bubble.getAttr('bubbleLift') === lift) return
  bubble.setAttr('bubbleLift', lift)
  bubble.findOne<Konva.Group>('.bubble-content')?.y(-lift)
  const bottom = bubble.getAttr('bubbleBottom') as number
  const size = bubble.getAttr('tailSize') as number
  const tip = bottom + size
  const base = bottom - lift - size
  // 移得越高，尾巴越窄，看起來像一根指著人的小尖角。
  const half = lift > 0 ? size * 0.7 : size
  bubble.findOne<Konva.Line>('.bubble-tail')?.points([-half, base, 0, tip, half, base])
}
