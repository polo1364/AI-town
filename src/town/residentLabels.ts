export { roleLabels } from '../simulation/residents'

/** 每位居民的代表色：居民卡的色條、日誌裡的名字小點都用這個顏色。 */
const RESIDENT_COLORS: Record<string, string> = {
  lin: '#c0703f', yu: '#d0577f', chen: '#5f8f3e', an: '#3f78b5', mu: '#8a5cc2', xia: '#e09a2d',
  mayor: '#7a6a4f', bo: '#b5833a', mei: '#2f9e8a', tie: '#6b7a8c', qin: '#a4586b', le: '#3aa0c4',
  hai: '#2e7d6b', kui: '#d4a017', sen: '#557a3a', zheng: '#2f5fa8', yong: '#cf3f32', lun: '#e07b28',
  hu: '#b8562a', bao: '#5b4636', wei: '#d0459a', mi: '#e5a8b8',
}
export const residentColor = (id: string) => RESIDENT_COLORS[id] ?? '#8a8460'
