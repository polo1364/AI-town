import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { buildTalkPrompt, createTalkMiddleware, createTalkService, normalizeLines, TALK_MODEL, talkRequestSchema, type TalkRequest } from './townTalk.ts'

const request: TalkRequest = {
  speakers: [
    { id: 'lin', name: '小霖', persona: '咖啡館店長' },
    { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' },
  ],
  place: '溪畔小屋', time: '18:30', topic: '一起準備晚餐',
  friendship: { value: 52, label: '熟識' },
  recent: ['小夏在小麥咖啡館點了一杯咖啡'],
  example: ['要不要一起煮晚餐？', '好啊，我來切菜！'],
}

const reply = (lines: { speaker: 'A' | 'B'; text: string }[], stop_reason = 'end_turn') =>
  ({ stop_reason, parsed_output: { lines }, usage: { input_tokens: 420, output_tokens: 90 } })

describe('town talk endpoint', () => {
  it('builds a prompt with both residents, the place, friendship and recent events', () => {
    const prompt = buildTalkPrompt(request)
    expect(prompt).toContain('A：小霖（咖啡館店長）')
    expect(prompt).toContain('B：阿辰（雜貨鋪老闆）')
    expect(prompt).toContain('溪畔小屋')
    expect(prompt).toContain('熟識（52/100）')
    expect(prompt).toContain('小夏在小麥咖啡館點了一杯咖啡')
  })

  it('tells each speaker their goal for the day only when the novel theater gives one', () => {
    expect(buildTalkPrompt(request)).not.toContain('今天想做的事')
    const withGoal: TalkRequest = { ...request, speakers: [{ ...request.speakers[0], goal: '查出地下怪聲的來源' }, request.speakers[1]] }
    expect(talkRequestSchema.safeParse(withGoal).success).toBe(true)
    const prompt = buildTalkPrompt(withGoal)
    expect(prompt).toContain('A 今天想做的事：查出地下怪聲的來源')
    expect(prompt).not.toContain('B 今天想做的事')
    expect(talkRequestSchema.safeParse({ ...request, speakers: [{ ...request.speakers[0], goal: 'x'.repeat(41) }, request.speakers[1]] }).success).toBe(false)
  })

  it('mentions the weather and what is happening in town only when given', () => {
    expect(buildTalkPrompt(request)).not.toContain('天氣')
    const prompt = buildTalkPrompt({ ...request, weather: '外面下著小雨', alert: '花房的廚房冒出濃煙（正在處理）' })
    expect(prompt).toContain('；天氣：外面下著小雨')
    expect(prompt).toContain('小鎮此刻發生的事：花房的廚房冒出濃煙（正在處理）')
    expect(talkRequestSchema.safeParse({ ...request, weather: 'x'.repeat(41) }).success).toBe(false)
  })

  it('rejects requests that do not look like a resident chat', () => {
    expect(talkRequestSchema.safeParse(request).success).toBe(true)
    expect(talkRequestSchema.safeParse({ ...request, place: 'x'.repeat(200) }).success).toBe(false)
    expect(talkRequestSchema.safeParse({ ...request, speakers: [request.speakers[0]] }).success).toBe(false)
  })

  it('cleans quotes, caps the length and keeps at most four lines', () => {
    const lines = normalizeLines(request, [
      { speaker: 'A', text: '「今晚煮咖哩好嗎？」' },
      { speaker: 'B', text: '好' + '啊'.repeat(60) },
      { speaker: 'A', text: '   ' },
      { speaker: 'A', text: '我去拿馬鈴薯。' },
      { speaker: 'B', text: '我來洗米。' },
      { speaker: 'A', text: '太好了。' },
    ])
    expect(lines.map((line) => line.speakerId)).toEqual(['lin', 'chen', 'lin', 'chen'])
    expect(lines[0].text).toBe('今晚煮咖哩好嗎？')
    expect([...lines[1].text].length).toBe(32)
    expect(lines[1].text.endsWith('…')).toBe(true)
  })

  it('asks Claude Haiku 5.5 at low effort and returns the lines', async () => {
    const parse = vi.fn(async () => reply([{ speaker: 'A', text: '今晚煮咖哩好嗎？' }, { speaker: 'B', text: '好呀，我來切洋蔥！' }]))
    const service = createTalkService({ enabled: true, parse })
    const result = await service.talk(request)
    expect(result).toEqual({ ok: true, lines: [{ speakerId: 'lin', text: '今晚煮咖哩好嗎？' }, { speakerId: 'chen', text: '好呀，我來切洋蔥！' }], usage: { input: 420, output: 90 } })
    const params = parse.mock.calls[0] as unknown as [{ model: string; output_config: { effort: string } }]
    expect(params[0].model).toBe(TALK_MODEL)
    expect(TALK_MODEL).toBe('claude-haiku-5-5')
    expect(params[0].output_config.effort).toBe('low')
    expect(service.status()).toMatchObject({ enabled: true, requests: 1, inputTokens: 420, outputTokens: 90 })
  })

  it('reports refusals, too-short replies and a disabled switch as failures', async () => {
    const refused = createTalkService({ enabled: true, parse: async () => reply([], 'refusal') })
    expect(await refused.talk(request)).toMatchObject({ ok: false, reason: 'refused' })
    const short = createTalkService({ enabled: true, parse: async () => reply([{ speaker: 'A', text: '嗨' }]) })
    expect(await short.talk(request)).toMatchObject({ ok: false, reason: 'invalid' })
    const parse = vi.fn()
    const off = createTalkService({ enabled: false, parse })
    expect(await off.talk(request)).toMatchObject({ ok: false, status: 503, reason: 'unavailable' })
    expect(parse).not.toHaveBeenCalled()
    const noKey = createTalkService({ enabled: true, hasCredentials: false, parse })
    expect(noKey.status().enabled).toBe(false)
    expect(await noKey.talk(request)).toMatchObject({ ok: false, status: 503, reason: 'unavailable' })
    expect(parse).not.toHaveBeenCalled()
  })

  it('stops calling the API after an authentication error', async () => {
    const parse = vi.fn(async () => { throw new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()) })
    const service = createTalkService({ enabled: true, parse })
    expect(await service.talk(request)).toMatchObject({ ok: false, status: 503, reason: 'auth' })
    expect(await service.talk(request)).toMatchObject({ ok: false, reason: 'auth' })
    expect(parse).toHaveBeenCalledTimes(1)
    expect(service.status().enabled).toBe(false)
  })

  it('limits requests per minute so a fast town cannot run up the bill', async () => {
    let time = 0
    const parse = vi.fn(async () => reply([{ speaker: 'A', text: '早安！' }, { speaker: 'B', text: '早安～' }]))
    const service = createTalkService({ enabled: true, parse, now: () => time })
    for (let index = 0; index < 20; index += 1) expect((await service.talk(request)).ok).toBe(true)
    expect(await service.talk(request)).toMatchObject({ ok: false, status: 429, reason: 'busy' })
    time = 61_000
    expect((await service.talk(request)).ok).toBe(true)
  })

  it('serves status and validates bodies through the middleware', async () => {
    const service = createTalkService({ enabled: true, parse: async () => reply([{ speaker: 'A', text: '早安！' }, { speaker: 'B', text: '早安～' }]) })
    const middleware = createTalkMiddleware(service)
    const call = async (method: string, url: string, body?: string) => {
      const incoming = Object.assign(new EventEmitter(), { method, url, async *[Symbol.asyncIterator]() { if (body) yield body } }) as unknown as IncomingMessage
      const output = { statusCode: 0, headers: {} as Record<string, string>, body: '', setHeader(name: string, value: string) { this.headers[name] = value }, end(text: string) { this.body = text } }
      let passed = false
      await middleware(incoming, output as unknown as ServerResponse, () => { passed = true })
      return { ...output, passed, json: output.body ? JSON.parse(output.body) : null }
    }
    expect((await call('GET', '/api/talk/status')).json).toMatchObject({ enabled: true, model: 'claude-haiku-5-5' })
    expect((await call('POST', '/api/talk', '{"nope":1}')).statusCode).toBe(400)
    expect((await call('POST', '/api/talk', 'not json')).statusCode).toBe(400)
    const ok = await call('POST', '/api/talk', JSON.stringify(request))
    expect(ok.statusCode).toBe(200)
    expect(ok.json.lines).toHaveLength(2)
    expect((await call('GET', '/index.html')).passed).toBe(true)
  })

  it('refuses talk requests sent by another website', async () => {
    const parse = vi.fn(async () => reply([{ speaker: 'A', text: '早安！' }, { speaker: 'B', text: '早安～' }]))
    const middleware = createTalkMiddleware(createTalkService({ enabled: true, parse }))
    const post = async (headers: Record<string, string>) => {
      const body = JSON.stringify(request)
      const incoming = Object.assign(new EventEmitter(), { method: 'POST', url: '/api/talk', headers, async *[Symbol.asyncIterator]() { yield body } }) as unknown as IncomingMessage
      const output = { statusCode: 0, setHeader() {}, end() {} }
      await middleware(incoming, output as unknown as ServerResponse, () => {})
      return output.statusCode
    }
    expect(await post({ host: 'localhost:5173', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })).toBe(403)
    expect(await post({ host: 'localhost:5173', origin: 'https://evil.example' })).toBe(403)
    expect(parse).not.toHaveBeenCalled()
    expect(await post({ host: 'localhost:5173', origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' })).toBe(200)
  })

  it('treats an unparseable reply as one bad answer, not as a broken key', async () => {
    let broken = true
    const service = createTalkService({ enabled: true, parse: async () => {
      if (broken) throw new Anthropic.AnthropicError('Failed to parse structured output: SyntaxError: Unexpected end of JSON input')
      return reply([{ speaker: 'A', text: '早安！' }, { speaker: 'B', text: '早安～' }])
    } })
    expect(await service.talk(request)).toMatchObject({ ok: false, status: 502, reason: 'invalid' })
    broken = false
    // 下一次請求照常送出：Claude 沒有因為一次壞回應就被停用。
    expect((await service.talk(request)).ok).toBe(true)
  })
})
