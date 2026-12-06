import { z } from 'zod/v4'
import { createClaudeCaller, type CallFailure, type ClaudeCallerOptions } from './claude.ts'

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
  /** 現在的天氣（可省略），例如「外面下著小雨」。 */
  weather: z.string().max(40).optional(),
  /** 小鎮此刻正在處理的事件（可省略），例如「花房的廚房冒出濃煙」。 */
  alert: z.string().max(40).optional(),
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

export function buildTalkPrompt(request: TalkRequest): string {
  const [a, b] = request.speakers
  return [
    `A：${a.name}（${a.persona}）`,
    `B：${b.name}（${b.persona}）`,
    `地點：${request.place}；時間：${request.time}${request.weather ? `；天氣：${request.weather}` : ''}`,
    ...(request.alert ? [`小鎮此刻發生的事：${request.alert}（可以順口提到，不必勉強）`] : []),
    `兩人交情：${request.friendship.label}（${Math.round(request.friendship.value)}/100）`,
    `話題方向：${request.topic}`,
    `參考語氣（可以完全改寫）：A「${request.example[0]}」B「${request.example[1]}」`,
    ...(request.news ? [`A 想告訴 B 一個消息：「${request.news}」（對話要自然地講到這件事，B 對這個消息有自己的反應）`] : []),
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

export interface TalkServiceOptions extends Omit<ClaudeCallerOptions, 'requestsPerMinute' | 'maxInFlight'> {
  requestsPerMinute?: number
  maxInFlight?: number
}

export function createTalkService(options: TalkServiceOptions) {
  const caller = createClaudeCaller({ requestsPerMinute: REQUESTS_PER_MINUTE, maxInFlight: MAX_IN_FLIGHT, ...options })
  async function talk(request: TalkRequest): Promise<TalkResult> {
    const result = await caller.call({
      model: TALK_MODEL,
      // 小鎮閒聊不需要深思，低 effort 讓泡泡更快出現。
      effort: 'low',
      schema: dialogueSchema,
      system: TALK_SYSTEM,
      prompt: buildTalkPrompt(request),
      accept: (value) => normalizeLines(request, value.lines).length >= 2 ? value : null,
    })
    if (!result.ok) return result
    return { ok: true, lines: normalizeLines(request, result.value.lines), usage: result.usage }
  }
  const status = () => ({ enabled: caller.usable(), model: caller.model() ?? TALK_MODEL, ...caller.stats() })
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
  for await (const chunk of request) {
    body += String(chunk)
    if (body.length > 8_000) throw new Error('body too large')
  }
  return body
}

/** Connect 風格的中介層，掛在 Vite 開發伺服器與預覽伺服器上。 */
export function createTalkMiddleware(service: TalkService) {
  return async (request: HttpRequest, response: HttpResponse, next: () => void) => {
    const url = request.url?.split('?')[0]
    if (url === '/api/talk/status' && request.method === 'GET') return sendJson(response, 200, service.status())
    if (url !== '/api/talk') return next()
    if (request.method !== 'POST') return sendJson(response, 405, { error: 'method' })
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
