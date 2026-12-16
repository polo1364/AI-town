import { eastActivities, leisureSpots } from '../domain/townProject'
import type { ResidentState } from '../simulation/townSimulation'
import { POSE_PIVOT, rodTipOf, type ActionPose } from './actionPoses'
import { isRowingAction, walkFrameCrop } from './residentMotion'

export type LeisureKind = (typeof leisureSpots)[number]['id'] | (typeof eastActivities)[number]['id']

/** 從跑道中點出發，折返時減速，12 秒回到原位。位移與步幅共用同一個時鐘。 */
export function trackStride(seconds: number) {
  const phase = seconds * Math.PI / 6
  const x = 108 * Math.sin(phase)
  const speed = Math.cos(phase)
  const stride = (108 - Math.abs(x)) / 7
  return { x, facing: speed > 0 ? 'right' as const : 'left' as const,
    frame: Math.abs(speed) < 0.12 ? 1 : Math.floor(speed > 0 ? (x + 108) / 7 : (108 - x) / 7) % 4,
    lift: 18 * Math.abs(speed * Math.sin(Math.PI * stride / 2)) }
}
type Point = { x: number; y: number }
export interface LeisureFrame {
  kind: LeisureKind
  seconds: number
  mirror: boolean
  water?: Point
  seated: boolean
}

// 行程到站後可能換成地圖物件上的互動文字。
export function leisureFor(
  resident: Pick<ResidentState, 'activity' | 'currentAction' | 'path' | 'travel'>,
  action: ActionPose | null,
): LeisureKind | null {
  if (
    resident.path.length ||
    resident.travel?.stage === 'riding' ||
    ['walking', 'waiting', 'chatting'].includes(resident.activity)
  )
    return null
  const text = resident.currentAction
  if (action?.kind === 'fish') return 'fish'
  if (isRowingAction(text)) return 'row'
  if (resident.activity !== 'visiting') return null
  const show = eastActivities.find(({ action }) => text.includes(action))
  if (show) return show.id
  if (/野餐/.test(text)) return 'picnic'
  if (/松風山|山頂.*看風景/.test(text)) return 'hike'
  if (/逛.*攤|市集街|小吃推車/.test(text)) return 'shop'
  if (/鏡湖散步|湖邊散散?步|湖邊長椅/.test(text)) return 'stroll'
  return null
}

// 各圖集的肩寬、膝上手指下緣、站姿袖口、嘴部高度及釣竿握點（192 × 288 格內座標）。
type ArmFit = readonly [shoulder: number, fingertips: number, cuff: number, mouth: number, grip: number, sleeve: string]
export const armFits: Readonly<Record<string, ArmFit>> = {
  lin: [28, 209, 141, 106, 87, '#f7d0a2'],
  yu: [30, 204, 141, 110, 83, '#f7cda8'],
  chen: [31, 208, 147, 108, 86, '#d8ae89'],
  an: [27, 201, 178, 109, 85, '#97483d'],
  mu: [29, 208, 147, 105, 88, '#565c3b'],
  xia: [28, 198, 166, 106, 84, '#c98a40'],
  mayor: [33, 211, 146, 103, 87, '#ecbf8b'],
  bo: [39, 204, 144, 101, 80, '#f1c098'],
  mei: [27, 201, 165, 108, 86, '#465438'],
  tie: [39, 205, 140, 104, 85, '#ac5835'],
  qin: [30, 202, 167, 107, 87, '#a87786'],
  le: [32, 201, 143, 105, 82, '#d8ab6d'],
  hai: [34, 207, 148, 114, 82, '#efca98'],
  kui: [28, 206, 148, 108, 87, '#ba9276'],
  sen: [35, 211, 144, 106, 83, '#d8a170'],
  hu: [32, 209, 166, 104, 81, '#85411e'],
  bao: [29, 207, 145, 105, 88, '#bd672c'],
  wei: [29, 209, 165, 109, 85, '#d9a9aa'],
  mi: [27, 211, 145, 109, 86, '#e9bb8b'],
  zheng: [31, 206, 171, 107, 88, '#3e3a40'],
  yong: [30, 208, 163, 109, 86, '#c48126'],
  lun: [29, 211, 149, 110, 86, '#745038'],
}

// 線輪固定在竿柄上，曲柄繞輪心運動，最小手距為 30 - 8 = 22。
export function reelGrip(x: number, y: number, angle: number, turn: number) {
  const rx = x - 30 * Math.cos(angle)
  const ry = y - 30 * Math.sin(angle)
  return { rx, ry, hx: rx + 8 * Math.cos(turn), hy: ry + 8 * Math.sin(turn) }
}

const T = 2 * Math.PI,
  S = Math.sin,
  C = Math.cos

function ease(t: number, a: number, b: number) {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

// 手掌離開膝蓋時先展肘，揮到高處才抬肘。水平距離從身體中線起算。
export function seatedArm(fit: ArmFit, picnic: boolean, tea: boolean, lift: number, wave: number, sway: number) {
  const [shoulder, fingertips, , mouth] = fit
  // 杯身從杯耳向內延伸 32 px；放回膝上時替另一手留出空間。
  const restX = Math.max(shoulder * 0.73, picnic ? 26 : 0)
  const reach = restX + (19 - restX) * lift + 3 * S(Math.PI * lift)
  const bend = lift + wave
  return {
    handX: reach + ease(wave, 0.48, 1) * (44 + 10 * sway),
    handY: fingertips - 12 + lift * (mouth + (tea ? 8 : 18) - (fingertips - 12)) - wave * 78,
    elbowX: shoulder + 11 + 4 * bend + 14 * S(Math.PI * bend),
    elbowY: 165 - 24 * lift + 6 * wave - 19 * wave ** 5,
  }
}

// 在角色圖集的座標內操作，外層 Konva 負責地圖平移、縮放與遮擋。
export function drawLeisure(
  c: CanvasRenderingContext2D,
  frame: LeisureFrame,
  id: string,
  sheet: HTMLImageElement,
  height: number,
) {
  const { kind, seconds, mirror, water, seated } = frame
  const t = seconds % 12
  const cell = sheet.width / 4
  const pose = () => c.drawImage(sheet, kind === 'fish' ? cell * 3 : 0, 0, cell, sheet.height, 0, 0, 192, 288)
  function dot(x: number, y: number, a: number, b: number, col: string) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, a, b, 0, 0, T)
    c.fill()
  }
  function line(x: number, y: number, X: number, Y: number, col: string, w: number) {
    c.strokeStyle = col
    c.lineWidth = w
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  const fit = armFits[id] ?? armFits.lin
  const [shoulder, fingertips, cuffY, , grip, sleeve] = fit
  const dark = id === 'le'
  const outline = dark ? '#402216' : '#74391e'
  const skin = dark ? '#aa6939' : '#eaa56b'
  const light = dark ? '#d09457' : '#ffd4a0'

  // 局部原點即握點；手指包住握柄，張手與指向則沿手腕方向伸展。
  function hand(
    x: number,
    y: number,
    angle: number,
    size: number,
    side: number,
    gesture: 'hold' | 'wave' | 'point' | 'rest' = 'hold',
  ) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(size * side, size)
    dot(0, 0, 9, 9.4, outline)
    dot(0, 0, 7.9, 8.2, skin)
    dot(-1, -1, 6.5, 5.6, light)
    const open = gesture !== 'hold'
    for (let i = 0; i < 4; i++) {
      const u = i - 1.5
      const length =
        gesture === 'wave'
          ? 14 - Math.abs(u) * 2
          : gesture === 'point' && i === 0
            ? 19
            : gesture === 'rest'
              ? 10 - Math.abs(u)
              : 5.2
      const end = u * (gesture === 'wave' ? 5.6 : 3.8)
      const base = open ? -2 : 3
      line(u * 3.65, base, end, -length, outline, 4.7)
      line(u * 3.65, base, end, -length, skin, 3.6)
      line(u * 3.65, base - 1, end, -length + 0.6, light, 2.4)
    }
    const spread = gesture === 'wave' ? 11 : 7
    limb(-6, 3, -spread, gesture === 'wave' ? -3 : -4, 4.3, outline, skin, light)
    c.restore()
  }
  function ring(x: number, y: number, p: number, s: number) {
    c.strokeStyle = 'rgba(247,255,243,' + (1 - p) * 0.92 + ')'
    c.lineWidth = 3
    c.beginPath()
    c.ellipse(x, y, 4 + p * s, 2 + p * s * 0.31, 0, 0, T)
    c.stroke()
  }

  // 每段動作共用同一個 12 秒循環，暫停時手和道具一起停住。
  function hold(t: number, a: number, b: number, d: number, e: number) {
    return ease(t, a, b) - ease(t, d, e)
  }
  function pivot(x: number, y: number, r: number) {
    c.translate(x, y)
    c.rotate(r)
    c.translate(-x, -y)
  }
  function part(path: string, paint: () => void) {
    c.save()
    c.clip(new Path2D(path))
    paint()
    c.restore()
  }
  function limb(x: number, y: number, X: number, Y: number, w: number, edge: string, shade: string, lit: string) {
    line(x, y, X, Y, edge, w + 2)
    line(x, y, X, Y, shade, w)
    line(x, y - 1, X, Y - 1, lit, w * 0.62)
  }
  // 將原圖袖口、前臂對齊移動中的兩個關節。
  function segment(
    paint: () => void,
    x: number,
    y: number,
    X: number,
    Y: number,
    a: number,
    b: number,
    A: number,
    B: number,
    width: number,
    pad: number,
  ) {
    c.save()
    c.translate(a, b)
    c.rotate(Math.atan2(B - b, A - a))
    c.scale(Math.hypot(A - a, B - b) / Math.hypot(X - x, Y - y), 1)
    c.beginPath()
    c.roundRect(-pad, -width, Math.hypot(X - x, Y - y) + 2 * pad, width * 2, width)
    c.clip()
    c.rotate(-Math.atan2(Y - y, X - x))
    c.translate(-x, -y)
    paint()
    c.restore()
  }
  function splash(t: number, at: number, x: number, y: number) {
    let v = (t - at) / 0.78
    if (v <= 0 || v >= 1) return
    ring(x, y, v, 64)
    for (let i = 0; i < 11; i++)
      dot(x + (i - 5) * 10 * v, y - 4 * v * (1 - v) * (22 + 33 * Math.abs(S(i * 7))), 3 - v * 2, 5 - 3 * v, '#efffff')
  }
  function carp(t: number, fx: number, fy: number, angle: number) {
    c.save()
    c.translate(fx, fy)
    c.rotate(angle)
    c.save()
    c.translate(-12, 0)
    c.scale(0.84 + 0.16 * S(t * T * 5), 1)
    c.translate(12, 0)
    c.fillStyle = '#ee7228'
    c.strokeStyle = '#96421e'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(-12, 0)
    c.lineTo(-32, -12)
    c.lineTo(-29, 0)
    c.lineTo(-32, 12)
    c.closePath()
    c.fill()
    c.stroke()
    c.restore()
    c.beginPath()
    c.moveTo(-14, -6)
    c.lineTo(-11, -15)
    c.quadraticCurveTo(-1, -15, 7, -8)
    c.fillStyle = '#ffb331'
    c.fill()
    c.stroke()
    dot(0, 0, 22, 11, '#994321')
    dot(0, 0, 20, 9, '#ff9335')
    dot(2, 4, 16, 4, '#ffe3a3')
    dot(11, -2, 3, 3, '#332316')
    dot(12, -3, 1, 1, 'white')
    for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) dot(-13 + k * 4 + (j % 2) * 2, -5 + j * 3, 1.7, 1.1, '#ffd55b')
    dot(-3, 3, 6, 3, '#ce5722')
    dot(-2, 2, 5, 2, '#ffb338')
    line(3, -7, 10, -6, '#fff2b9', 1.4)
    c.restore()
  }

  function fish(t: number) {
    // 以地圖上第一個水格定位落點，收線時往岸邊拉。
    const pivot = POSE_PIVOT.fish
    const dx = water ? ((water.x * 288) / height) * (mirror ? -1 : 1) + pivot.x + 122 : 0
    const surface = water ? (water.y * 288) / height + pivot.y : 237

    const wind = hold(t, 0, 0.86, 0.86, 1.47),
      cast = hold(t, 0.9, 1.48, 2.2, 2.88)
    const bite = hold(t, 4.1, 4.6, 4.78, 5.2),
      pull = hold(t, 4.7, 5.2, 5.28, 6.2) + hold(t, 7.6, 8.55, 9.52, 10.7)
    const reel = hold(t, 5, 5.5, 7.6, 8.18),
      land = ease(t, 7.68, 8.6),
      drop = ease(t, 9.5, 10.36)
    const lean = 0.09 * wind - 0.13 * cast + 0.15 * pull - 0.055 * bite + 0.023 * S((T * t) / 3)
    part('M0 186 L115 181 L180 192 V288 H0Z', pose)
    c.save()
    c.translate(130, 190)
    c.rotate(lean)
    c.translate(-130, -190)
    part('M82 25 H190 V196 L131 194 L113 183 L98 181 L100 152 L107 141 L99 129Z', pose)
    c.restore()
    // 一手握竿，一手追隨捲線器。竿長與初始角度取自各自圖集。
    const gx = grip - 6 + 4 * wind - 12 * cast + 4 * pull + 2 * S(t * T) * reel,
      gy = 154 - 14 * wind + 10 * cast - 19 * pull + 5 * bite + 2 * S((t * T) / 3)
    const tip = rodTipOf(id)
    const length = Math.hypot(tip.x - grip, tip.y - 154)
    const r =
      Math.atan2(tip.y - 154, tip.x - grip) + 0.6 * wind - 0.64 * cast + 0.54 * pull - 0.18 * bite + 0.06 * reel * S(t * T)
    const tx = gx + length * C(r),
      ty = gy + length * S(r)
    const flight = ease(t, 0.94, 2.2),
      reset = ease(t, 10.36, 12),
      take = ease(t, 5, 7.98)
    const air = 1 - flight + reset,
      arc = 4 * flight * (1 - flight)
    let x = (-122 + dx + (111 - dx * 0.55) * take + 6 * S((t * T) / 3) + 14 * bite) * (1 - air) + (tx - 6 - wind * 33) * air
    let y = (surface + 2 * S(t * T) + 13 * bite) * (1 - air) + (ty + 90) * air - 96 * arc
    x += (tx - 12 + 6 * S(t * T) - x) * (land - drop)
    y += (ty + 83 - y) * (land - drop)
    c.beginPath()
    c.moveTo(tx, ty)
    c.quadraticCurveTo((tx + x) / 2 + 15 * (1 - reel - pull * 0.5), (ty + y) / 2 + 24 * air - 50 * arc, x, y)
    c.strokeStyle = '#233f38'
    c.lineWidth = 3
    c.stroke()
    if ((t > 2.2 && t < 7.98) || (t > 10.3 && t < 10.7))
      for (let i = 0; i < 2; i++) ring(x, surface, (t * 0.75 + i * 0.5) % 1, 40 + 25 * bite)
    splash(t, 2.2, -128 + dx, surface)
    splash(t, 4.46, -106 + dx, surface)
    splash(t, 7.87, -8 + dx * 0.45, surface)
    splash(t, 10.22, -8 + dx * 0.45, surface)
    line(x, y - 17, x, y + 3, '#533e21', 2)
    dot(x, y - 4, 5, 8, '#fffbe0')
    dot(x, y - 8, 5, 5, '#e63019')
    if (t > 7.72 && t < 10.46) {
      const a = -1.51 + 0.29 * S(t * 19) + 1.2 * drop
      c.save()
      c.beginPath()
      c.rect(-1500, -1500, 3000, 1509 + surface)
      c.clip()
      line(x, y, x, y + 17, '#23443b', 1)
      carp(t, x - 20 * C(a), y + 17 - 20 * S(a), a)
      c.restore()
    }
    const jump = (t - 4.22) / 0.92
    if (jump > 0 && jump < 1)
      carp(t, -159 + dx + 97 * jump, surface - 235 * jump * (1 - jump), Math.atan2(235 * (2 * jump - 1), 97))
    splash(t, 4.22, -159 + dx, surface)
    splash(t, 5.1, -62 + dx, surface)
    segment(pose, 122, 178, 94, 171, 117, 161, gx, gy, 8, 4)
    const bx = gx - 34 * C(r),
      by = gy - 34 * S(r)
    c.beginPath()
    c.moveTo(gx, gy)
    c.quadraticCurveTo(gx + 61 * C(r) - 13 * pull, gy + 61 * S(r), tx, ty)
    c.strokeStyle = '#482915'
    c.lineWidth = 5
    c.stroke()
    c.lineWidth = 2.4
    c.strokeStyle = '#d89749'
    c.stroke()
    line(gx, gy, bx, by, '#623114', 8)
    hand(gx, gy, r + Math.PI / 2, 1, 1)
    const { rx, ry, hx, hy } = reelGrip(gx, gy, r, T * 5 * ease(t, 5, 8.1))
    dot(rx, ry, 11, 11, '#522f17')
    dot(rx, ry, 9, 9, '#ebbc67')
    dot(rx, ry, 6, 6, '#74492a')
    line(rx, ry, hx, hy, '#ffe59b', 3)
    const elbow = 129 + lean * 20 + 6 * cast + 6 * bite
    line(elbow, 176, hx, hy, cuffY > 160 ? sleeve : skin, 14)
    segment(pose, 129, 180, 100, 172, elbow, 176, hx, hy, 9, 1)
    hand(hx, hy, Math.atan2(hy - 176, hx - elbow) + Math.PI / 2, 0.94, 1)
  }
  // Work in the 192 x 288 coordinate space of each seated pose.
  function sit(t: number) {
    const boat = kind === 'row',
      tea = kind === 'picnic' && t < 6,
      side = tea ? 1 : -1
    const cinema = kind === 'cinema'
    const v = t % 6,
      lift = cinema ? hold(v, 0.8, 2, 2.45, 3.7) : kind === 'picnic' ? hold(v, 0.6, 2.1, 3.65, 5.1) : 0
    const wave = boat || cinema ? 0 : kind === 'picnic' ? hold(v, 3.8, 4.3, 5, 5.6) : hold(v, 1, 1.8, 3.8, 4.6)
    const phase = (t * T) / 2,
      rock = boat ? S(phase) : 0
    const nod = boat ? 0 : lift * 0.062 * S(v * T) + 0.047 * S((v * T) / 3)
    c.save()
    c.translate(-96, -192)
    // 手離開時以同一張圖集的衣料補齊膝蓋，避免原圖手指留在腿上。
    const half = shoulder + 17
    const top = fingertips - 28
    const start = fingertips + 2
    part('M0 ' + (start + 2) + 'H192V288H0Z', pose)
    c.save()
    c.translate(0, boat ? 4 * C(phase) : 1.5 * S((t * T) / 3))
    pivot(96, 182, rock * 0.09 + nod * 0.55)
    const torso = shoulder - 6
    part('M0 0H192V137L' + (96 + torso) + ' 145V' + (top + 6) + 'H' + (96 - torso) + 'V145L0 137Z', pose)
    c.restore()
    c.save()
    c.beginPath()
    c.roundRect(96 - half, top, half * 2, start - top + 18, 15)
    c.clip()
    c.drawImage(sheet, 96 - half, start, half * 2, 16, 96 - half, top, half * 2, start - top + 16)
    c.restore()
    // 先畫托桶的右手，取爆米花的手指才會在桶緣前方。
    for (const s of cinema ? [1, -1] : [-1, 1]) {
      const u = s === side ? lift : 0,
        w = s === -side ? wave : 0
      const arm = seatedArm(fit, kind === 'picnic' || cinema, tea || cinema, u, w, S(T * v))
      if (cinema && s === side) {
        // 從另一手的紙桶取出爆米花，繞過桶緣送到嘴邊。
        const reach = hold(v, 0.05, 0.7, 0.85, 1.45)
        arm.handX -= (2 * Math.max(26, shoulder * 0.73) - 16) * reach + 8 * u
        arm.handY -= 21 * reach
      }
      const hx = 96 + s * (boat ? 19 + 4 * C(phase) : arm.handX) + rock * 6
      const hy = boat ? 176 + 11 * S(phase) + 6 * C(phase) : arm.handY
      let oarAngle = 0
      if (boat) {
        const dx = s * (157 + 41 * C(phase)),
          dy = 340 - hy - 55 * Math.max(0, S(phase))
        oarAngle = Math.atan2(dy, dx)
        const len = Math.hypot(dx, dy)
        c.save()
        c.translate(hx, hy)
        c.rotate(oarAngle)
        limb(-6, 0, len, 0, 8, '#532814', '#b06429', '#ffcc72')
        c.fillStyle = '#efaa42'
        c.lineWidth = 2
        c.strokeStyle = '#79380e'
        c.beginPath()
        c.roundRect(len - 35, -10, 53, 20, 6)
        c.fill()
        c.stroke()
        line(len - 28, -5, len + 10, -5, '#ffe998', 3)
        c.restore()
        if (S(phase) < 0) ring(hx + dx, hy + dy, (1 - C(phase)) / 2, 36)
      }
      const sx = 96 + s * (shoulder - 3) + rock * 4
      const ex = 96 + s * (boat ? shoulder + 14 : arm.elbowX) + rock * 5
      const ey = boat ? 164 + 4 * rock : arm.elbowY
      const width = shoulder * 0.34
      const sourceX = 96 + s * shoulder
      limb(sx, 139, ex, ey, width * 1.75, outline, sleeve, sleeve)
      segment(pose, sourceX, 139, sourceX + s * 3, 166, sx, 139, ex, ey, width, 4)
      const cloth = cuffY > 160
      const forearm = cloth ? sleeve : skin
      limb(ex, ey, hx, hy, 14, outline, forearm, cloth ? sleeve : light)
      const cover = cloth ? 0.84 : 0.31
      segment(
        pose,
        sourceX + s * 3,
        164,
        sourceX,
        cloth ? 181 : 172,
        ex,
        ey,
        ex + (hx - ex) * cover,
        ey + (hy - ey) * cover,
        width,
        2,
      )
      if (s === side && kind === 'picnic') {
        if (tea) {
          c.save()
          c.translate(hx, hy)
          c.rotate(-0.26 * lift)
          c.translate(-17, 0)
          dot(17, 0, 7, 7, '#a46c33')
          dot(17, 0, 5, 5, '#fff8d8')
          dot(0, 0, 15, 13, '#8d4f25')
          dot(0, 0, 13, 12, '#fff3ca')
          dot(0, -6, 14, 5, '#fffbd6')
          dot(0, -6, 11, 3, '#ad5121')
          line(-10, 5, 10, 5, '#44836d', 3)
          c.restore()
        } else {
          dot(hx + 11, hy - 5, 13, 12, '#88431f')
          dot(hx + 11, hy - 6, 12, 10, '#f9af3a')
          for (let j = 0; j < 3; j++) line(hx + 5 + 6 * j, hy - 13, hx + 2 + 6 * j, hy - 9, '#ffe19b', 2)
        }
      }
      if (cinema && s !== side) {
        c.fillStyle = '#fff2cd'
        c.fillRect(hx - 25, hy - 17, 26, 27)
        for (let j = 0; j < 3; j++) line(hx - 22 + j * 9, hy - 16, hx - 22 + j * 9, hy + 9, '#cd4233', 4)
        for (let j = 0; j < 6; j++) dot(hx - 24 + 5 * j, hy - 17 - (j % 2) * 4, 5, 5, '#ffdf81')
      }
      const grasp = boat || cinema || (s === side && kind === 'picnic')
      const angle = boat
        ? oarAngle + (s === 1 ? 0 : -Math.PI)
        : grasp
          ? -0.26 * lift
          : Math.atan2(hy - ey, hx - ex) + Math.PI / 2
      hand(hx, hy, angle, grasp ? 0.95 : 1, s, grasp ? 'hold' : w > 0.3 ? (kind === 'hike' ? 'point' : 'wave') : 'rest')
      if (cinema && s === side && v >= 0.7 && v < 2.3) dot(hx + 6, hy - 6, 5, 5, '#ffdc79')
    }
    c.restore()
  }
  function stand(t: number) {
    const act = kind === 'sing' || kind === 'flowers' ? kind : kind === 'shop' || kind === 'snack' ? 'eat' : kind === 'stroll' ? 'wave' : t < 6 ? 'look' : 'point'
    const f = hold(t % 6, 0.25, 1.25, 4.4, 5.65)
    // 安與胡先生的另一手已抱書或提著行李。
    const side = id === 'an' || id === 'hu' || id.charCodeAt(0) % 2 ? 1 : -1
    c.save()
    c.scale(2, 2)
    dot(0, -3, 28, 5, '#66350656')
    c.scale(side, 1)
    const body = () => {
      c.save()
      c.scale(side, 1)
      c.drawImage(sheet, 0, 0, cell, sheet.height / 4, -48, -144, 96, 144)
      c.restore()
    }
    pivot(0, -62, act === 'sing' ? 0.065 * S(t * T / 2) : act === 'flowers' ? 0.12 * f : 0.027 * S(t * T))
    const armX = shoulder * 0.55 + 2.5
    const edge = armX - 4.5
    part('M-58 -148H58V-103L' + edge + ' -98V-42L28 -34H58V0H-58Z', body)
    // 抬手後用衣襬本身的紋理補回原本被手遮住的長外套。
    if (id === 'hu' || id === 'an' || id === 'wei') {
      c.save()
      c.translate(edge - 1, 0)
      c.scale(2, 1)
      c.translate(1 - edge, 0)
      part(`M${edge - 1} -61l4 20 2 6H${edge - 1}Z`, body)
      c.restore()
    }
    let ex = armX + 10 * f,
      ey = -75 - 9 * f,
      hx = armX + f * (17 + 6 * S(t * T)),
      hy = -53 - 55 * f
    if (act === 'look') {
      hx = armX + (18 - armX) * f
      hy = -53 - 73 * f
      ey = -75 - 24 * f
    }
    if (act === 'flowers') {
      hx = armX + 28 * f
      hy = -56 - 20 * f
      ex = armX + 10 * f
    }
    if (act === 'sing' || act === 'eat') {
      hx = armX + (7 - armX) * f
      hy = -53 - 37 * f + 1.3 * S(t * T) * f
      ex = armX + 5 * f
    }
    if (act === 'point') {
      hx = armX + 33 * f
      hy = -53 - 48 * f
      ey = -75 - 18 * f
    }
    // 抬手走弧線，避免手腕在半途越過手肘。
    const arc = S(Math.PI * f)
    const toMouth = act === 'eat' || act === 'sing'
    hx += (toMouth ? (id === 'an' ? 4 : -7) : act === 'look' ? 21 : act === 'flowers' ? 4 : 16) * arc
    ex += toMouth ? 4 * arc : -2 * arc
    const cloth = cuffY > 160
    const cuff = cuffY / 2 - 144
    const sx = armX - 5.5
    limb(sx, -94, ex, ey, 10, outline, sleeve, sleeve)
    segment(body, sx, -96, armX, Math.min(-72, cuff), sx, -94, ex, ey, 5.6, 4)
    const shade = cloth ? sleeve : skin
    limb(ex, ey, hx, hy, cloth ? 8 : 6.6, outline, shade, cloth ? sleeve : light)
    if (cloth) segment(body, armX, -78, armX, cuff, ex, ey, ex + 0.77 * (hx - ex), ey + 0.77 * (hy - ey), 4.9, 1)
    if (act === 'eat') {
      // 竹籤兩端沿同一方向從握點延伸。
      line(hx + (5 * 5) / 14, hy + 5, hx - 5, hy - 14, '#6a351b', 2)
      for (let j = 0; j < 3; j++) {
        dot(hx - j * 1.7 - 2, hy - j * 4 - 6, 3.5, 3.5, '#8c341d')
        dot(hx - j * 1.7 - 2, hy - j * 4 - 6.4, 2.9, 2.9, ['#ffaa30', '#df5727', '#fbd074'][j])
      }
    }
    if (act === 'sing') {
      limb(hx + 3, hy + 6, hx - 5, hy - 10, 5, '#342841', '#655987', '#a5c9ed')
      dot(hx - 5, hy - 10, 6, 6, '#382633')
      dot(hx - 5, hy - 11, 4.7, 4.7, '#c3e3ec')
      if (f > 0.8) {
        const rise = (t * 1.5) % 1
        const x = 36 + 6 * S(T * t), y = -97 - rise * 32
        dot(x, y, 4, 3, '#762f73')
        line(x + 3, y, x + 3, y - 13, '#762f73', 2.5)
        line(x + 3, y - 13, x + 9, y - 10, '#762f73', 3)
      }
    }
    if (act === 'flowers') {
      for (const s of [-1, 0, 1]) {
        const x = hx + 5 + 8 * s, y = hy - 17 + 5 * Math.abs(s)
        line(hx - 2, hy + 7, hx, hy, '#306b43', 3)
        line(hx, hy, x, y, '#46834d', 3)
        for (let i = 0; i < 5; i++) dot(x + 4 * C(i * T / 5), y + 4 * S(i * T / 5), 3.5, 3.5, s ? '#ef5673' : '#fff6dd')
        dot(x, y, 2.5, 2.5, '#ffba32')
      }
    }
    const angle = Math.atan2(hy - ey, hx - ex) + Math.PI / 2
    const gesture = toMouth || act === 'flowers' ? 'hold' : f < 0.45 ? 'rest' : act === 'point' ? 'point' : 'wave'
    hand(hx, hy, toMouth ? -0.35 : act === 'look' ? angle - 0.45 * f : angle, 0.5, 1, gesture)
    c.restore()
  }

  c.save()
  c.scale(height / 288, height / 288)
  if (kind === 'sprint') {
    const stride = trackStride(seconds)
    const crop = walkFrameCrop(stride.facing, stride.frame, sheet.width, sheet.height)
    dot(0, -2, 49 - stride.lift, 8, '#58371a55')
    c.translate(0, -stride.lift)
    c.rotate(stride.facing === 'right' ? 0.08 : -0.08)
    c.drawImage(sheet, crop.x, crop.y, crop.width, crop.height, -96, -288, 192, 288)
  } else if (kind === 'fish') {
    c.scale(mirror ? -1 : 1, 1)
    c.translate(-POSE_PIVOT.fish.x, -POSE_PIVOT.fish.y)
    fish(t)
  } else if (seated) sit(t)
  else stand(t)
  c.restore()
}
