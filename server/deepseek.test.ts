import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod/v4'
import { createAiSettings, createAiSettingsMiddleware } from './aiSettings.ts'
import { createDeepSeekCaller, jsonInstructions, verifyDeepSeekKey, type FetchLike } from './deepseek.ts'
import { createMindService, type ReflectRequest } from './townMind.ts'
import { createTalkService, type TalkRequest } from './townTalk.ts'

// 全部在暫存資料夾裡做，DeepSeek 和 Claude 的回應都是假的：不會呼叫真正的 API，也不會動到專案的 .env.local。
const CLAUDE_KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789'
// 假金鑰在執行時才拼出來，原始碼裡不放長得像真金鑰的字串（GitHub 推送保護會擋）。
const DEEPSEEK_KEY = ['sk', '0123456789abcdef'.repeat(2)].join('-')
let root = ''
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'town-deepseek-')) })
afterEach(() => { rmSync(root, { recursive: true, force: true }) })

const settingsFor = (extra: Partial<Parameters<typeof createAiSettings>[0]> = {}) =>
  createAiSettings({ root, enabled: true, verify: async () => 'ok', verifyDeepSeek: async () => 'ok', ...extra })

/** 假的 DeepSeek：記下送出的內容，回一段 JSON。 */
function fakeDeepSeek(content: (body: Record<string, unknown>) => unknown, status = 200) {
  const sent: Array<{ url: string; body: Record<string, unknown>; auth: string }> = []
  const fetch: FetchLike = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) as Record<string, unknown> : {}
    sent.push({ url, body, auth: init.headers.Authorization })
    return {
      status, ok: status < 400,
      json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content(body)) } }], usage: { prompt_tokens: 300, completion_tokens: 40 } }),
    }
  }
  return { fetch, sent }
}

const talkRequest: TalkRequest = {
  speakers: [{ id: 'lin', name: '小霖', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
  place: '小麥咖啡館', time: '10:30', topic: '聊新的咖啡豆',
  friendship: { value: 52, label: '熟識' }, recent: [], example: ['這週的豆子帶點莓果香。', '聽起來很適合配甜點！'],
}

describe('DeepSeek', () => {
  it('asks for JSON that matches the schema, turns thinking off for quick lines and records the spend', async () => {
    const settings = settingsFor()
    await settings.saveKey(DEEPSEEK_KEY, 'deepseek')
    const deepseek = fakeDeepSeek(() => ({ line: '早安！' }))
    const caller = createDeepSeekCaller({ store: settings.store, fetch: deepseek.fetch, requestsPerMinute: 10, maxInFlight: 2 })
    const result = await caller.call({ effort: 'low', schema: z.object({ line: z.string() }), system: '系統', prompt: '說一句話', accept: (value) => value })
    expect(result).toMatchObject({ ok: true, value: { line: '早安！' }, usage: { input: 300, output: 40 } })
    const [request] = deepseek.sent
    expect(request.url).toBe('https://api.deepseek.com/chat/completions')
    expect(request.auth).toBe(`Bearer ${DEEPSEEK_KEY}`)
    expect(request.body).toMatchObject({ model: 'deepseek-flash', response_format: { type: 'json_object' }, thinking: { type: 'disabled' } })
    expect(JSON.stringify(request.body.messages)).toContain('json')
    expect(jsonInstructions(z.object({ line: z.string() }))).toContain('"line"')
    expect(settings.snapshot().usage).toEqual([expect.objectContaining({ model: 'deepseek-flash', name: 'DeepSeek Flash', requests: 1 })])
    expect(settings.snapshot().spentUsd).toBeGreaterThan(0)
  })

  it('lists the spend of each AI separately so the settings panel can show both', () => {
    const settings = settingsFor()
    settings.store.record('claude-haiku-5-5', { input: 1_000_000, output: 0 })
    settings.store.record('deepseek-flash', { input: 300, output: 40 })
    settings.store.record('deepseek-flash', { input: 300, output: 40 })
    const rows = settings.snapshot().usage
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ model: 'claude-haiku-5-5', provider: 'claude', requests: 1, usd: 0.1 }),
      expect.objectContaining({ model: 'deepseek-flash', provider: 'deepseek', requests: 2 }),
    ]))
    // DeepSeek Flash 尖峰：輸入每百萬 $0.30、輸出 $1.20。
    expect(rows.find((row) => row.provider === 'deepseek')?.usd).toBeCloseTo((600 * 0.3 + 80 * 1.2) / 1_000_000, 10)
    expect(settings.snapshot().spentUsd).toBeCloseTo(0.1 + (600 * 0.3 + 80 * 1.2) / 1_000_000, 10)
  })

  it('stops using a key DeepSeek rejects, and treats broken JSON as invalid', async () => {
    const settings = settingsFor()
    await settings.saveKey(DEEPSEEK_KEY, 'deepseek')
    const rejected = createDeepSeekCaller({ store: settings.store, fetch: fakeDeepSeek(() => ({}), 401).fetch, requestsPerMinute: 10, maxInFlight: 2 })
    const request = { effort: 'low' as const, schema: z.object({ line: z.string() }), system: '', prompt: '', accept: <T,>(value: T) => value }
    expect(await rejected.call(request)).toMatchObject({ ok: false, reason: 'auth' })
    expect(rejected.usable()).toBe(false)
    const broken = createDeepSeekCaller({ store: settings.store, fetch: fakeDeepSeek(() => ({ wrong: 1 })).fetch, requestsPerMinute: 10, maxInFlight: 2 })
    expect(await broken.call(request)).toMatchObject({ ok: false, reason: 'invalid' })
    expect(await verifyDeepSeekKey(DEEPSEEK_KEY, fakeDeepSeek(() => ({}), 401).fetch)).toBe('auth')
    expect(await verifyDeepSeekKey(DEEPSEEK_KEY, fakeDeepSeek(() => ({})).fetch)).toBe('ok')
  })

  it('keeps its own key line in .env.local next to the Claude key, and can clear only itself', async () => {
    writeFileSync(join(root, '.env.local'), `TOWN_AI=on\nANTHROPIC_API_KEY=${CLAUDE_KEY}\n`)
    const settings = settingsFor()
    expect(await settings.saveKey('sk-ant-not-deepseek', 'deepseek')).toEqual({ ok: false, reason: 'format' })
    expect(await settingsFor({ verifyDeepSeek: async () => 'auth' }).saveKey(DEEPSEEK_KEY, 'deepseek')).toEqual({ ok: false, reason: 'auth' })
    expect(await settings.saveKey(DEEPSEEK_KEY, 'deepseek')).toEqual({ ok: true })
    expect(readFileSync(join(root, '.env.local'), 'utf8')).toBe(`TOWN_AI=on\nANTHROPIC_API_KEY=${CLAUDE_KEY}\nDEEPSEEK_API_KEY=${DEEPSEEK_KEY}\n`)
    expect(settings.snapshot().deepseek).toMatchObject({ configured: true, keySource: 'file', model: 'deepseek-flash' })
    expect(settings.snapshot().deepseek.keyPreview).not.toContain(DEEPSEEK_KEY.slice(12, 30))
    // 重新開伺服器也讀得到；換模型會存起來。
    expect(settingsFor().store.deepseek.apiKey).toBe(DEEPSEEK_KEY)
    expect(settings.update({ deepseekModel: 'deepseek-v4-pro' })).toBe(true)
    expect(settings.update({ deepseekModel: 'gpt-imaginary' })).toBe(false)
    expect(settingsFor().store.deepseek.model).toBe('deepseek-v4-pro')
    settings.clearKey('deepseek')
    expect(readFileSync(join(root, '.env.local'), 'utf8')).toBe(`TOWN_AI=on\nANTHROPIC_API_KEY=${CLAUDE_KEY}\n`)
    expect(settings.store.apiKey).toBe(CLAUDE_KEY)
    expect(settings.snapshot().deepseek.configured).toBe(false)
  })

  it('takes a DeepSeek key on its own endpoint', async () => {
    const settings = settingsFor()
    const handler = createAiSettingsMiddleware(settings)
    const replies: Array<{ status: number; body: Record<string, unknown> }> = []
    const send = async (method: string, url: string, body?: unknown) => {
      const chunks = body === undefined ? [] : [JSON.stringify(body)]
      const request = Object.assign((async function* () { yield* chunks })(), { url, method, headers: { host: 'localhost' } })
      let text = ''
      const response = { statusCode: 0, setHeader: () => undefined, end: (chunk?: string) => { text = chunk ?? '' } }
      await handler(request as never, response as never, () => undefined)
      replies.push({ status: response.statusCode, body: JSON.parse(text) })
    }
    await send('POST', '/api/settings/deepseek-key', { apiKey: DEEPSEEK_KEY })
    expect(replies[0]).toMatchObject({ status: 200, body: { configured: false, deepseek: { configured: true } } })
    await send('DELETE', '/api/settings/deepseek-key')
    expect(replies[1].body).toMatchObject({ deepseek: { configured: false } })
  })
})

describe('two AIs in one town', () => {
  async function bothKeys() {
    const settings = settingsFor()
    await settings.saveKey(CLAUDE_KEY)
    await settings.saveKey(DEEPSEEK_KEY, 'deepseek')
    return settings
  }
  // 假的 Claude：記下每次的提示，回一句話。
  function fakeClaude(line: string) {
    const prompts: string[] = []
    const parse = async (params: { messages: Array<{ content: unknown }> }) => {
      prompts.push(String(params.messages[0].content))
      return { stop_reason: 'end_turn', parsed_output: { line, lines: [{ speaker: 'A', text: line }, { speaker: 'B', text: '好啊！' }], reflections: ['今天很開心'], goals: [], mood: '開心', share: '' }, usage: { input_tokens: 200, output_tokens: 30 } }
    }
    return { parse: parse as never, prompts }
  }

  it('lets each AI write only its own resident\'s line when a Claude resident meets a DeepSeek resident', async () => {
    const settings = await bothKeys()
    const claude = fakeClaude('這週的豆子好香！')
    const deepseek = fakeDeepSeek(() => ({ line: '真的嗎？我也想喝一杯。' }))
    const talk = createTalkService({ enabled: true, store: settings.store, parse: claude.parse, deepseekFetch: deepseek.fetch })
    const result = await talk.talk({ ...talkRequest, ais: ['claude', 'deepseek'] })
    expect(result).toMatchObject({ ok: true, lines: [{ speakerId: 'lin', text: '這週的豆子好香！' }, { speakerId: 'chen', text: '真的嗎？我也想喝一杯。' }] })
    // Claude 只寫小霖開口那句；DeepSeek 看到小霖說了什麼，只寫阿辰的回答。
    expect(claude.prompts).toHaveLength(1)
    expect(claude.prompts[0]).toContain('你是 A（小霖）')
    expect(deepseek.sent).toHaveLength(1)
    const deepseekPrompt = JSON.stringify(deepseek.sent[0].body.messages)
    expect(deepseekPrompt).toContain('這週的豆子好香！')
    expect(deepseekPrompt).toContain('你是 B（阿辰）')
    expect(talk.status()).toMatchObject({ enabled: true, providers: { claude: true, deepseek: true } })
  })

  it('sends each resident\'s thinking to their own AI, and falls back to the only key that is set', async () => {
    const settings = await bothKeys()
    const claude = fakeClaude('嗨')
    const deepseek = fakeDeepSeek(() => ({ reflections: ['湖邊的風很舒服'], goals: [], mood: '平靜', share: '' }))
    const mind = createMindService({ enabled: true, store: settings.store, parse: claude.parse, deepseekFetch: deepseek.fetch })
    const reflect: ReflectRequest = { resident: { id: 'hai', name: '阿海', persona: '漁夫' }, lifeDay: 2, memories: ['在溪邊釣魚'], previous: [], goals: [] }
    expect(await mind.reflect({ ...reflect, ai: 'deepseek' })).toMatchObject({ ok: true, value: { reflections: ['湖邊的風很舒服'] } })
    expect(claude.prompts).toHaveLength(0)
    expect(await mind.reflect({ ...reflect, ai: 'claude' })).toMatchObject({ ok: true, value: { reflections: ['今天很開心'] } })
    expect(deepseek.sent).toHaveLength(1)
    // 只設了 Claude：配給 DeepSeek 的居民也改用 Claude。
    const onlyClaude = settingsFor()
    onlyClaude.clearKey('deepseek')
    const fallback = fakeClaude('嗨')
    const single = createMindService({ enabled: true, store: onlyClaude.store, parse: fallback.parse, deepseekFetch: fakeDeepSeek(() => ({})).fetch })
    expect(await single.reflect({ ...reflect, ai: 'deepseek' })).toMatchObject({ ok: true })
    expect(fallback.prompts).toHaveLength(1)
    // 只是同一家的兩個人聊天：一次就寫完整段。
    const same = createTalkService({ enabled: true, store: onlyClaude.store, parse: fallback.parse })
    expect(await same.talk({ ...talkRequest, ais: ['claude', 'deepseek'] })).toMatchObject({ ok: true, lines: [{ speakerId: 'lin' }, { speakerId: 'chen' }] })
    expect(fallback.prompts).toHaveLength(2)
  })
})
