/**
 * 小說劇場的劇本包：由 tools/story-pack 從小說轉出來，小鎮的劇場模式讀它（設計見 docs/novel-theater-design.md）。
 * 每個文字欄位的上限都對齊小鎮送給 AI 的欄位上限，轉換工具會先截好，這裡只負責檢查。
 */
import { z } from 'zod'

export const STORY_LIMITS = {
  name: 6,
  persona: 80,
  tone: 60,
  placeName: 16,
  placeUse: 40,
  premise: 120,
  notice: 40,
  goal: 40,
  beat: 40,
} as const

const text = (max: number) => z.string().min(1).max(max).refine((value) => [...value].length <= max, `最多 ${max} 字`)
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))

/** 事件可以排的時段：一般 07:00–21:00；改主意只在 07:30–19:30 有用（小鎮只在這段時間處理）。 */
export const BEAT_WINDOW = { earliest: 7 * 60, latest: 21 * 60 } as const
export const DECIDE_WINDOW = { earliest: 7 * 60 + 30, latest: 19 * 60 + 30 } as const

/** 兩句話有多像（0 到 1）：去掉空白與標點後，比較相連兩個字的重疊程度。 */
export function textSimilarity(left: string, right: string): number {
  const pairs = (text: string) => {
    const chars = [...text.replace(/[\s\p{P}\p{S}]/gu, '')]
    const counts = new Map<string, number>()
    for (let index = 0; index + 1 < chars.length; index += 1) {
      const pair = chars[index] + chars[index + 1]
      counts.set(pair, (counts.get(pair) ?? 0) + 1)
    }
    return { counts, total: Math.max(0, chars.length - 1) }
  }
  const a = pairs(left), b = pairs(right)
  if (!a.total || !b.total) return left.trim() === right.trim() ? 1 : 0
  let shared = 0
  for (const [pair, count] of a.counts) shared += Math.min(count, b.counts.get(pair) ?? 0)
  return (2 * shared) / (a.total + b.total)
}

/** 公告事件和這一章的公告（或同一章較早的公告事件）這麼像，就算重複，不再貼一次。 */
export const SAME_NOTICE = 0.5
export const sameNotice = (left: string, right: string) => textSimilarity(left, right) >= SAME_NOTICE

const beatSchema = z.object({
  id: z.string().min(1).max(32),
  at: clock,
  kind: z.enum(['notice', 'whisper', 'decide']),
  to: z.string().optional(),
  text: text(STORY_LIMITS.beat),
}).superRefine((beat, context) => {
  const window = beat.kind === 'decide' ? DECIDE_WINDOW : BEAT_WINDOW
  const minute = minutesOf(beat.at)
  if (minute < window.earliest || minute > window.latest) context.addIssue({ code: 'custom', message: `${beat.kind} 的時間要在 ${window === DECIDE_WINDOW ? '07:30–19:30' : '07:00–21:00'}`, path: ['at'] })
  if (beat.kind !== 'notice' && !beat.to) context.addIssue({ code: 'custom', message: `${beat.kind} 要指定對象`, path: ['to'] })
})

export const storyPackSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
  title: z.string().min(1).max(40),
  emoji: z.string().min(1).max(8),
  source: z.object({ manifestId: z.string(), file: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/), volume: z.number().int().min(1) }),
  style: z.object({ tone: text(STORY_LIMITS.tone) }),
  cast: z.array(z.object({
    slot: z.string().min(1),
    name: text(STORY_LIMITS.name),
    persona: text(STORY_LIMITS.persona),
    /** 完整角色卡，只給畫面顯示，不送 AI。 */
    card: z.record(z.string(), z.string()).optional(),
  })).min(1),
  places: z.array(z.object({ placeId: z.string().min(1), name: text(STORY_LIMITS.placeName), use: text(STORY_LIMITS.placeUse) })),
  chapters: z.array(z.object({
    index: z.number().int().min(1),
    title: z.string().min(1).max(40),
    premise: text(STORY_LIMITS.premise),
    notice: text(STORY_LIMITS.notice),
    goals: z.record(z.string(), text(STORY_LIMITS.goal)),
    beats: z.array(beatSchema),
  })).min(1),
})

export type StoryPack = z.infer<typeof storyPackSchema>
export type StoryBeat = StoryPack['chapters'][number]['beats'][number]

/** 劇本包目錄：`public/story-packs/index.json`。 */
export const storyIndexSchema = z.object({
  packs: z.array(z.object({ id: z.string(), title: z.string(), emoji: z.string(), volume: z.number().int(), chapters: z.number().int() })),
})
export type StoryIndex = z.infer<typeof storyIndexSchema>

export interface TownSlots {
  /** 可以給書中角色的居民 id（不含鎮長）。 */
  slots: readonly string[]
  /** AI 看得到的地點 id。 */
  places: readonly string[]
}

/** 劇本包跟這座小鎮對不對得上：角色槽位、地點、目標與事件的對象都要存在。回傳問題清單，空的就是沒問題。 */
export function packProblems(pack: StoryPack, town: TownSlots): string[] {
  const problems: string[] = []
  const slots = new Set(town.slots)
  const cast = new Set<string>()
  for (const { slot, name } of pack.cast) {
    if (!slots.has(slot)) problems.push(`角色「${name}」用的槽位 ${slot} 不存在或不能用`)
    if (cast.has(slot)) problems.push(`槽位 ${slot} 被分配給兩個角色`)
    cast.add(slot)
  }
  const places = new Set(town.places)
  const named = new Set<string>()
  for (const { placeId, name } of pack.places) {
    if (!places.has(placeId)) problems.push(`地點「${name}」對到的 ${placeId} 不在 AI 看得到的地點裡`)
    if (named.has(placeId)) problems.push(`場所 ${placeId} 有兩個劇中名稱`)
    named.add(placeId)
  }
  pack.chapters.forEach((chapter, position) => {
    if (chapter.index !== position + 1) problems.push(`第 ${position + 1} 個章節的編號是 ${chapter.index}`)
    for (const slot of Object.keys(chapter.goals)) if (!cast.has(slot)) problems.push(`第${chapter.index}章的目標給了沒有角色的槽位 ${slot}`)
    const ids = new Set<string>()
    for (const beat of chapter.beats) {
      if (ids.has(beat.id)) problems.push(`第${chapter.index}章有重複的事件 id ${beat.id}`)
      ids.add(beat.id)
      if (beat.to && !cast.has(beat.to)) problems.push(`第${chapter.index}章的事件 ${beat.id} 的對象 ${beat.to} 沒有角色`)
    }
  })
  return problems
}
