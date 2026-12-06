import type { JournalKind } from '../simulation/interactions'

/** 日誌裡的一則：小鎮發生的事（模擬的日誌）或居民換了在做的事。 */
export interface TownEvent {
  id: number
  residentId: string
  residentIds: string[]
  kind: JournalKind | 'action'
  text: string
  time: string
  day: number
  chatKey?: string
}

export const EVENT_LIMIT = 300

export const kindIcons: Record<TownEvent['kind'], string> = {
  chat: '💬', greet: '👋', service: '🛍️', quarrel: '💢', thought: '💭', decision: '🔀', impulse: '✨',
  news: '📰', board: '📌', move: '🧳', event: '•', action: '🚶', weather: '🌦️', incident: '🚨', leisure: '🎣',
}
