/**
 * 導播：自動把鏡頭切到小鎮現在最有戲的地方，像在看影集。
 * 吵架、出事、使壞最優先，再來是聊天；同一個鏡頭至少拍一陣子，除非有更大的事發生才插播。
 */
import { episodeScore } from '../simulation/episodes'
import type { JournalEntry, ResidentInteraction } from '../simulation/interactions'

export interface DirectorResident {
  id: string
  sceneId: string
  activity: string
  interaction: ResidentInteraction | null
}

export interface DirectorShot {
  residentId: string
  /** 從什麼時候開始拍這個人（模擬分鐘）。 */
  since: number
  score: number
}

/** 一個鏡頭至少拍多久（模擬分鐘）。 */
export const MIN_SHOT_MINUTES = 40
/** 拍太久了，沒有更好的也換一個人看看。 */
export const MAX_SHOT_MINUTES = 150
/** 新的事要比現在拍的精彩多少才插播。 */
const CUT_IN_MARGIN = 3
/** 日誌裡多久以內的事還算「正在發生」。 */
const RECENT_MINUTES = 20

/** 每位居民現在有多值得拍。 */
export function shotScores(residents: readonly DirectorResident[], journal: readonly JournalEntry[], now: number, skip: ReadonlySet<string> = new Set()): Map<string, number> {
  const scores = new Map<string, number>()
  const add = (id: string, value: number) => { if (!skip.has(id)) scores.set(id, Math.max(scores.get(id) ?? 0, value)) }
  for (const resident of residents) {
    if (resident.interaction?.kind === 'chat') add(resident.id, resident.interaction.topic === '吵了一架' ? 8 : 3)
    else if (resident.activity !== 'resting' && resident.activity !== 'walking') add(resident.id, 0.5)
    else if (resident.activity === 'walking') add(resident.id, 0.2)
  }
  const present = new Set(residents.map(({ id }) => id))
  for (const entry of journal) {
    if (now - entry.time > RECENT_MINUTES) break
    const score = episodeScore(entry)
    if (score < 2) continue
    // 越新的事越值得拍。
    const fresh = score * (1 - (now - entry.time) / (RECENT_MINUTES * 2))
    for (const id of entry.residentIds.slice(0, 2)) if (present.has(id)) add(id, fresh)
  }
  return scores
}

/** 下一個鏡頭：現在拍的還不夠久就繼續；有更精彩的就插播；拍太久了就換人。 */
export function directorPick(residents: readonly DirectorResident[], journal: readonly JournalEntry[], now: number, current: DirectorShot | null, skip: ReadonlySet<string> = new Set()): DirectorShot | null {
  const scores = shotScores(residents, journal, now, skip)
  const ranked = [...scores].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
  const stillHere = current && residents.some(({ id }) => id === current.residentId)
  if (!ranked.length) return stillHere ? current : null
  const [bestId, bestScore] = ranked[0]
  if (!current || !stillHere) return { residentId: bestId, since: now, score: bestScore }
  const currentScore = scores.get(current.residentId) ?? 0
  const age = now - current.since
  if (bestId !== current.residentId && bestScore >= currentScore + CUT_IN_MARGIN) return { residentId: bestId, since: now, score: bestScore }
  if (age < MIN_SHOT_MINUTES) return current
  // 拍夠久了：同樣精彩就留著，有更好的才換；太久了就換下一個值得看的人。
  if (bestId !== current.residentId && bestScore > currentScore) return { residentId: bestId, since: now, score: bestScore }
  if (age >= MAX_SHOT_MINUTES) {
    const other = ranked.find(([id]) => id !== current.residentId)
    if (other && other[1] > 0.3) return { residentId: other[0], since: now, score: other[1] }
  }
  return current
}
