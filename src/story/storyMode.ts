/**
 * 小說劇場模式：小鎮照劇本包一天演一章（設計見 docs/novel-theater-design.md）。
 * 這裡只放純函式；模擬（townSimulation）、居民心智（residentMinds）與畫面各自呼叫。
 */
import type { Cast } from '../simulation/residents'
import type { TownTheme } from '../simulation/themes'
import { DECIDE_WINDOW, minutesOf, type StoryPack } from './storyPack'

/** 存進模擬狀態的劇本（整份劇本包跟著存檔走，接著玩時不必再讀檔案）。 */
export interface TownStory {
  pack: StoryPack
  /** 第 1 章是第幾天（dayOf，從 0 起）。 */
  startDay: number
  /** 已經觸發過的事件 id（讀檔後不會再觸發一次）。 */
  firedBeats: string[]
  /** 已經貼出公告的最後一章（第 1 章的公告開場就貼了）。 */
  noticed?: number
}

export type StoryChapter = StoryPack['chapters'][number]
/** 劇本事件傳出的消息，來源記成這個（不是哪位居民說的）。 */
export const STORY_ORIGIN = 'story'
export type StoryBeat = StoryChapter['beats'][number]

/** 劇場主題的 id 開頭；預設主題的規則、天氣、裝飾、結局都查不到它。 */
export const STORY_THEME_PREFIX = 'story:'
export const isStoryTheme = (theme: Pick<TownTheme, 'id'> | null | undefined) => Boolean(theme?.id.startsWith(STORY_THEME_PREFIX))

export const createStory = (pack: StoryPack, startDay: number): TownStory => ({ pack, startDay, firedBeats: [], noticed: 1 })

/** 第 day 天（dayOf，從 0 起）演哪一章；還沒開演或已經演完就是 null。 */
export function chapterFor(story: TownStory | undefined, day: number): StoryChapter | null {
  if (!story) return null
  return story.pack.chapters[day - story.startDay] ?? null
}

/** 把一章變成小鎮的主題：畫面上顯示章名，AI 思考與聊天時看到這一章的情境。 */
export function storyThemeFor(pack: StoryPack, chapter: StoryChapter): TownTheme {
  return {
    id: `${STORY_THEME_PREFIX}${pack.id}`,
    name: `${pack.title}・第${chapter.index}章`,
    emoji: pack.emoji,
    prompt: chapter.premise,
    notice: chapter.notice,
    // 劇本目標不放進心裡的目標清單（睡前回想會洗掉），改由 scriptGoalOf 每次送請求時算出來。
    goals: {},
  }
}

/** 劇本的角色名字套到槽位上（只改名，不換工作，作息照原本的職業）。 */
export function storyCast(pack: StoryPack, base: Cast = {}): Cast {
  const cast: Cast = { ...base }
  for (const { slot, name } of pack.cast) cast[slot] = { ...cast[slot], name }
  return cast
}

export const storyPersonas = (pack: StoryPack): Record<string, string> => Object.fromEntries(pack.cast.map(({ slot, persona }) => [slot, persona]))
export const storyPlaces = (pack: StoryPack): Record<string, { name: string; use: string }> => Object.fromEntries(pack.places.map(({ placeId, name, use }) => [placeId, { name, use }]))

/** 演這齣戲要用到、但一開局還不在鎮上的人（新居民），開局就讓他們住進來。 */
export const storyResidentIds = (pack: StoryPack) => pack.cast.map(({ slot }) => slot)

/** 第 day 天這個角色的劇本目標。 */
export function scriptGoalOf(story: TownStory | undefined, residentId: string, day: number): string | undefined {
  return chapterFor(story, day)?.goals[residentId]
}

/** 這一章有戲的人（有劇本目標的），給 AI 的鄰居清單會先放他們。 */
export function chapterCast(story: TownStory | undefined, day: number): string[] {
  return Object.keys(chapterFor(story, day)?.goals ?? {})
}

/** 現在（timeMinutes）該觸發、還沒觸發過的事件：只看今天這一章，時間到了就算（中途開局會補上早上的）。 */
export function dueBeats(story: TownStory | undefined, timeMinutes: number): StoryBeat[] {
  const chapter = chapterFor(story, Math.floor(timeMinutes / 1440))
  if (!story || !chapter) return []
  const minute = timeMinutes % 1440
  return chapter.beats.filter((beat) => minutesOf(beat.at) <= minute && !story.firedBeats.includes(beat.id))
}

/** 劇本要某人「想一想要不要改行程」的提示（悄悄話與改主意），給居民心智用。 */
export interface StoryCue { id: string; residentId: string; trigger: string }

/** 今天已經觸發的悄悄話與改主意事件；畫面層對每一個只叫居民想一次。 */
export function storyCues(story: TownStory | undefined, timeMinutes: number): StoryCue[] {
  const chapter = chapterFor(story, Math.floor(timeMinutes / 1440))
  if (!story || !chapter) return []
  return chapter.beats
    .filter((beat) => beat.to && beat.kind !== 'notice' && story.firedBeats.includes(beat.id))
    .map((beat) => ({ id: beat.id, residentId: beat.to!, trigger: beat.kind === 'whisper' ? `剛剛得知一件事：「${beat.text}」` : beat.text }))
}

/** 這個時間居民還會依新消息改行程嗎（太早、太晚都不會）。 */
export const canDecideAt = (timeMinutes: number) => {
  const minute = timeMinutes % 1440
  return minute >= DECIDE_WINDOW.earliest && minute <= DECIDE_WINDOW.latest
}

/** 送給 AI 的故事基調：劇場裡照書的語氣，不是平常的溫馨小鎮。 */
export const storyStyle = (story: TownStory | undefined): { style?: string } => story ? { style: [...story.pack.style.tone].slice(0, 60).join('') } : {}
