export type TownTimePhase = 'night' | 'dawn' | 'day' | 'dusk'

export function townTimePhase(timeMinutes: number): TownTimePhase {
  const minute = ((timeMinutes % 1440) + 1440) % 1440
  if (minute < 360 || minute >= 1140) return 'night'
  if (minute < 420) return 'dawn'
  if (minute >= 1080) return 'dusk'
  return 'day'
}

/**
 * 一天的天色：幾個時刻的顏色，中間慢慢過渡。
 * 顏色是用「色彩增值」疊在畫面上的，白色等於不改變畫面：中午是白的，清晨偏金、傍晚偏橘、入夜轉成深藍。
 */
const SKY_KEYS: ReadonlyArray<readonly [minute: number, red: number, green: number, blue: number]> = [
  [0, 104, 118, 176],     // 深夜
  [270, 104, 118, 176],   // 04:30 天還沒亮
  [330, 176, 146, 178],   // 05:30 天邊泛紫
  [390, 255, 208, 164],   // 06:30 日出，金橘色
  [480, 255, 240, 214],   // 08:00 早晨，淡淡的暖光
  [600, 255, 255, 255],   // 10:00 起是白天
  [900, 255, 255, 255],   // 到 15:00
  [1020, 255, 236, 200],  // 17:00 午後斜陽
  [1095, 255, 186, 128],  // 18:15 夕陽
  [1155, 196, 142, 170],  // 19:15 晚霞轉紫
  [1230, 104, 118, 176],  // 20:30 入夜
  [1440, 104, 118, 176],
]

/** 這個時刻的天色（CSS 顏色）。室內有燈，只受一半影響。 */
export function skyColor(timeMinutes: number, indoor = false): string {
  const minute = ((timeMinutes % 1440) + 1440) % 1440
  const next = SKY_KEYS.findIndex(([at]) => at > minute)
  const [fromAt, ...from] = SKY_KEYS[next - 1]
  const [toAt, ...to] = SKY_KEYS[next]
  const progress = (minute - fromAt) / (toAt - fromAt)
  const [red, green, blue] = from.map((value, index) => {
    const mixed = value + (to[index] - value) * progress
    return Math.round(indoor ? (mixed + 255) / 2 : mixed)
  })
  return `rgb(${red}, ${green}, ${blue})`
}
