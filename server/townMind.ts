import { z } from 'zod/v4'
import { createAiRouter, type AiRouterOptions } from './aiRouter.ts'
import type { CallFailure } from './claude.ts'
import { STYLE_LIMIT, withStyle } from './storyStyle.ts'
import { readBody, sameOriginRequest, sendJson, TALK_MODEL, type HttpRequest, type HttpResponse } from './townTalk.ts'

/**
 * 居民的「腦」：每晚回想當天寫成心得與目標，每天早上依個性、心得與記憶替自己排行程。
 * 伺服器只負責問 Claude 並整理格式；行程是否走得通，由模擬再檢查一次。
 */

export const MIND_MODEL = TALK_MODEL
const MAX_STOPS = 6

const id = z.string().regex(/^[a-z]{1,16}$/)
const person = z.object({ id, name: z.string().min(1).max(8), persona: z.string().min(1).max(80) })
const lines = (count: number, length: number) => z.array(z.string().max(length)).max(count)

export const planRequestSchema = z.object({
  resident: person.extend({ work: z.string().max(40) }),
  places: z.array(z.object({ id: z.string().regex(/^[a-z][a-z-]{0,31}$/), name: z.string().min(1).max(16), use: z.string().max(40) })).min(2).max(10),
  others: z.array(person).max(8),
  lifeDay: z.number().int().min(1).max(100_000),
  forToday: z.boolean(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  reflections: lines(5, 80),
  goals: lines(3, 40),
  memories: lines(12, 80),
  usual: lines(6, 40),
  /** 有店要顧的人：上班的地方（可省略）。九點到五點要待在那裡。 */
  shift: z.string().max(16).optional(),
  news: lines(5, 80).default([]),
  weather: z.string().max(40).optional(),
  alert: z.string().max(40).optional(),
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  /** 這位居民由哪一家 AI 負責（可省略，省略就是 Claude）。 */
  ai: z.enum(['claude', 'deepseek']).optional(),
})
export type PlanRequest = z.input<typeof planRequestSchema>

const placeSchema = z.object({ id: z.string().regex(/^[a-z][a-z-]{0,31}$/), name: z.string().min(1).max(16), use: z.string().max(40) })

export const decideRequestSchema = z.object({
  resident: person,
  places: z.array(placeSchema).min(2).max(10),
  others: z.array(person.extend({ now: z.string().max(40) })).max(8),
  lifeDay: z.number().int().min(1).max(100_000),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  doing: z.string().max(40),
  next: z.string().max(40),
  trigger: z.string().max(80),
  news: lines(5, 80),
  goals: lines(3, 40),
  reflections: lines(3, 80),
  memories: lines(8, 80),
  weather: z.string().max(40).optional(),
  alert: z.string().max(40).optional(),
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  /** 這位居民由哪一家 AI 負責（可省略，省略就是 Claude）。 */
  ai: z.enum(['claude', 'deepseek']).optional(),
})
export type DecideRequest = z.infer<typeof decideRequestSchema>

/** 心裡閃過的一個念頭：剛發生了什麼、身邊有誰、最近想過什麼（避免重複）。 */
export const thinkRequestSchema = z.object({
  resident: person,
  others: z.array(person.extend({ now: z.string().max(40) })).max(8),
  lifeDay: z.number().int().min(1).max(100_000),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  doing: z.string().max(40),
  next: z.string().max(40),
  triggers: lines(4, 80),
  nearby: lines(3, 8),
  recentThoughts: lines(8, 48),
  mood: z.string().max(8).optional(),
  news: lines(5, 80),
  goals: lines(3, 40),
  reflections: lines(3, 80),
  memories: lines(10, 120),
  weather: z.string().max(40).optional(),
  alert: z.string().max(40).optional(),
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  ai: z.enum(['claude', 'deepseek']).optional(),
})
export type ThinkRequest = z.infer<typeof thinkRequestSchema>

export const reflectRequestSchema = z.object({
  resident: person,
  lifeDay: z.number().int().min(1).max(100_000),
  memories: z.array(z.string().max(80)).min(1).max(20),
  previous: lines(5, 80),
  goals: lines(3, 40),
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  ai: z.enum(['claude', 'deepseek']).optional(),
})
export type ReflectRequest = z.infer<typeof reflectRequestSchema>

/** 影集：把這一集的精彩片段和明天已知的事，寫成前情提要、下集預告和下一集的集名。 */
export const episodeRequestSchema = z.object({
  day: z.number().int().min(1).max(100_000),
  title: z.string().max(24),
  highlights: lines(3, 80),
  teaser: lines(2, 60),
  final: z.boolean(),
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  ai: z.enum(['claude', 'deepseek']).optional(),
})
export type EpisodeRequest = z.infer<typeof episodeRequestSchema>
export interface EpisodeReply { recap: string[]; teaser: string; nextTitle: string }

export interface PlannedStopReply {
  sceneId: string; activity: 'working' | 'visiting' | 'resting'; action: string; minutes: number; meetId: string | null; note: string
  /** 這一站是為了小鎮這陣子的大事去做的（有主題時才會有）：算進主題的進度，結局看得到。 */
  themed?: boolean
}
export interface PlanReply { thought: string; stops: PlannedStopReply[] }
export interface ReflectReply { reflections: string[]; goals: string[]; mood: string; share: string }
export interface ThinkReply { thought: string; aboutId: string | null; say: string }
export interface DecideReply { change: boolean; thought: string; stop: PlannedStopReply | null }

const RULES = [
  '- 使用台灣慣用的繁體中文，第一人稱，語氣自然。',
  '- 不要提到遊戲、模擬、AI 或任何現實世界的品牌與真人。',
].join('\n')

export const PLAN_SYSTEM = [
  '你在扮演一座溫馨小鎮裡的一位居民，要替自己安排一天的行程（白天是 07:00 到 21:00，晚上會回家睡覺）。',
  '請依照自己的個性、工作、最近的心得、想完成的目標和記得的事來安排，讓這一天像真的人會過的樣子。',
  '規則：',
  '- 地點只能從清單裡挑，place 填地點的 id。',
  '- activity：working 只能用在自己的工作地點；resting 只能用在自己家；其他都用 visiting。有工作的人要記得照顧自己的店。',
  '- 排 3 到 5 站，每站 20 到 120 分鐘，總長大約 300 到 600 分鐘；做完會從第一站再走一遍。',
  '- action 是 2 到 8 個字的動作，例如「沖泡咖啡」「去找鄰居聊天」「在噴泉邊寫生」。',
  '- 想見某位鄰居時，在 meet 填他的 id，並去他那時候可能在的地方；不需要就填 none。',
  '- 記得吃飯：中午或傍晚排一站吃飯，例如回自己家「煮晚餐」（煮好會坐下來吃），或去咖啡館、麵包坊吃點東西。',
  '- thought 用一句話（30 字以內）說今天心裡在想什麼；reason 簡短說明這一站的理由。',
  RULES,
].join('\n')

export const DECIDE_SYSTEM = [
  '你在扮演一座溫馨小鎮裡的一位居民。手上的事快做完了，或剛聽到一件事，要決定接下來照原本的安排，還是臨時去做別的事。',
  '- 大多數時候照原本的安排就好（choice 填 continue）。只有真的有理由才改（change），例如聽到感興趣的消息、想見某位鄰居、想完成某個目標。',
  '- 改的話只安排「一站」：place 填地點 id，activity 規則同排行程（working 只在自己的工作地點，resting 只在自己家，其他用 visiting），minutes 20 到 90 分鐘。',
  '- 聽到的消息如果有時間，要考慮現在去是否來得及、會不會太早。',
  '- action 是 2 到 8 個字的動作；meet 填想見的鄰居 id 或 none；thought 用一句話（30 字以內）說心裡的想法；reason 簡短說明。',
  '- 選 continue 時，place、activity、action 等欄位照樣要填，但不會被採用。',
  RULES,
].join('\n')

export const EPISODE_SYSTEM = [
  '你是一部溫馨小鎮生活影集的編劇兼旁白。今天這一集剛播完，請寫：',
  '- recap：給下一集開頭用的「前情提要」，1 到 3 句旁白（每句 30 字以內），把今天的精彩片段串起來，第三人稱、有畫面感。',
  '- teaser：下集預告，一句話（30 字以內），用明天已知的事製造懸念，結尾可以用刪節號。',
  '- next_title：下一集的集名，4 到 10 個字，像影集的集名，不要加「第幾集」。',
  '- 最終集時，預告要讓人感覺結局就要揭曉。',
  '- 只根據提供的片段和已知的事，不要編造沒發生的大事件；人名照原本的寫。',
  '- 使用台灣慣用的繁體中文。不要提到遊戲、模擬、AI 或任何現實世界的品牌與真人。',
].join('\n')

export function buildEpisodePrompt(request: EpisodeRequest): string {
  return [
    `剛播完的是第 ${request.day} 集「${request.title}」。`,
    request.theme ? `這一季的主線：${request.theme}` : '',
    `這一集的精彩片段：\n${request.highlights.length ? request.highlights.map((line) => `- ${line}`).join('\n') : '- （平靜的一天，沒有特別的大事）'}`,
    `明天已知的事：\n${request.teaser.map((line) => `- ${line}`).join('\n')}`,
    request.final ? '下一集是最終集。' : '',
  ].filter(Boolean).join('\n')
}

const episodeSchema = z.object({ recap: z.array(z.string()), teaser: z.string(), next_title: z.string() })

export function normalizeEpisode(value: z.infer<typeof episodeSchema>): EpisodeReply {
  return {
    recap: value.recap.map((line) => short(line, 40)).filter(Boolean).slice(0, 3),
    teaser: short(value.teaser, 40),
    nextTitle: short(value.next_title.replace(/^第.{1,4}集[：:・ ]*/, ''), 12),
  }
}

export const THINK_SYSTEM = [
  '你在扮演一座溫馨小鎮裡的一位居民。此刻心裡閃過一個念頭，請把它寫出來。',
  '- thought：一句內心話（12 到 36 字），像人真的會想的：對剛才那件事的感受、對某位鄰居的看法、猶豫、打算，或由眼前的事聯想到的回憶。',
  '- 要接著「剛剛發生的事」和「記得的事」往下想。別人剛對我說過的話最重要：我同不同意、在不在意、被觸動了什麼、想怎麼回應他。不要只是重述發生了什麼。',
  '- 沒有剛發生的事時，就從正在做的事、身邊的人、聽說的消息或想完成的事裡挑一件來想。',
  '- 要符合自己的個性和現在的心情。絕對不要和「最近想過的」重複或相似：換一件事、換一個角度想。',
  '- about：這個念頭主要跟哪位鄰居有關，填他的 id；跟誰都無關就填 none。',
  '- say：下次見到那位鄰居時想對他說的一句話（24 字以內），要是能接著你們之前聊的內容最好；沒有就留空字串。',
  '- 只根據提供的資訊，不要編造沒發生過的大事件。',
  RULES,
].join('\n')

export const REFLECT_SYSTEM = [
  '你在扮演一座溫馨小鎮裡的一位居民，睡前回想今天發生的事。',
  '- reflections：寫 1 到 3 條心得，每條 30 字以內。可以是對某位鄰居的感受、今天學到的事，或想改變的習慣。',
  '- goals：寫 0 到 2 個接下來幾天想做的小事，每個 16 字以內，要是在小鎮裡做得到的（例如「到書屋借一本旅行書」）。',
  '- mood：用 2 到 4 個字形容現在的心情。',
  '- share：想讓鄰居們知道的一件事（20 字以內），例如打算辦的小活動、店裡的新東西；要寫清楚時間或地點。沒有就留空字串，大多數晚上都是空的。',
  '- 只根據提供的記憶，不要編造沒發生過的大事件。',
  RULES,
].join('\n')

/** 這場遊戲的主題：一直在大家心上，但不是每件事都要扯上它。 */
export const themeLine = (theme: string) => `小鎮這陣子的大事：${theme}（依自己的個性和身分對這件事有自己的態度和行動；常會想到、聊到它，但不必每件事都扯上它）`

/** 看天氣給的提醒：下雨才帶傘；起霧看不清楚遠處；其他時候不必帶傘。 */
export const weatherHint = (weather: string) => /雨/.test(weather) ? '（下雨：戶外的行程要帶傘，或改到室內）'
  : /霧/.test(weather) ? '（起霧：看不清楚遠處，不適合看風景、划船；沒有下雨，不必帶傘）'
    : '（沒有下雨，不必帶傘）'

/** 天氣與小鎮正在發生的事：下雨時少排戶外行程，出事時可以去關心或避開。 */
const situationLines = ({ weather, alert, theme }: { weather?: string; alert?: string; theme?: string }) => [
  ...(theme ? [themeLine(theme)] : []),
  ...(weather ? [`天氣：${weather}${weatherHint(weather)}`] : []),
  ...(alert ? [`小鎮此刻發生的事：${alert}`] : []),
]

/** 店員的上班時間：這段時間排了別的事也不會去，先講清楚，行程才排得合理。 */
export const shiftLine = (shop: string) => `我的上班時間是早上 9 點到下午 5 點，這段時間要待在${shop}工作，不能隨便離開（中午可以去吃午餐）；其他想做的事排在上班前或下班後。`

/** 有主題時多填一欄：這一站是不是為了那件大事。結局會看大家為主題做了多少事，照行程走的人也要算得到。 */
export const themeStopLine = (what: string) => `${what}如果主要是為了「小鎮這陣子的大事」去做的（幫忙準備、練習、採買要用的東西、調查、出一份力），theme 填 yes；上班、吃飯、休息、平常的事，或只是順便聊到、路過看看的，填 no。`

const bullet = (items: readonly string[], empty: string) => items.length ? items.map((item) => `- ${item}`).join('\n') : empty

export function buildPlanPrompt(request: PlanRequest): string {
  const { resident } = request
  return [
    `我是${resident.name}（${resident.persona}）。工作：${resident.work || '沒有固定工作'}。`,
    `現在是小鎮生活的第 ${request.lifeDay} 天 ${request.time}，要安排的是${request.forToday ? '今天接下來' : '明天一整天'}的行程。`,
    ...(request.shift ? [shiftLine(request.shift)] : []),
    ...situationLines(request),
    ...(request.theme ? [themeStopLine('行程裡的每一站')] : []),
    `可以去的地點：\n${request.places.map((place) => `- ${place.id}：${place.name}（${place.use}）`).join('\n')}`,
    `鄰居：\n${request.others.map((other) => `- ${other.id}：${other.name}（${other.persona}）`).join('\n')}`,
    `平常的作息參考：${request.usual.join('、') || '沒有'}`,
    `最近的心得：\n${bullet(request.reflections, '（還沒有）')}`,
    `想完成的事：\n${bullet(request.goals, '（還沒有）')}`,
    `記得的事：\n${bullet(request.memories, '（還沒有）')}`,
    `聽說的消息：\n${bullet(request.news ?? [], '（沒有）')}`,
  ].join('\n')
}

export function buildDecidePrompt(request: DecideRequest): string {
  const { resident } = request
  return [
    `我是${resident.name}（${resident.persona}）。現在是小鎮生活的第 ${request.lifeDay} 天 ${request.time}。`,
    ...situationLines(request),
    ...(request.theme ? [themeStopLine('臨時改去做的事')] : []),
    `正在做：${request.doing || '沒有特別的事'}；原本接下來要：${request.next || '照平常的作息'}。`,
    `為什麼現在要想一想：${request.trigger}`,
    `可以去的地點：\n${request.places.map((place) => `- ${place.id}：${place.name}（${place.use}）`).join('\n')}`,
    `鄰居現在在做什麼：\n${request.others.map((other) => `- ${other.id}：${other.name}（${other.persona}）— ${other.now}`).join('\n')}`,
    `聽說的消息：\n${bullet(request.news, '（沒有）')}`,
    `想完成的事：\n${bullet(request.goals, '（還沒有）')}`,
    `最近的心得：\n${bullet(request.reflections, '（還沒有）')}`,
    `記得的事：\n${bullet(request.memories, '（還沒有）')}`,
  ].join('\n')
}

export function buildThinkPrompt(request: ThinkRequest): string {
  const { resident } = request
  return [
    `我是${resident.name}（${resident.persona}）。現在是小鎮生活的第 ${request.lifeDay} 天 ${request.time}${request.mood ? `，心情${request.mood}` : ''}。`,
    ...situationLines(request),
    `正在做：${request.doing || '沒有特別的事'}；接下來要：${request.next || '照平常的作息'}。`,
    `剛剛發生的事：\n${bullet(request.triggers, '（沒有特別的事）')}`,
    `就在身邊的人：${request.nearby.join('、') || '沒有人'}`,
    `鄰居現在在做什麼：\n${request.others.map((other) => `- ${other.id}：${other.name}（${other.persona}）— ${other.now}`).join('\n')}`,
    `記得的事（越後面越新）：\n${bullet(request.memories, '（還沒有）')}`,
    `聽說的消息：\n${bullet(request.news, '（沒有）')}`,
    `想完成的事：\n${bullet(request.goals, '（還沒有）')}`,
    `最近的心得：\n${bullet(request.reflections, '（還沒有）')}`,
    `最近想過的（不要重複）：\n${bullet(request.recentThoughts, '（還沒有）')}`,
  ].join('\n')
}

export function buildReflectPrompt(request: ReflectRequest): string {
  return [
    `我是${request.resident.name}（${request.resident.persona}）。今天是小鎮生活的第 ${request.lifeDay} 天，準備睡覺了。`,
    ...(request.theme ? [themeLine(request.theme)] : []),
    `今天記得的事：\n${bullet(request.memories, '（沒什麼特別的）')}`,
    `之前的心得：\n${bullet(request.previous, '（還沒有）')}`,
    `之前想完成的事：\n${bullet(request.goals, '（還沒有）')}`,
  ].join('\n')
}

const short = (text: string, limit: number) => [...text.replace(/[「」"\r\n]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, limit).join('')

function planSchemaFor(request: PlanRequest) {
  const placeIds = request.places.map(({ id: placeId }) => placeId) as [string, ...string[]]
  const meetIds: [string, ...string[]] = ['none', ...request.others.map(({ id: otherId }) => otherId)]
  const stop = z.object({
    place: z.enum(placeIds),
    activity: z.enum(['working', 'visiting', 'resting']),
    action: z.string(),
    minutes: z.number(),
    meet: z.enum(meetIds),
    reason: z.string(),
  })
  // 有主題的遊戲才多問一欄（沒有主題的遊戲，回覆的格式和原本一模一樣）。
  return z.object({ thought: z.string(), stops: z.array(request.theme ? stop.extend(themeField) : stop) })
}

const themeField = { theme: z.enum(['yes', 'no']) }
const themedOf = (value: unknown) => (value as { theme?: string }).theme === 'yes' ? { themed: true } : {}

const reflectSchema = z.object({ reflections: z.array(z.string()), goals: z.array(z.string()), mood: z.string(), share: z.string() })

function decideSchemaFor(request: DecideRequest) {
  const placeIds = request.places.map(({ id: placeId }) => placeId) as [string, ...string[]]
  const meetIds: [string, ...string[]] = ['none', ...request.others.map(({ id: otherId }) => otherId)]
  const decision = z.object({
    choice: z.enum(['continue', 'change']),
    thought: z.string(),
    place: z.enum(placeIds),
    activity: z.enum(['working', 'visiting', 'resting']),
    action: z.string(),
    minutes: z.number(),
    meet: z.enum(meetIds),
    reason: z.string(),
  })
  return request.theme ? decision.extend(themeField) : decision
}

function thinkSchemaFor(request: ThinkRequest) {
  const aboutIds: [string, ...string[]] = ['none', ...request.others.map(({ id: otherId }) => otherId)]
  return z.object({ thought: z.string(), about: z.enum(aboutIds), say: z.string() })
}

export function normalizeThought(value: z.infer<ReturnType<typeof thinkSchemaFor>>): ThinkReply {
  const aboutId = value.about === 'none' ? null : value.about
  return { thought: short(value.thought, 48), aboutId, say: aboutId ? short(value.say ?? '', 30) : '' }
}

export function normalizeDecision(value: z.infer<ReturnType<typeof decideSchemaFor>>): DecideReply {
  const action = short(value.action, 10)
  const change = value.choice === 'change' && action.length > 0
  return {
    change, thought: short(value.thought, 40),
    stop: change ? {
      sceneId: value.place, activity: value.activity, action,
      minutes: Math.round(Math.min(90, Math.max(15, Number.isFinite(value.minutes) ? value.minutes : 30))),
      meetId: value.meet === 'none' ? null : value.meet, note: short(value.reason, 40), ...themedOf(value),
    } : null,
  }
}

export function normalizePlan(value: z.infer<ReturnType<typeof planSchemaFor>>): PlanReply {
  return {
    thought: short(value.thought, 40),
    stops: value.stops.slice(0, MAX_STOPS).map((stop) => ({
      sceneId: stop.place, activity: stop.activity, action: short(stop.action, 10),
      minutes: Math.round(Math.min(150, Math.max(15, Number.isFinite(stop.minutes) ? stop.minutes : 30))),
      meetId: stop.meet === 'none' ? null : stop.meet, note: short(stop.reason, 40), ...themedOf(stop),
    })).filter(({ action }) => action.length > 0),
  }
}

export function normalizeReflection(value: z.infer<typeof reflectSchema>): ReflectReply {
  return {
    reflections: value.reflections.map((text) => short(text, 40)).filter(Boolean).slice(0, 3),
    goals: value.goals.map((text) => short(text, 24)).filter(Boolean).slice(0, 2),
    mood: short(value.mood, 8),
    share: short(value.share ?? '', 24),
  }
}

export type MindResult<T> = { ok: true; value: T } | CallFailure

export interface MindServiceOptions extends Omit<AiRouterOptions, 'requestsPerMinute' | 'maxInFlight'> {
  requestsPerMinute?: number
  maxInFlight?: number
}

export function createMindService(options: MindServiceOptions) {
  // 每位居民的想法都由他自己的 AI 寫（請求裡的 ai），兩家互不干涉。
  const router = createAiRouter({ requestsPerMinute: 40, maxInFlight: 3, ...options })
  async function plan(request: PlanRequest): Promise<MindResult<PlanReply>> {
    const result = await router.call(request.ai, {
      model: MIND_MODEL, effort: 'low', schema: planSchemaFor(request), system: withStyle(PLAN_SYSTEM, request.style), prompt: buildPlanPrompt(request),
      accept: (value) => normalizePlan(value).stops.length >= 2 ? value : null,
    })
    return result.ok ? { ok: true, value: normalizePlan(result.value) } : result
  }
  async function reflect(request: ReflectRequest): Promise<MindResult<ReflectReply>> {
    const result = await router.call(request.ai, {
      model: MIND_MODEL, effort: 'low', schema: reflectSchema, system: withStyle(REFLECT_SYSTEM, request.style), prompt: buildReflectPrompt(request),
      accept: (value) => normalizeReflection(value).reflections.length >= 1 ? value : null,
    })
    return result.ok ? { ok: true, value: normalizeReflection(result.value) } : result
  }
  async function decide(request: DecideRequest): Promise<MindResult<DecideReply>> {
    const result = await router.call(request.ai, {
      model: MIND_MODEL, effort: 'low', schema: decideSchemaFor(request), system: withStyle(DECIDE_SYSTEM, request.style), prompt: buildDecidePrompt(request),
      accept: (value) => value,
    })
    return result.ok ? { ok: true, value: normalizeDecision(result.value) } : result
  }
  async function think(request: ThinkRequest): Promise<MindResult<ThinkReply>> {
    const result = await router.call(request.ai, {
      model: MIND_MODEL, effort: 'low', schema: thinkSchemaFor(request), system: withStyle(THINK_SYSTEM, request.style), prompt: buildThinkPrompt(request),
      // 太短或跟最近想過的一樣，就當作沒寫好。
      accept: (value) => {
        const { thought } = normalizeThought(value)
        return [...thought].length >= 6 && !request.recentThoughts.includes(thought) ? value : null
      },
    })
    return result.ok ? { ok: true, value: normalizeThought(result.value) } : result
  }
  async function episode(request: EpisodeRequest): Promise<MindResult<EpisodeReply>> {
    const result = await router.call(request.ai, {
      model: MIND_MODEL, effort: 'low', schema: episodeSchema, system: withStyle(EPISODE_SYSTEM, request.style), prompt: buildEpisodePrompt(request),
      accept: (value) => {
        const reply = normalizeEpisode(value)
        return reply.recap.length >= 1 && [...reply.nextTitle].length >= 2 && reply.teaser.length > 0 ? value : null
      },
    })
    return result.ok ? { ok: true, value: normalizeEpisode(result.value) } : result
  }
  const status = () => ({ enabled: router.usable(), model: router.model('claude') ?? MIND_MODEL, providers: router.providers(), ...router.stats() })
  return { plan, reflect, decide, think, episode, status }
}

export type MindService = ReturnType<typeof createMindService>

export function createMindMiddleware(service: MindService) {
  return async (request: HttpRequest, response: HttpResponse, next: () => void) => {
    const url = request.url?.split('?')[0]
    if (url === '/api/mind/status' && request.method === 'GET') return sendJson(response, 200, service.status())
    if (url !== '/api/mind/plan' && url !== '/api/mind/reflect' && url !== '/api/mind/decide' && url !== '/api/mind/think' && url !== '/api/mind/episode') return next()
    if (request.method !== 'POST') return sendJson(response, 405, { error: 'method' })
    if (!sameOriginRequest(request)) return sendJson(response, 403, { error: 'origin' })
    let body: unknown
    try {
      body = JSON.parse(await readBody(request))
    } catch {
      return sendJson(response, 400, { error: 'invalid' })
    }
    if (url === '/api/mind/plan') {
      const parsed = planRequestSchema.safeParse(body)
      if (!parsed.success) return sendJson(response, 400, { error: 'invalid' })
      const result = await service.plan(parsed.data)
      return result.ok ? sendJson(response, 200, result.value) : sendJson(response, result.status, { error: result.reason })
    }
    if (url === '/api/mind/decide') {
      const parsed = decideRequestSchema.safeParse(body)
      if (!parsed.success) return sendJson(response, 400, { error: 'invalid' })
      const result = await service.decide(parsed.data)
      return result.ok ? sendJson(response, 200, result.value) : sendJson(response, result.status, { error: result.reason })
    }
    if (url === '/api/mind/think') {
      const parsed = thinkRequestSchema.safeParse(body)
      if (!parsed.success) return sendJson(response, 400, { error: 'invalid' })
      const result = await service.think(parsed.data)
      return result.ok ? sendJson(response, 200, result.value) : sendJson(response, result.status, { error: result.reason })
    }
    if (url === '/api/mind/episode') {
      const parsed = episodeRequestSchema.safeParse(body)
      if (!parsed.success) return sendJson(response, 400, { error: 'invalid' })
      const result = await service.episode(parsed.data)
      return result.ok ? sendJson(response, 200, result.value) : sendJson(response, result.status, { error: result.reason })
    }
    const parsed = reflectRequestSchema.safeParse(body)
    if (!parsed.success) return sendJson(response, 400, { error: 'invalid' })
    const result = await service.reflect(parsed.data)
    return result.ok ? sendJson(response, 200, result.value) : sendJson(response, result.status, { error: result.reason })
  }
}
