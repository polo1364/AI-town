/**
 * 用 AI 從小說抽出劇本需要的東西：每章劇本、全書角色、地點對照。
 * AI 的回答先用寬鬆的 schema 收下（不限字數），之後由 assemble.ts 截到小鎮的上限並記在報告裡。
 */
import { z } from 'zod/v4'
import type { SplitChapter } from './split'

/** 呼叫一次 AI 並回傳結構化結果；失敗就丟錯。 */
export type AskAi = <T>(request: { schema: z.ZodType<T>; system: string; prompt: string }) => Promise<T>

const RULES = [
  '- 一律使用台灣慣用的繁體中文。',
  '- 只根據提供的原文，不要編造原文沒有的情節或角色。',
  '- 不要寫血腥、暴力的細節，用含蓄的說法帶過。',
].join('\n')

export const chapterReplySchema = z.object({
  summary: z.string(),
  premise: z.string(),
  notice: z.string(),
  characters: z.array(z.object({ name: z.string(), doing: z.string() })),
  places: z.array(z.string()),
  goals: z.array(z.object({ name: z.string(), goal: z.string() })),
  beats: z.array(z.object({ time: z.string(), kind: z.enum(['notice', 'whisper', 'decide']), who: z.string(), text: z.string() })),
})
export type ChapterReply = z.infer<typeof chapterReplySchema>

const CHAPTER_SYSTEM = [
  '你是改編編劇，要把小說的一章改編成一座小鎮一天的「劇本大綱」，讓小鎮居民扮演書中角色即興演出。',
  '請讀完這一章，回答：',
  '小鎮的一天只演 07:00 到 21:00：原著發生在深夜或清晨的情節，要依先後順序壓縮、提前到這段時間裡（例如半夜的決戰改在傍晚）。',
  '所有文字都寫成書中世界裡的事，不要出現「居民」「扮演」「演員」「小鎮」「劇本」這類字眼。',
  '- summary：這一章發生了什麼，150 字以內，給後面的章節參考。',
  '- premise：這一天的情境，寫給所有演員看，100 字以內，像舞台說明（誰、在哪、為了什麼、氣氛如何）。',
  '- notice：當天早上張貼在公告欄的一句話，40 字以內，要像書中世界會出現的告示。',
  '- characters：這章有登場的角色，name 用原文的全名，doing 用 20 字以內寫他這章在做什麼。',
  '- places：這章出現的地點名稱（原文寫法）。',
  '- goals：每位登場角色這一天想做的事，name 用全名，goal 用 30 字以內，要具體、做得到。',
  '- beats：3 到 6 個關鍵轉折，依時間排序，平均分散在一天裡。time 用 24 小時制 HH:MM，一定要在 07:00–21:00 之間；',
  '  kind 是 notice（公告，大家都知道）、whisper（某個角色私下得知一件事）或 decide（某個角色因為某件事改變今天的行動，時間要在 07:30–19:30）；',
  '  who 是 whisper、decide 的對象全名，notice 填空字串；text 用 35 字以內寫發生的事。',
  RULES,
].join('\n')

export async function extractChapter(ask: AskAi, input: { book: string; chapter: SplitChapter; previous?: string }): Promise<ChapterReply> {
  const prompt = [
    `書名：${input.book}`,
    input.previous ? `前情提要：${input.previous}` : '',
    `第${input.chapter.number}章：${input.chapter.title}`,
    '',
    input.chapter.scenes.map((scene, index) => `【場景 ${index + 1}】\n${scene}`).join('\n\n'),
  ].filter((line) => line !== '').join('\n')
  return ask({ schema: chapterReplySchema, system: CHAPTER_SYSTEM, prompt })
}

export const castReplySchema = z.object({
  tone: z.string(),
  characters: z.array(z.object({
    name: z.string(),
    gender: z.enum(['male', 'female']),
    role: z.string(),
    personality: z.string(),
    voice: z.string(),
    goal: z.string(),
    relations: z.string(),
    importance: z.number(),
  })),
})
export type CastReply = z.infer<typeof castReplySchema>

const CAST_SYSTEM = [
  '你是選角導演，要替小說整理角色卡，讓小鎮居民扮演他們。',
  '- tone：用 50 字以內描述這本書演出時的語氣，例如「奇幻懸疑的校園故事，語氣緊張但不血腥」。',
  '- characters：列出有台詞或推動劇情的角色，name 用全名；gender 是 male 或 female；',
  '  role 是在故事裡的定位（10 字以內）；personality 是個性（30 字以內）；voice 是說話習慣（20 字以內）；',
  '  goal 是他在整本書想要的東西（20 字以內）；relations 是和其他角色的關係（40 字以內）；',
  '  importance 用 1 到 5 表示戲份，5 是主角。',
  RULES,
].join('\n')

export async function extractCast(ask: AskAi, input: { book: string; opening: string; summaries: string[]; appearances: Record<string, number> }): Promise<CastReply> {
  const prompt = [
    `書名：${input.book}`,
    `各章摘要：\n${input.summaries.map((summary, index) => `${index + 1}. ${summary}`).join('\n')}`,
    `登場次數：${Object.entries(input.appearances).map(([name, count]) => `${name}（${count} 章）`).join('、')}`,
    `第一章開頭原文：\n${input.opening}`,
  ].join('\n\n')
  return ask({ schema: castReplySchema, system: CAST_SYSTEM, prompt })
}

export const placeReplySchema = z.object({
  places: z.array(z.object({ bookPlace: z.string(), placeId: z.string(), name: z.string(), use: z.string() })),
})
export type PlaceReply = z.infer<typeof placeReplySchema>

const PLACE_SYSTEM = [
  '你是美術指導，要把小說裡的地點對應到一座小鎮現有的場所，讓居民在那裡演出。',
  '- 每個小說地點挑一個用途最接近的小鎮場所，placeId 只能從清單裡挑；一個小鎮場所只能對一個小說地點（意思相近的地點挑最重要的那個），其餘略過。',
  '- name 是這個場所在劇中要叫的名字（12 字以內，通常就是小說地點名）；use 用 30 字以內說明在劇中可以在那裡做什麼。',
  '- 對不上的地點可以略過。',
  RULES,
].join('\n')

export async function extractPlaces(ask: AskAi, input: { book: string; bookPlaces: Record<string, number>; townPlaces: { id: string; name: string; use: string }[] }): Promise<PlaceReply> {
  const prompt = [
    `書名：${input.book}`,
    `小說地點（出現章數）：${Object.entries(input.bookPlaces).sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name}（${count}）`).join('、')}`,
    `小鎮場所：\n${input.townPlaces.map(({ id, name, use }) => `- ${id}：${name}（${use}）`).join('\n')}`,
  ].join('\n\n')
  return ask({ schema: placeReplySchema, system: PLACE_SYSTEM, prompt })
}
