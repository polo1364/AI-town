import type { ResidentRole } from '../simulation/residents'

export const roleLabels: Record<ResidentRole, string> = {
  coffee: '咖啡師', florist: '花藝師', market: '店主', librarian: '圖書員', artist: '畫家', resident: '居民',
  baker: '麵包師', postal: '郵差', caretaker: '大樓管理員', teacher: '退休老師', musician: '音樂家', fisher: '漁夫',
  mayor: '鎮長', police: '警察', firefighter: '消防員', crafter: '手作職人', ranger: '巡山員',
  dealer: '古董商', drifter: '無業遊民', blogger: '部落客', pastry: '甜點師',
}

/** 每位居民的代表色：居民卡的色條、日誌裡的名字小點都用這個顏色。 */
const RESIDENT_COLORS: Record<string, string> = {
  lin: '#c0703f', yu: '#d0577f', chen: '#5f8f3e', an: '#3f78b5', mu: '#8a5cc2', xia: '#e09a2d',
  mayor: '#7a6a4f', bo: '#b5833a', mei: '#2f9e8a', tie: '#6b7a8c', qin: '#a4586b', le: '#3aa0c4',
  hai: '#2e7d6b', kui: '#d4a017', sen: '#557a3a', zheng: '#2f5fa8', yong: '#cf3f32',
  hu: '#b8562a', bao: '#5b4636', wei: '#d0459a', mi: '#e5a8b8',
}
export const residentColor = (id: string) => RESIDENT_COLORS[id] ?? '#8a8460'
