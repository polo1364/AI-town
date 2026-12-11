import { z } from 'zod/v4'
import { createAiRouter, type AiRouterOptions } from './aiRouter.ts'
import { STYLE_LIMIT, withStyle } from './storyStyle.ts'
import type { CallFailure } from './claude.ts'

/**
 * 本機轉接端點：瀏覽器把「誰和誰、在哪、聊什麼」送到 /api/talk，
 * 這裡帶著金鑰向 Claude 要一小段對話，金鑰永遠不會進到網頁裡。
 */

export const TALK_MODEL = 'claude-haiku-5-5'
const MAX_LINES = 4
const MAX_LINE_LENGTH = 32
const REQUESTS_PER_MINUTE = 20
const MAX_IN_FLIGHT = 2

const speakerSchema = z.object({
  id: z.string().regex(/^[a-z]{1,16}$/),
  name: z.string().min(1).max(8),
  persona: z.string().min(1).max(80),
  /** 小說劇場：這個角色今天的劇本目標（可省略）。 */
  goal: z.string().max(40).optional(),
})

export const talkRequestSchema = z.object({
  speakers: z.tuple([speakerSchema, speakerSchema]),
  place: z.string().min(1).max(16),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  topic: z.string().min(1).max(16),
  friendship: z.object({ value: z.number().min(0).max(100), label: z.string().max(8) }),
  recent: z.array(z.string().max(80)).max(4),
  example: z.tuple([z.string().max(40), z.string().max(40)]),
  /** A 想告訴 B 的消息（可省略）。 */
  news: z.string().max(60).optional(),
  /** 兩位此刻各自心裡在想的事（可省略；沒有的那位給空字串）。 */
  minds: z.tuple([z.string().max(100), z.string().max(100)]).optional(),
  /** 現在的天氣（可省略），例如「外面下著小雨」。 */
  weather: z.string().max(40).optional(),
  /** 小鎮此刻正在處理的事件（可省略），例如「花房的廚房冒出濃煙」。 */
  alert: z.string().max(40).optional(),
  /** 這場遊戲的主題（可省略）：小鎮這陣子大家在意的事。 */
  theme: z.string().max(120).optional(),
  /** 小說劇場的故事基調（可省略）：有的話語氣照書走。 */
  style: z.string().max(STYLE_LIMIT).optional(),
  /** 兩位各自由哪一家 AI 負責（可省略，省略就是 Claude）。 */
  ais: z.tuple([z.enum(['claude', 'deepseek']), z.enum(['claude', 'deepseek'])]).optional(),
})
export type TalkRequest = z.infer<typeof talkRequestSchema>

const dialogueSchema = z.object({
  lines: z.array(z.object({ speaker: z.enum(['A', 'B']), text: z.string() })),
})

export interface TalkLine { speakerId: string; text: string }
export type TalkResult =
  | { ok: true; lines: TalkLine[]; usage: { input: number; output: number } }
  | CallFailure

/** 固定不變的編劇指示；每次請求的變動資訊都放在使用者訊息裡。 */
export const TALK_SYSTEM = [
  '你是一款溫馨小鎮生活模擬遊戲的對話編劇。',
  '每次會拿到兩位居民的資料、地點、時間、交情、話題方向和最近發生的事，請寫出他們此刻的一小段閒聊。',
  '寫作規則：',
  '- 使用台灣慣用的繁體中文口語，語氣自然、溫暖，像鄰居之間的日常。',
  '- 寫 2 到 4 句，A 先開口，之後 A、B 輪流說。',
  `- 每句不超過 ${MAX_LINE_LENGTH - 8} 個字，只寫說出口的話，不要旁白、動作描寫、引號或名字前綴。`,
  '- 話題方向只是參考，可以依地點、時段和最近發生的事自然延伸；交情越好，語氣越親近。',
  '- 不要提到遊戲、模擬、AI 或任何現實世界的品牌與真人。',
].join('\n')

/** 兩位由不同的 AI 負責時：每家只替自己的居民說話，看得到對方剛剛說了什麼，但不會替對方寫台詞。 */
export const TALK_TURN_SYSTEM = [
  '你在扮演一座溫馨小鎮裡的一位居民，正在和鄰居閒聊。',
  '每次會拿到兩位居民的資料、地點、時間、交情、話題方向和最近發生的事；你只負責其中一位，只寫他「這一次」說出口的一句話。',
  '- 使用台灣慣用的繁體中文口語，語氣自然、溫暖，符合自己的個性。',
  `- 一句話，不超過 ${MAX_LINE_LENGTH - 8} 個字，不要旁白、動作描寫、引號或名字前綴。`,
  '- 不要替對方說話，也不要提到遊戲、模擬、AI 或任何現實世界的品牌與真人。',
].join('\n')

const turnSchema = z.object({ line: z.string() })

export function buildTalkPrompt(request: TalkRequest): string {
  const [a, b] = request.speakers
  return [
    `A：${a.name}（${a.persona}）`,
    `B：${b.name}（${b.persona}）`,
    ...(a.goal ? [`A 今天想做的事：${a.goal}`] : []),
    ...(b.goal ? [`B 今天想做的事：${b.goal}`] : []),
    ...(a.goal || b.goal ? ['（想做的事會影響說話的方向，但不必直接說出來。）'] : []),
    `地點：${request.place}；時間：${request.time}${request.weather ? `；天氣：${request.weather}` : ''}`,
    ...(request.theme ? [`小鎮這陣子的大事：${request.theme}（兩人常會聊到，各有各的看法；但不必每次都聊這個）`] : []),
    ...(request.alert ? [`小鎮此刻發生的事：${request.alert}（可以順口提到，不必勉強）`] : []),
    `兩人交情：${request.friendship.label}（${Math.round(request.friendship.value)}/100）`,
    `話題方向：${request.topic}`,
    `參考語氣（可以完全改寫）：A「${request.example[0]}」B「${request.example[1]}」`,
    ...(request.news ? [`A 想告訴 B 一個消息：「${request.news}」（對話要自然地講到這件事，B 對這個消息有自己的反應）`] : []),
    ...(request.minds?.[0] ? [`A 此刻心裡想的：${request.minds[0]}`] : []),
    ...(request.minds?.[1] ? [`B 此刻心裡想的：${request.minds[1]}`] : []),
    ...(request.minds?.some(Boolean) ? ['（心裡想的事可以自然地帶進對話，尤其是想對對方說的話；對方聽了要有自己的回應。不必照念，也不用全部講出來。）'] : []),
    request.recent.length ? `最近小鎮發生的事：\n${request.recent.map((text) => `- ${text}`).join('\n')}` : '最近小鎮沒有特別的事。',
  ].join('\n')
}

/** 把模型給的句子整理成可以放進泡泡的樣子：輪流說、去掉引號、限制長度與句數。 */
export function normalizeLines(request: TalkRequest, lines: { speaker: 'A' | 'B'; text: string }[]): TalkLine[] {
  const ids = { A: request.speakers[0].id, B: request.speakers[1].id }
  return lines
    .map(({ speaker, text }) => ({ speakerId: ids[speaker], text: text.replace(/[「」『』"“”]/g, '').replace(/\s+/g, ' ').trim() }))
    .filter(({ text }) => text.length > 0)
    .slice(0, MAX_LINES)
    .map((line) => ({ ...line, text: [...line.text].length > MAX_LINE_LENGTH ? `${[...line.text].slice(0, MAX_LINE_LENGTH - 1).join('')}…` : line.text }))
}

export interface TalkServiceOptions extends Omit<AiRouterOptions, 'requestsPerMinute' | 'maxInFlight'> {
  requestsPerMinute?: number
  maxInFlight?: number
}

export function createTalkService(options: TalkServiceOptions) {
  const router = createAiRouter({ requestsPerMinute: REQUESTS_PER_MINUTE, maxInFlight: MAX_IN_FLIGHT, ...options })

  /** A 和 B 由不同的 AI 負責：A 的 AI 寫 A 開口的那句，B 的 AI 看了再寫 B 的回答。 */
  async function duet(request: TalkRequest, first: 'claude' | 'deepseek', second: 'claude' | 'deepseek'): Promise<TalkResult> {
    const [a, b] = request.speakers
    const turn = (provider: 'claude' | 'deepseek', prompt: string) => router.call(provider, {
      model: TALK_MODEL, effort: 'low', schema: turnSchema, system: withStyle(TALK_TURN_SYSTEM, request.style), prompt,
      accept: (value) => value.line.trim() ? value : null,
    })
    const base = buildTalkPrompt(request)
    const opening = await turn(first, `${base}\n\n你是 A（${a.name}）。請寫 A 先開口的第一句。`)
    if (!opening.ok) return opening
    const answer = await turn(second, `${base}\n\nA（${a.name}）剛剛說：「${opening.value.line}」\n你是 B（${b.name}）。請寫 B 的回答。`)
    if (!answer.ok) return answer
    const lines = normalizeLines(request, [{ speaker: 'A', text: opening.value.line }, { speaker: 'B', text: answer.value.line }])
    if (lines.length < 2) return { ok: false, status: 502, reason: 'invalid' }
    return { ok: true, lines, usage: { input: opening.usage.input + answer.usage.input, output: opening.usage.output + answer.usage.output } }
  }

  async function talk(request: TalkRequest): Promise<TalkResult> {
    const [wantA, wantB] = request.ais ?? ['claude', 'claude']
    const first = router.pick(wantA), second = router.pick(wantB)
    if (first && second && first !== second) return duet(request, first, second)
    const result = await router.call(first ?? wantA, {
      model: TALK_MODEL,
      // 小鎮閒聊不需要深思，低 effort 讓泡泡更快出現。
      effort: 'low',
      schema: dialogueSchema,
      system: withStyle(TALK_SYSTEM, request.style),
      prompt: buildTalkPrompt(request),
      accept: (value) => normalizeLines(request, value.lines).length >= 2 ? value : null,
    })
    if (!result.ok) return result
    return { ok: true, lines: normalizeLines(request, result.value.lines), usage: result.usage }
  }
  const status = () => ({ enabled: router.usable(), model: router.model('claude') ?? TALK_MODEL, providers: router.providers(), ...router.stats() })
  return { talk, status }
}

export type TalkService = ReturnType<typeof createTalkService>

/** 只用到的 HTTP 介面（不直接依賴 node:http，網頁版也能載入這個檔案）。 */
export interface HttpRequest extends AsyncIterable<unknown> { url?: string; method?: string; headers: Record<string, string | string[] | undefined> }
export interface HttpResponse { statusCode: number; setHeader(name: string, value: string): unknown; end(chunk?: string): unknown }

export function sendJson(response: HttpResponse, status: number, body: unknown) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(body))
}

export async function readBody(request: HttpRequest): Promise<string> {
  let body = ''
  // 串流解碼：一個中文字被切在兩塊資料之間時也不會變成亂碼。
  const decoder = new TextDecoder()
  for await (const chunk of request) {
    body += typeof chunk === 'string' ? chunk : chunk instanceof Uint8Array ? decoder.decode(chunk, { stream: true }) : String(chunk)
    if (body.length > 8_000) throw new Error('body too large')
  }
  return body + decoder.decode()
}

/**
 * 只接受同一個網址送來的請求。這些端點會花使用者的錢，
 * 不擋的話開著本機伺服器時，任何別的網頁都能偷偷呼叫模型。
 */
export function sameOriginRequest(request: HttpRequest) {
  const headers = request.headers ?? {}
  const origin = headers.origin
  const site = headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return false
  if (!origin) return true
  try { return new URL(String(origin)).host === headers.host } catch { return false }
}

/** Connect 風格的中介層，掛在 Vite 開發伺服器與預覽伺服器上。 */
export function createTalkMiddleware(service: TalkService) {
  return async (request: HttpRequest, response: HttpResponse, next: () => void) => {
    const url = request.url?.split('?')[0]
    if (url === '/api/talk/status' && request.method === 'GET') return sendJson(response, 200, service.status())
    if (url !== '/api/talk') return next()
    if (request.method !== 'POST') return sendJson(response, 405, { error: 'method' })
    if (!sameOriginRequest(request)) return sendJson(response, 403, { error: 'origin' })
    let parsed: TalkRequest
    try {
      const result = talkRequestSchema.safeParse(JSON.parse(await readBody(request)))
      if (!result.success) return sendJson(response, 400, { error: 'invalid' })
      parsed = result.data
    } catch {
      return sendJson(response, 400, { error: 'invalid' })
    }
    const result = await service.talk(parsed)
    if (result.ok) return sendJson(response, 200, { lines: result.lines })
    return sendJson(response, result.status, { error: result.reason })
  }
}
