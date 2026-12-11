/**
 * 說的話、想的事要和現在的天氣、時間對得上：下大雨不會說「今天天氣這麼好」，
 * 晚上不會說「陽光好舒服」，陰天看不到星星。
 *
 * 沒開天氣（weather 是 undefined）時什麼都不擋，原本的行為不變。
 */
import { isRainy, type WeatherKind } from './weather'

/** 要有太陽、而且是白天才說得出口的話。 */
const SUN = /陽光|曬太陽|曬曬太陽|好曬|今天好熱/
/** 說天氣很好的話：下雨、起霧時不說。 */
const FINE = /天氣(看起來)?(這麼|真|很)?好|天氣不錯/
/** 「下雨了」這種只有正在下雨時才說的話。 */
const RAINING = /下雨了|雨聲|屋簷下|下雨也不錯/
/** 要看得到夜空才說的話：只有晴天。 */
const NIGHT_SKY = /星星真好看|今晚月亮|今晚有流星/

const daytime = (minuteOfDay: number) => minuteOfDay >= 6 * 60 && minuteOfDay < 18 * 60

/** 這句話現在說（或想）合不合理。 */
export function fitsWeather(text: string, weather: WeatherKind | undefined, minutes: number): boolean {
  if (!weather) return true
  const minuteOfDay = ((minutes % 1440) + 1440) % 1440
  if (SUN.test(text) && (weather !== 'sunny' || !daytime(minuteOfDay))) return false
  if (FINE.test(text) && (isRainy(weather) || weather === 'fog')) return false
  if (RAINING.test(text) && !isRainy(weather)) return false
  if (NIGHT_SKY.test(text) && weather !== 'sunny') return false
  return true
}

/** 看得到星星、月亮嗎（只有晴天）。 */
export const clearSky = (weather: WeatherKind | undefined) => !weather || weather === 'sunny'
