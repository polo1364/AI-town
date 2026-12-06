import { friendshipOf, type ResidentStats } from './interactions'
import { NEUTRAL_TRAITS, type Traits } from './personalities'
import { dayOf } from './plans'
import { MAYOR_ID } from './residents'
import type { TownSimulationState } from './townSimulation'

/**
 * 小鎮的結局：一場有天數的遊戲，在最後一天晚上 22:00 看看小鎮變成什麼樣子。
 * 居民的性格組合不同，聊天、吵架、傳消息的多寡就不同，結局也就不同。
 */

/** 最後一天幾點結算（一天中的分鐘數）。 */
export const ENDING_MINUTE = 1320
export const GAME_LENGTHS = [3, 5, 7, 14] as const

export interface TownMetrics {
  days: number
  residents: number
  /** 小鎮居民彼此交情的平均。 */
  averageFriendship: number
  chats: number
  quarrels: number
  told: number
  greetings: number
  impulses: number
  /** 造謠、惡作劇、偷東西的次數。 */
  schemes: number
  bestPair: { ids: [string, string]; value: number } | null
  worstPair: { ids: [string, string]; value: number } | null
  /** 最孤單的人：和誰都不熟（只看至少住了兩天的人）。 */
  loneliest: { id: string; best: number } | null
  mostChats: { id: string; count: number } | null
  mostQuarrels: { id: string; count: number } | null
  mostTold: { id: string; count: number } | null
  /** 最常使壞的人。 */
  mostSchemes: { id: string; count: number } | null
  /** 小鎮居民特質的平均。 */
  traits: Traits
}

export interface TownEnding {
  id: string
  emoji: string
  title: string
  text: string
}

/** 這場遊戲是不是該結算了。 */
export function endingDue(state: Pick<TownSimulationState, 'gameDays' | 'timeMinutes'>): boolean {
  if (!state.gameDays) return false
  const lastDay = state.gameDays - 1
  const day = dayOf(state.timeMinutes)
  return day > lastDay || (day === lastDay && state.timeMinutes % 1440 >= ENDING_MINUTE)
}

const top = (stats: Record<string, ResidentStats>, ids: string[], key: keyof ResidentStats) => {
  let best: { id: string; count: number } | null = null
  for (const id of ids) {
    const count = stats[id]?.[key] ?? 0
    if (count > 0 && (!best || count > best.count)) best = { id, count }
  }
  return best
}

export function townMetrics(state: TownSimulationState): TownMetrics {
  const ids = state.residents.filter(({ id }) => id !== MAYOR_ID).map(({ id }) => id)
  const stats = state.stats ?? {}
  let total = 0, pairs = 0
  let bestPair: TownMetrics['bestPair'] = null, worstPair: TownMetrics['worstPair'] = null
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const value = friendshipOf(state, ids[i], ids[j])
      total += value; pairs += 1
      if (!bestPair || value > bestPair.value) bestPair = { ids: [ids[i], ids[j]], value }
      if (!worstPair || value < worstPair.value) worstPair = { ids: [ids[i], ids[j]], value }
    }
  }
  let loneliest: TownMetrics['loneliest'] = null
  for (const resident of state.residents) {
    if (resident.id === MAYOR_ID) continue
    if (resident.arrivedAt !== undefined && state.timeMinutes - resident.arrivedAt < 2880) continue
    const best = Math.max(0, ...ids.filter((other) => other !== resident.id).map((other) => friendshipOf(state, resident.id, other)))
    if (!loneliest || best < loneliest.best) loneliest = { id: resident.id, best }
  }
  const sum = (key: keyof ResidentStats) => ids.reduce((count, id) => count + (stats[id]?.[key] ?? 0), 0)
  const traits = { ...NEUTRAL_TRAITS }
  for (const id of ids) for (const key of Object.keys(traits) as Array<keyof Traits>) traits[key] += (state.traits?.[id]?.[key] ?? 0) / Math.max(1, ids.length)
  return {
    days: Math.max(1, state.gameDays ?? dayOf(state.timeMinutes) + 1),
    residents: ids.length,
    averageFriendship: pairs ? total / pairs : 0,
    // 聊天、吵架每次兩個人各記一次。
    chats: Math.round(sum('chats') / 2), quarrels: Math.round(sum('quarrels') / 2),
    told: sum('told'), greetings: sum('greetings'), impulses: sum('impulses'), schemes: sum('schemes'),
    bestPair, worstPair, loneliest,
    mostChats: top(stats, ids, 'chats'), mostQuarrels: top(stats, ids, 'quarrels'), mostTold: top(stats, ids, 'told'), mostSchemes: top(stats, ids, 'schemes'),
    traits,
  }
}

/** 依小鎮的樣子挑一個結局；越特別的結局越先檢查。 */
export function townEnding(metrics: TownMetrics, nameOf: (id: string) => string = (id) => id): TownEnding {
  const perDay = (count: number) => count / metrics.days
  const { averageFriendship: average, traits } = metrics
  if (perDay(metrics.quarrels) >= 1.5) return {
    id: 'feud', emoji: '⚡', title: '吵吵鬧鬧的小鎮',
    text: `這幾天小鎮一共吵了 ${metrics.quarrels} 次架。街上常聽到拌嘴聲，大家見了面都有點尷尬……不過吵完了，日子還是要過下去。`,
  }
  if (metrics.mostSchemes && (perDay(metrics.schemes) >= 1.5 || (traits.malice >= 0.5 && metrics.schemes >= 2))) return average < 35 ? {
    id: 'shadow', emoji: '🦹', title: '壞人當道的小鎮',
    text: `這幾天鎮上一共發生了 ${metrics.schemes} 次造謠、惡作劇和偷竊，帶頭的就是${nameOf(metrics.mostSchemes.id)}。大家開始互相猜疑，晚上家家戶戶都把門鎖得緊緊的。`,
  } : {
    id: 'united', emoji: '🛡️', title: '壞人也拆不散的小鎮',
    text: `${nameOf(metrics.mostSchemes.id)}三番兩次造謠、使壞，但大家感情好，謠言傳不了多遠。到最後，反而沒人再理會那些壞話了。`,
  }
  if (average >= 42 && perDay(metrics.quarrels) <= 0.5) return {
    id: 'family', emoji: '🏡', title: '像一家人的小鎮',
    text: '大家越來越熟，見面就停下來聊天，誰家有事全鎮都會來幫忙。晨光小鎮成了一個大家庭。',
  }
  if (average < 27 && perDay(metrics.chats) < 10) return {
    id: 'lonely', emoji: '🍂', title: '冷清的小鎮',
    text: '每個人都過著自己的日子，很少停下來說話。街上安安靜靜的，好像少了點什麼。',
  }
  if (metrics.loneliest && metrics.loneliest.best < 18) return {
    id: 'leaving', emoji: '🧳', title: '有人收拾了行李',
    text: `${nameOf(metrics.loneliest.id)}在鎮上始終交不到朋友，最後一晚默默收拾了行李，說想去別的地方看看。`,
  }
  if (traits.gossip >= 0.8 || perDay(metrics.told) >= 4) return {
    id: 'gossip', emoji: '📢', title: '消息滿天飛',
    text: '鎮上沒有祕密：早上發生的事，中午全鎮都知道了，晚上還多了三個版本。',
  }
  if (traits.diligence >= 0.7) return {
    id: 'thriving', emoji: '🌾', title: '興旺的小鎮',
    text: '每間店都準時開門、忙到很晚。小鎮的生意越來越好，連外地人都聽說了晨光小鎮。',
  }
  if (traits.energy + traits.diligence <= -1) return {
    id: 'slow', emoji: '☕', title: '慢活小鎮',
    text: '店常常晚開、早關，大家寧可在噴泉邊曬太陽。日子過得很慢，但每個人都很自在。',
  }
  if (perDay(metrics.chats) >= 24) return {
    id: 'lively', emoji: '🎉', title: '熱熱鬧鬧的小鎮',
    text: `這幾天大家一共聊了 ${metrics.chats} 次天，街上總是有說有笑，連路過的小鳥都覺得熱鬧。`,
  }
  if (metrics.bestPair && metrics.bestPair.value >= 95) return {
    id: 'pair', emoji: '💞', title: '形影不離的兩個人',
    text: `小鎮平平靜靜，倒是${nameOf(metrics.bestPair.ids[0])}和${nameOf(metrics.bestPair.ids[1])}好得形影不離，走到哪都看得到他們一起。`,
  }
  return {
    id: 'calm', emoji: '🌤️', title: '平凡安穩的日子',
    text: '沒有什麼大事發生，大家照自己的步調過日子。平凡，就是晨光小鎮最好的樣子。',
  }
}
