import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { buildDecidePrompt, buildPlanPrompt, buildReflectPrompt, createMindMiddleware, createMindService, MIND_MODEL, type DecideRequest, type PlanRequest, type ReflectRequest } from './townMind.ts'
import { buildTalkPrompt } from './townTalk.ts'

const plan: PlanRequest = {
  resident: { id: 'lin', name: '小霖', persona: '咖啡館店長', work: '在小麥咖啡館煮咖啡' },
  places: [
    { id: 'cafe-interior', name: '小麥咖啡館', use: '喝咖啡' },
    { id: 'library-interior', name: '森林書屋', use: '看書' },
    { id: 'town-square', name: '小鎮街道', use: '散步' },
  ],
  others: [{ id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
  lifeDay: 4, forToday: false, time: '21:30',
  reflections: ['和阿辰聊天很開心'], goals: ['練習葉子拉花'], memories: ['第4天 09:00 小夏點了一杯咖啡'], usual: ['小麥咖啡館沖泡咖啡'],
}

const reflect: ReflectRequest = {
  resident: { id: 'lin', name: '小霖', persona: '咖啡館店長' }, lifeDay: 4,
  memories: ['09:00 小夏點了一杯咖啡', '15:00 和阿辰聊天｜阿辰：今天番茄很新鮮'], previous: [], goals: [],
}

const usage = { input_tokens: 900, output_tokens: 200 }

const decide: DecideRequest = {
  resident: { id: 'xia', name: '小夏', persona: '喜歡散步和下廚' },
  places: plan.places,
  others: [{ id: 'lin', name: '小霖', persona: '咖啡館店長', now: '在小麥咖啡館沖泡咖啡' }],
  lifeDay: 2, time: '14:10', doing: '在森林書屋閱讀', next: '山谷雜貨鋪採買',
  trigger: '剛剛有人悄悄告訴我：「下午三點廣場有市集」',
  news: ['下午三點廣場有市集（地點：小鎮街道；時間：第2天 15:00；有人悄悄告訴我）'], goals: [], reflections: [], memories: [],
}

const decision = (choice: 'continue' | 'change') => ({
  stop_reason: 'end_turn', usage,
  parsed_output: { choice, thought: '市集一定很熱鬧，想去逛逛！', place: 'town-square', activity: 'visiting', action: '逛市集', minutes: 200, meet: 'lin', reason: '聽說有市集' },
})

describe('resident mind endpoints', () => {
  it('builds prompts from the persona, places, neighbours, reflections, goals and memories', () => {
    const prompt = buildPlanPrompt(plan)
    for (const part of ['我是小霖（咖啡館店長）', '第 4 天 21:30', '明天一整天', '- library-interior：森林書屋（看書）', '- chen：阿辰', '和阿辰聊天很開心', '練習葉子拉花', '小夏點了一杯咖啡']) {
      expect(prompt).toContain(part)
    }
    expect(buildPlanPrompt({ ...plan, forToday: true })).toContain('今天接下來')
    expect(buildReflectPrompt(reflect)).toContain('今天番茄很新鮮')
  })

  it('returns a cleaned plan limited to the listed places and neighbours', async () => {
    const parse = vi.fn(async () => ({
      stop_reason: 'end_turn', usage,
      parsed_output: { thought: '「明天想早點開店，再去書屋。」', stops: [
        { place: 'cafe-interior', activity: 'working', action: '早班沖咖啡', minutes: 95.4, meet: 'none', reason: '早上客人多' },
        { place: 'library-interior', activity: 'visiting', action: '找拉花的書', minutes: 2, meet: 'chen', reason: '想學新圖案' },
      ] },
    }))
    const service = createMindService({ enabled: true, parse })
    const result = await service.plan(plan)
    expect(result).toEqual({ ok: true, value: { thought: '明天想早點開店，再去書屋。', stops: [
      { sceneId: 'cafe-interior', activity: 'working', action: '早班沖咖啡', minutes: 95, meetId: null, note: '早上客人多' },
      { sceneId: 'library-interior', activity: 'visiting', action: '找拉花的書', minutes: 15, meetId: 'chen', note: '想學新圖案' },
    ] } })
    const params = parse.mock.calls[0] as unknown as [{ model: string; output_config: { effort: string } }]
    expect(params[0].model).toBe(MIND_MODEL)
    expect(MIND_MODEL).toBe('claude-haiku-5-5')
    expect(params[0].output_config.effort).toBe('low')
  })

  it('rejects a plan that names a place that is not on the list', async () => {
    const service = createMindService({ enabled: true, parse: async () => ({
      stop_reason: 'end_turn', usage,
      parsed_output: { thought: '', stops: [{ place: 'moon', activity: 'visiting', action: '去月球', minutes: 30, meet: 'none', reason: '' }, { place: 'cafe-interior', activity: 'working', action: '煮咖啡', minutes: 30, meet: 'none', reason: '' }] },
    }) })
    expect(await service.plan(plan)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('returns reflections, goals and mood', async () => {
    const service = createMindService({ enabled: true, parse: async () => ({
      stop_reason: 'end_turn', usage,
      parsed_output: { reflections: ['和阿辰聊天讓我想做番茄料理', '今天客人很多但很充實', '多的一條', '再多一條'], goals: ['跟阿辰買番茄', '練拉花', '第三個'], mood: '滿足又有點累的感覺', share: '「週六下午咖啡館辦試喝會」' },
    }) })
    const result = await service.reflect(reflect)
    expect(result).toEqual({ ok: true, value: {
      reflections: ['和阿辰聊天讓我想做番茄料理', '今天客人很多但很充實', '多的一條'],
      goals: ['跟阿辰買番茄', '練拉花'], mood: '滿足又有點累的感覺'.slice(0, 8), share: '週六下午咖啡館辦試喝會',
    } })
  })

  it('routes status, plan and reflect requests and validates bodies', async () => {
    const service = createMindService({ enabled: true, hasCredentials: false })
    const middleware = createMindMiddleware(service)
    const call = async (method: string, url: string, body?: string) => {
      const incoming = Object.assign(new EventEmitter(), { method, url, async *[Symbol.asyncIterator]() { if (body) yield body } }) as unknown as IncomingMessage
      const output = { statusCode: 0, body: '', setHeader() {}, end(text: string) { this.body = text } }
      let passed = false
      await middleware(incoming, output as unknown as ServerResponse, () => { passed = true })
      return { statusCode: output.statusCode, passed, json: output.body ? JSON.parse(output.body) : null }
    }
    expect((await call('GET', '/api/mind/status')).json).toMatchObject({ enabled: false, model: 'claude-haiku-5-5' })
    expect((await call('POST', '/api/mind/plan', '{}')).statusCode).toBe(400)
    expect((await call('POST', '/api/mind/plan', JSON.stringify(plan))).statusCode).toBe(503)
    expect((await call('POST', '/api/mind/reflect', JSON.stringify({ ...reflect, memories: [] }))).statusCode).toBe(400)
    expect((await call('POST', '/api/mind/reflect', JSON.stringify(reflect))).statusCode).toBe(503)
    expect((await call('GET', '/api/talk')).passed).toBe(true)
  })

  it('tells the plan and the decision about the weather and incidents', () => {
    expect(buildPlanPrompt(plan)).not.toContain('天氣：')
    expect(buildPlanPrompt({ ...plan, weather: '外面下著大雨、打著雷' })).toContain('天氣：外面下著大雨、打著雷')
    expect(buildDecidePrompt({ ...decide, alert: '小葵的手作背包不見了（剛通報）' })).toContain('小鎮此刻發生的事：小葵的手作背包不見了（剛通報）')
  })

  it('decides on the spot: continue keeps the plan, change returns one checked stop', async () => {
    const prompt = buildDecidePrompt(decide)
    for (const part of ['正在做：在森林書屋閱讀', '原本接下來要：山谷雜貨鋪採買', '下午三點廣場有市集', '- lin：小霖（咖啡館店長）— 在小麥咖啡館沖泡咖啡']) expect(prompt).toContain(part)
    const change = await createMindService({ enabled: true, parse: async () => decision('change') }).decide(decide)
    expect(change).toEqual({ ok: true, value: { change: true, thought: '市集一定很熱鬧，想去逛逛！', stop: {
      sceneId: 'town-square', activity: 'visiting', action: '逛市集', minutes: 90, meetId: 'lin', note: '聽說有市集',
    } } })
    const stay = await createMindService({ enabled: true, parse: async () => decision('continue') }).decide(decide)
    expect(stay).toEqual({ ok: true, value: { change: false, thought: '市集一定很熱鬧，想去逛逛！', stop: null } })
  })

  it('puts the news being passed on into the chat prompt', () => {
    const prompt = buildTalkPrompt({
      speakers: [{ id: 'xia', name: '小夏', persona: 'a' }, { id: 'lin', name: '小霖', persona: 'b' }],
      place: '小鎮街道', time: '14:20', topic: '聊到最近的消息', friendship: { value: 40, label: '熟識' }, recent: [],
      example: ['你聽說了嗎？', '真的嗎？'], news: '下午三點廣場有市集',
    })
    expect(prompt).toContain('A 想告訴 B 一個消息：「下午三點廣場有市集」')
  })
})

