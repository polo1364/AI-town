import type { ResidentFacing } from './residentMotion'

type Point = readonly [number, number]
// 96 × 144 圖格中的掌心。正面與背面分靜止、左步、右步，側面兩步共用並左右鏡射。
export const umbrellaHands: Record<string, readonly [Point, Point, Point, Point, Point, Point, Point, Point]> = {
  lin: [[28, 91], [28, 80], [25, 89], [47, 90], [27, 79], [27, 90], [25, 83], [25, 86]],
  yu: [[28, 91], [25, 81], [23, 90], [42, 88], [24, 72], [28, 90], [26, 83], [25, 89]],
  chen: [[28, 94], [27, 83], [25, 90], [49, 91], [22, 74], [27, 94], [26, 88], [25, 94]],
  an: [[68, 90], [69, 84], [69, 90], [46, 89], [28, 81], [28, 90], [25, 80], [27, 90]],
  mu: [[28, 93], [28, 84], [25, 89], [46, 91], [24, 75], [27, 91], [26, 86], [26, 91]],
  xia: [[29, 92], [27, 86], [27, 88], [52, 92], [23, 71], [28, 91], [27, 85], [24, 88]],
  mayor: [[26, 94], [26, 86], [23, 91], [45, 90], [22, 74], [26, 92], [24, 86], [24, 93]],
  bo: [[23, 94], [25, 82], [20, 92], [46, 90], [21, 71], [23, 95], [20, 86], [20, 93]],
  mei: [[28, 91], [28, 78], [26, 88], [45, 90], [24, 74], [28, 90], [27, 82], [27, 89]],
  tie: [[23, 93], [26, 81], [21, 92], [48, 90], [21, 74], [24, 92], [21, 86], [21, 92]],
  qin: [[27, 92], [29, 82], [26, 89], [44, 89], [22, 75], [27, 91], [24, 86], [25, 91]],
  le: [[28, 91], [29, 80], [26, 87], [45, 90], [22, 74], [27, 91], [24, 86], [24, 90]],
  hai: [[26, 93], [27, 81], [23, 87], [45, 89], [27, 70], [24, 90], [23, 84], [21, 90]],
  kui: [[30, 94], [30, 85], [27, 90], [45, 92], [24, 75], [28, 92], [26, 89], [28, 92]],
  sen: [[29, 94], [28, 85], [24, 92], [45, 90], [26, 77], [27, 93], [25, 88], [25, 92]],
  hu: [[75, 93], [74, 89], [74, 85], [50, 91], [22, 71], [27, 94], [24, 89], [22, 90]],
  bao: [[30, 89], [32, 79], [29, 87], [51, 89], [26, 77], [29, 88], [27, 80], [26, 87]],
  wei: [[29, 94], [28, 85], [25, 90], [50, 92], [23, 77], [28, 94], [26, 89], [26, 92]],
  mi: [[28, 94], [26, 86], [26, 90], [45, 89], [24, 75], [26, 92], [24, 88], [24, 92]],
  zheng: [[29, 91], [27, 82], [25, 90], [49, 88], [22, 77], [28, 90], [25, 89], [25, 90]],
  yong: [[29, 93], [28, 82], [25, 91], [46, 91], [22, 76], [28, 92], [24, 88], [24, 91]],
  lun: [[28, 94], [28, 85], [25, 89], [42, 91], [23, 73], [27, 94], [25, 87], [25, 94]],
}

export function umbrellaGrip(id: string, facing: ResidentFacing, frame: number) {
  const hands = umbrellaHands[id] ?? umbrellaHands.lin
  // 抱書的手不換邊，第三步空手擺向身後。林的右向步幀也不是左向的鏡像。
  if (id === 'an' && frame === 3 && (facing === 'left' || facing === 'right')) {
    return { x: facing === 'left' ? 24 : -24, y: -64 }
  }
  if (id === 'lin' && facing === 'right' && frame % 2) return { x: 23, y: -71 }
  const step = frame === 1 ? 1 : frame === 3 ? 2 : 0
  const index = facing === 'down' ? step : facing === 'up' ? 5 + step : step ? 4 : 3
  const [x, y] = hands[index]
  return { x: facing === 'right' ? 48 - x : x - 48, y: y - 144 }
}

// 上半段藏在頭髮、帽子後方，握把與手指留在衣袖前方。
export function drawUmbrellaPole(ctx: CanvasRenderingContext2D, id: string, facing: ResidentFacing, frame: number, height: number, front: boolean) {
  const { x, y } = umbrellaGrip(id, facing, frame)
  const side = Math.abs(x) > 6 ? Math.sign(x) : facing === 'right' ? 1 : -1
  const top = side * 32
  ctx.save()
  ctx.scale(height / 144, height / 144)
  ctx.strokeStyle = '#5b4a33'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  const length = front ? 11 : y + 164
  ctx.moveTo(x + (top - x) * length / (y + 164), y - length)
  ctx.lineTo(x, y)
  if (front) {
    ctx.scale(side, 1)
    ctx.arc(side * x + 4, y + 3, 4, Math.PI, 0, true)
  }
  ctx.stroke()
  if (front) {
    ctx.fillStyle = id === 'le' ? '#aa6939' : '#eaa56b'
    ctx.strokeStyle = '#74391e'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(side * x, y, 4, 3.5, 0, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
