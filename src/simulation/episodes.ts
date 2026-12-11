/**
 * 把小鎮的每一天當成影集的一集：
 * - 白天邊過邊記下「有戲」的事（吵架、出事、使壞、新鄰居、公告⋯⋯）；
 * - 晚上 10 點收成這一集：挑三件最精彩的當下一集的前情提要，再用明天已經知道的事寫下集預告和集名。
 * 全部是規則，不用 AI；開著 AI 時畫面會再請 AI 把集名和旁白寫得更像影集（見 server/townMind.ts 的 episode）。
 */
import type { JournalEntry } from './interactions'
import { themedWeather, STORM_DAY, type TownTheme } from './themes'
import { weatherAt, weatherInfo } from './weather'
import { chapterFor, type TownStory } from '../story/storyMode'

/** 一集在晚上 10 點收尾（跟結局揭曉同一個時間）。 */
export const EPISODE_END_MINUTE = 1320
/** 早上 6 點起算新的一集。 */
export const EPISODE_START_MINUTE = 360
/** 一天裡最多記幾件候選的事。 */
const NOTE_LIMIT = 10

export interface EpisodeHighlight { seq: number; time: number; kind: string; text: string; residentIds: string[]; score: number }

/** 開著 AI 時請 AI 改寫的旁白（沒有就用規則寫的）。 */
export interface EpisodeCopy { recap: string[]; teaser: string; nextTitle: string }

export interface EpisodeRecord {
  /** 第幾天（0 起算）。 */
  day: number
  title: string
  /** 這一集最精彩的幾件事（照時間排）。 */
  highlights: EpisodeHighlight[]
  /** 下集預告。 */
  teaser: string[]
  /** 下一集的集名。 */
  nextTitle: string
  copy?: EpisodeCopy
}

export interface EpisodeNotes { day: number; seq: number; picks: EpisodeHighlight[] }

/** 這幾個欄位就夠寫一集了（不必整個模擬狀態，測試也好做）。 */
export interface EpisodeSource {
  timeMinutes: number
  journal: readonly JournalEntry[]
  residents: ReadonlyArray<{ id: string; name: string }>
  friendships: Readonly<Record<string, number>>
  news: ReadonlyArray<{ text: string; at: number | null; origin: string }>
  theme?: TownTheme
  gameDays?: number | null
  weatherEnabled?: boolean
  weatherSeed?: number
  episodes?: EpisodeRecord[]
  episodeNotes?: EpisodeNotes
  /** 小說劇場：一集就是一章，集名用章名。 */
  story?: TownStory
}

/** 每一種事有多「有戲」。0 是不值得放進影集的日常。 */
const KIND_SCORE: Record<string, number> = {
  quarrel: 6, scheme: 6, incident: 5, move: 5, board: 4, news: 3, weather: 3, decision: 2, chat: 2, impulse: 1, thought: 1,
}

export const dayOf = (minutes: number) => Math.floor(minutes / 1440)
const clip = (text: string, limit: number) => { const chars = [...text]; return chars.length > limit ? `${chars.slice(0, limit - 1).join('')}…` : text }
const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutes) % 60).padStart(2, '0')}`

export function episodeScore(entry: Pick<JournalEntry, 'kind' | 'text'>): number {
  const base = KIND_SCORE[entry.kind ?? ''] ?? 0
  // 平常的聊天裡，講到消息或吵起來的比較有戲；天氣只有暴風雨算大事。
  if (entry.kind === 'weather') return /暴風雨|雷/.test(entry.text) ? base + 2 : 0
  return base
}

/** 每一步看看日誌裡有沒有新的、值得放進今天這一集的事。 */
export function noteEpisode(state: EpisodeSource): EpisodeNotes {
  const day = dayOf(state.timeMinutes)
  const current = state.episodeNotes
  let notes: EpisodeNotes = current && current.day === day ? current : { day, seq: current?.seq ?? 0, picks: [] }
  const fresh: EpisodeHighlight[] = []
  for (const entry of state.journal) {
    if (entry.seq <= notes.seq) break
    if (dayOf(entry.time) !== day) continue
    const score = episodeScore(entry)
    if (score > 0) fresh.push({ seq: entry.seq, time: entry.time, kind: entry.kind ?? 'event', text: entry.text, residentIds: [...entry.residentIds], score })
  }
  const newest = state.journal[0]?.seq ?? notes.seq
  if (!fresh.length && newest === notes.seq) return notes
  const picks = [...notes.picks, ...fresh].sort((left, right) => right.score - left.score || left.seq - right.seq).slice(0, NOTE_LIMIT)
  notes = { day, seq: Math.max(notes.seq, newest), picks }
  return notes
}

/** 挑三件最精彩的事：同一種事最多兩件，照時間排。 */
export function pickHighlights(picks: readonly EpisodeHighlight[], limit = 3): EpisodeHighlight[] {
  const chosen: EpisodeHighlight[] = []
  const kinds = new Map<string, number>()
  for (const pick of [...picks].sort((left, right) => right.score - left.score || left.seq - right.seq)) {
    if ((kinds.get(pick.kind) ?? 0) >= 2) continue
    chosen.push(pick)
    kinds.set(pick.kind, (kinds.get(pick.kind) ?? 0) + 1)
    if (chosen.length >= limit) break
  }
  return chosen.sort((left, right) => left.time - right.time)
}

export function openingTitle(theme: TownTheme | undefined) {
  return theme ? theme.name : '晨光小鎮的早晨'
}

/** 這一天（0 起算）這一集叫什麼：第 1 集看主題，之後用前一集預告時取好的名字。 */
export function episodeTitle(state: Pick<EpisodeSource, 'theme' | 'episodes' | 'story'>, day: number): string {
  // 小說劇場：集名就是那一章的章名（不用 AI 取的名字）。
  const chapter = chapterFor(state.story, day)
  if (chapter) return chapter.title
  if (day <= 0) return openingTitle(state.theme)
  const previous = state.episodes?.find((record) => record.day === day - 1)
  return previous?.copy?.nextTitle || previous?.nextTitle || '平凡的一天'
}

/** 最後一天（有設定天數時）。 */
export const isFinalEpisode = (state: Pick<EpisodeSource, 'gameDays'>, day: number) => Boolean(state.gameDays) && day === state.gameDays! - 1

const pairKey = (a: string, b: string) => [a, b].sort().join(':')

/** 下集預告：用明天已經知道的事（排好的消息、暴風雨、還沒和好的人、使壞的人、主題）寫一兩句懸念。 */
export function teaserFor(state: EpisodeSource, day: number, highlights: readonly EpisodeHighlight[]): { lines: string[]; title: string } {
  const nameOf = (id: string) => state.residents.find((resident) => resident.id === id)?.name ?? '某人'
  const tomorrow = day + 1
  const hooks: Array<{ score: number; line: string; title: string }> = []
  if (state.theme?.id === 'storm' && tomorrow === STORM_DAY) hooks.push({ score: 90, line: '天邊的雲越來越厚，暴風雨就要來了……', title: '暴風雨來襲' })
  for (const item of state.news) {
    if (item.at === null || dayOf(item.at) !== tomorrow) continue
    hooks.push({ score: 70, line: `明天 ${clockOf(item.at)}，「${clip(item.text, 22)}」`, title: clip(item.text, 10) })
    break
  }
  const quarrel = highlights.find((pick) => pick.kind === 'quarrel' && pick.residentIds.length >= 2)
  if (quarrel) {
    const [a, b] = quarrel.residentIds
    const value = state.friendships[pairKey(a, b)] ?? 0
    hooks.push({ score: 60, line: value < 30 ? `${nameOf(a)}和${nameOf(b)}的心結越來越深，還解得開嗎？` : `${nameOf(a)}和${nameOf(b)}吵過架之後，會先開口道歉嗎？`, title: `${nameOf(a)}與${nameOf(b)}` })
  }
  if (highlights.some((pick) => pick.kind === 'scheme')) hooks.push({ score: 55, line: '有人在暗地裡打著壞主意……', title: '暗處的影子' })
  const mover = highlights.find((pick) => pick.kind === 'move')
  if (mover?.residentIds[0]) hooks.push({ score: 45, line: `新來的${nameOf(mover.residentIds[0])}，會怎麼融入這座小鎮？`, title: `新鄰居${nameOf(mover.residentIds[0])}` })
  if (state.theme) hooks.push({ score: 40, line: `${state.theme.name}，接下來會怎麼發展？`, title: `${state.theme.name}（續）` })
  if (state.weatherEnabled && state.weatherSeed !== undefined) {
    const at = tomorrow * 1440 + 600
    const kind = themedWeather(state.theme, at, weatherAt(state.weatherSeed, at))
    hooks.push({ score: 10, line: `明天${weatherInfo[kind].label}，小鎮又會發生什麼事呢？`, title: `${weatherInfo[kind].label}的一天` })
  }
  hooks.push({ score: 5, line: '明天，小鎮又會發生什麼事呢？', title: '平凡的一天' })
  // 小說劇場：下一集就是下一章，預告先講章名。
  const next = chapterFor(state.story, tomorrow)
  if (next) hooks.push({ score: 100, line: `下一章「${next.title}」……`, title: next.title })
  hooks.sort((left, right) => right.score - left.score)
  const lines = [...new Set(hooks.map(({ line }) => line))].slice(0, 2)
  if (isFinalEpisode(state, tomorrow)) lines.unshift(state.story ? '最終章，故事就要落幕。' : '最終集，小鎮的結局即將揭曉。')
  return { lines: lines.slice(0, 2), title: hooks[0].title }
}

/** 晚上 10 點：把今天收成一集（每天只收一次）。 */
export function closeEpisode(state: EpisodeSource): EpisodeRecord | null {
  const day = dayOf(state.timeMinutes)
  if (state.timeMinutes % 1440 < EPISODE_END_MINUTE) return null
  if (state.episodes?.some((record) => record.day === day)) return null
  const picks = state.episodeNotes?.day === day ? state.episodeNotes.picks : []
  const highlights = pickHighlights(picks)
  const teaser = teaserFor(state, day, highlights)
  return { day, title: episodeTitle(state, day), highlights, teaser: teaser.lines, nextTitle: teaser.title }
}

/** 前情提要用的句子：太長的剪短。 */
export const recapLine = (highlight: Pick<EpisodeHighlight, 'text'>) => clip(highlight.text, 56)

/** 前一集的前情提要（開著 AI 且寫好了就用 AI 的旁白）。 */
export function recapOf(record: EpisodeRecord | undefined): string[] {
  if (!record) return []
  return record.copy?.recap.length ? record.copy.recap : record.highlights.map(recapLine)
}

export function teaserOf(record: EpisodeRecord): string[] {
  return record.copy?.teaser ? [record.copy.teaser] : record.teaser
}

/** AI 寫好的旁白放回那一集。 */
export function withEpisodeCopy<S extends Pick<EpisodeSource, 'episodes'>>(state: S, day: number, copy: EpisodeCopy): S {
  if (!state.episodes?.some((record) => record.day === day)) return state
  return { ...state, episodes: state.episodes.map((record) => record.day === day ? { ...record, copy } : record) }
}
