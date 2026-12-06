/** 小鎮的天氣：每 6 小時換一次，由種子決定，同一個種子永遠是同一串天氣。 */
export type WeatherKind = 'sunny' | 'cloudy' | 'drizzle' | 'storm' | 'fog'

export const weatherInfo: Record<WeatherKind, { label: string; emoji: string; rainy: boolean; start: string; mood: string }> = {
  sunny: { label: '晴天', emoji: '☀️', rainy: false, start: '雲散開了，太陽露了臉', mood: '天氣很好' },
  cloudy: { label: '多雲', emoji: '⛅', rainy: false, start: '天空多了幾朵雲', mood: '天空有點陰' },
  drizzle: { label: '小雨', emoji: '🌦️', rainy: true, start: '開始飄起毛毛雨', mood: '外面下著小雨' },
  storm: { label: '大雨', emoji: '⛈️', rainy: true, start: '下起了雷雨，大家趕快找地方躲雨', mood: '外面下著大雨、打著雷' },
  fog: { label: '起霧', emoji: '🌫️', rainy: false, start: '湖面升起了濃霧', mood: '外面霧濛濛的' },
}

/** 天氣多久換一次（分鐘）。 */
export const WEATHER_BLOCK = 360
/** 天氣有幾成會延續上一段。 */
const KEEP_CHANCE = 0.55

const hash = (seed: number, block: number, salt: number) => {
  let value = (seed ^ Math.imul(block + 0x632be5ab, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d) >>> 0
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b) >>> 0
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

function freshWeather(seed: number, block: number): WeatherKind {
  const roll = hash(seed, block, 1)
  // 霧只在清晨那段出現（00:00～06:00、06:00～12:00）。
  const morning = ((block % 4) + 4) % 4 <= 1
  if (roll < 0.36) return 'sunny'
  if (roll < 0.62) return 'cloudy'
  if (roll < 0.8) return 'drizzle'
  if (roll < 0.9) return 'storm'
  return morning ? 'fog' : 'cloudy'
}

/** 某個時刻的天氣（純函式：只看種子和時間）。 */
export function weatherAt(seed: number, minutes: number): WeatherKind {
  const block = Math.floor(minutes / WEATHER_BLOCK)
  // 從前幾段開始往後推，讓天氣有連續性（晴天常接著晴天）。
  let weather = freshWeather(seed, block - 6)
  for (let current = block - 5; current <= block; current += 1) {
    if (hash(seed, current, 2) >= KEEP_CHANCE) weather = freshWeather(seed, current)
    // 霧到了中午就散。
    if (weather === 'fog' && ((current % 4) + 4) % 4 > 1) weather = 'cloudy'
  }
  return weather
}

export const isRainy = (weather: WeatherKind | undefined) => !!weather && weatherInfo[weather].rainy
