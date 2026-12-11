import { afterEach, describe, expect, it, vi } from 'vitest'
import { setCast } from '../simulation/residents'
import { testPack } from '../story/testPack'
import { setStory } from './personas'
import { createTownProject } from '../domain/townProject'
import type { DecisionInput, PlanInput } from '../simulation/plans'
import { decideRequestSchema, planRequestSchema } from '../../server/townMind'
import { applyResidentDecision, applyResidentPlan, createTownSimulation, moveInResident, tellResident, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { ResidentMinds, type MindActions } from './residentMinds'

const project = createTownProject('mind-test')

function memoryStorage() {
  const data = new Map<string, string>()
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
}

type Body = { resident: { id: string }; lifeDay: number; forToday?: boolean; memories: string[] }

function setup(options: { plan?: (body: Body) => Response; reflect?: (body: Body) => Response; decide?: (body: Body) => Response; enabled?: boolean; storage?: ReturnType<typeof memoryStorage> } = {}) {
  let time = 0
  const calls: { path: string; body: Body }[] = []
  const planReply = options.plan ?? ((body: Body) => Response.json({ thought: `${body.resident.id}今天想去書屋。`, stops: [
    { sceneId: 'library-interior', activity: 'visiting', action: '找本好書', minutes: 40, meetId: null, note: '想放鬆' },
    { sceneId: 'town-square', activity: 'visiting', action: '散步', minutes: 30, meetId: 'xia', note: '' },
  ] }))
  const reflectReply = options.reflect ?? (() => Response.json({ reflections: ['今天和大家聊得很開心'], goals: ['明天去書屋'], mood: '愉快' }))
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/mind/status') return Response.json({ enabled: true })
    const body = JSON.parse(String(init?.body)) as Body
    calls.push({ path, body })
    if (path === '/api/mind/decide') return (options.decide ?? (() => Response.json({ change: false, thought: '照原本的安排就好。', stop: null })))(body)
    return path === '/api/mind/plan' ? planReply(body) : reflectReply(body)
  })
  const storage = options.storage ?? memoryStorage()
  const minds = new ResidentMinds({ fetch, now: () => time, storage, enabled: () => options.enabled ?? true })
  const applied: { id: string; input: PlanInput }[] = []
  const decided: { id: string; input: DecisionInput }[] = []
  let simulation: TownSimulationState = createTownSimulation(project, { seed: 3 })
  const apply = (id: string, input: PlanInput) => {
    const result = applyResidentPlan(simulation, project, id, input)
    if (!result.plan) return false
    simulation = result.state
    applied.push({ id, input })
    return true
  }
  const actions: MindActions = {
    applyPlan: apply,
    applyDecision: (id, input) => {
      const result = applyResidentDecision(simulation, project, id, input)
      if (!result.stop) return false
      simulation = result.state
      decided.push({ id, input })
      return true
    },
    share: (id, input) => {
      const result = tellResident(simulation, project, id, input, 'share')
      simulation = result.state
      return Boolean(result.news)
    },
  }
  return {
    minds, calls, applied, decided, storage, actions,
    get simulation() { return simulation },
    set simulation(value: TownSimulationState) { simulation = value },
    advance: (ms: number) => { time += ms },
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('resident minds', () => {
  it('plans the day for every resident on the first morning, a few at a time', async () => {
    const town = setup()
    town.minds.load('town-a')
    await town.minds.checkAvailability()
    town.minds.observe(town.simulation, project, town.actions)
    expect(town.calls).toHaveLength(3)
    expect(town.calls[0].body).toMatchObject({ lifeDay: 1, forToday: true })
    await settle()
    expect(town.applied).toHaveLength(3)
    expect(town.applied[0].input.day).toBe(0)
    town.minds.observe(town.simulation, project, town.actions)
    await settle()
    // 七個人（含鎮長），一次三位：第三輪排完最後一位。
    town.minds.observe(town.simulation, project, town.actions)
    await settle()
    expect(town.applied.map(({ id }) => id).sort()).toEqual(['an', 'chen', 'lin', 'mayor', 'mu', 'xia', 'yu'])
    const lin = town.minds.mindOf('lin')!
    expect(lin.thought).toBe('lin今天想去書屋。')
    expect(lin.plan?.stops[1]).toMatchObject({ place: '小鎮街道', action: '散步', meet: '小夏' })
    // 排好了就不再重複要。
    town.minds.observe(town.simulation, project, town.actions)
    expect(town.calls).toHaveLength(7)
  })

  it('remembers what happened, what they did and what they chatted about', () => {
    const town = setup({ enabled: false })
    town.minds.load('town-b')
    let state = createTownSimulation(project, { seed: 7 })
    for (let second = 0; second < 300; second += 1) {
      state = tickTownSimulation(state, project, 1)
      town.minds.observe(state, project, town.actions)
    }
    const lin = town.minds.mindOf('lin')!
    expect(lin.memories.some(({ kind, text }) => kind === 'action' && text.includes('小麥咖啡館'))).toBe(true)
    expect(Object.values(Object.fromEntries(['lin', 'yu', 'chen', 'an', 'mu', 'xia'].map((id) => [id, town.minds.mindOf(id)!.memories.filter(({ kind }) => kind === 'event').length]))).some((count) => count > 0)).toBe(true)
    town.minds.rememberChat([{ speakerId: 'lin', text: '今天的豆子很香。' }, { speakerId: 'chen', text: '給我來一杯！' }], { lin: '小霖', chen: '阿辰' }, 600)
    expect(town.minds.mindOf('chen')!.memories.at(-1)).toMatchObject({ kind: 'chat', clock: '10:00', text: '和小霖聊天｜小霖：今天的豆子很香。 阿辰：給我來一杯！' })
    // AI 開關關著：只記事，不送任何請求。
    expect(town.calls).toHaveLength(0)
  })

  it('reflects after 21:00, then plans tomorrow using what it learned', async () => {
    const town = setup()
    town.minds.load('town-c')
    await town.minds.checkAvailability()
    town.simulation = createTownSimulation(project, { seed: 3, startTimeMinutes: 1275 })
    for (const mind of ['lin', 'yu', 'chen', 'an', 'mu', 'xia']) {
      town.minds.rememberChat([{ speakerId: mind, text: '晚安。' }, { speakerId: mind === 'lin' ? 'chen' : 'lin', text: '晚安～' }], { lin: '小霖', chen: '阿辰', yu: '阿雨', an: '小安', mu: '小沐', xia: '小夏' }, 1200)
    }
    town.minds.observe(town.simulation, project, town.actions)
    const reflections = town.calls.filter(({ path }) => path === '/api/mind/reflect')
    expect(reflections.length).toBeGreaterThan(0)
    expect(reflections[0].body.memories.some((text) => text.includes('晚安'))).toBe(true)
    for (let round = 0; round < 8; round += 1) {
      await settle()
      town.minds.observe(town.simulation, project, town.actions)
    }
    await settle()
    const lin = town.minds.mindOf('lin')!
    expect(lin.reflections.at(-1)).toMatchObject({ day: 1, text: '今天和大家聊得很開心' })
    expect(lin.goals).toEqual(['明天去書屋'])
    expect(lin.mood).toBe('愉快')
    const plans = town.calls.filter(({ path }) => path === '/api/mind/plan')
    expect(plans.find(({ body }) => body.resident.id === 'lin')?.body).toMatchObject({ lifeDay: 2, forToday: false })
    expect(town.applied.find(({ id }) => id === 'lin')?.input.day).toBe(1)
  })

  it('keeps memories between visits and continues counting the days', async () => {
    const storage = memoryStorage()
    const first = setup({ storage })
    first.minds.load('town-d')
    await first.minds.checkAvailability()
    first.minds.observe(first.simulation, project, first.actions)
    await settle()
    first.minds.observe(createTownSimulation(project, { startTimeMinutes: 480 + 1440 * 2 }), project, first.actions)
    first.minds.save(true)
    const second = setup({ storage, enabled: false })
    second.minds.load('town-d')
    expect(second.minds.mindOf('lin')!.thought).toBe('lin今天想去書屋。')
    // 上次活到第 3 天，這次打開是第 4 天。
    expect(second.minds.lifeDayAt(480)).toBe(4)
    second.minds.forget()
    expect(second.minds.mindOf('lin')!.thought).toBe('')
    expect(storage.data.has('town-minds:v1:town-d')).toBe(false)
  })

  it('falls back to the usual routine after a few failed attempts', async () => {
    const town = setup({ plan: () => Response.json({ error: 'error' }, { status: 502 }) })
    town.minds.load('town-e')
    await town.minds.checkAvailability()
    town.minds.observe(town.simulation, project, town.actions)
    await settle()
    const linCalls = () => town.calls.filter(({ body }) => body.resident.id === 'lin').length
    expect(linCalls()).toBe(1)
    town.minds.observe(town.simulation, project, town.actions)
    expect(linCalls()).toBe(1) // 等一下再試
    for (let attempt = 0; attempt < 4; attempt += 1) {
      town.advance(20_000)
      for (let round = 0; round < 3; round += 1) { town.minds.observe(town.simulation, project, town.actions); await settle() }
    }
    expect(linCalls()).toBe(3)
    expect(town.minds.mindOf('lin')!.planDay).toBe(1)
    expect(town.applied).toHaveLength(0)
  })

  it('switches itself off when the server reports no key', async () => {
    const town = setup({ plan: () => Response.json({ error: 'auth' }, { status: 503 }) })
    town.minds.load('town-f')
    await town.minds.checkAvailability()
    town.minds.observe(town.simulation, project, town.actions)
    await settle()
    expect(town.minds.isAvailable).toBe(false)
  })

  it('decides on the spot when an activity is almost done, and acts on a change of mind', async () => {
    const town = setup({ decide: (body) => Response.json(body.resident.id === 'mu'
      ? { change: true, thought: '想去書屋找小安聊聊。', stop: { sceneId: 'library-interior', activity: 'visiting', action: '找小安聊書', minutes: 30, meetId: 'an', note: '' } }
      : { change: false, thought: '照原本的安排就好。', stop: null }) })
    // 問的是在家畫畫的小沐；店員上班時間不會臨時改去別的地方，也就不問。
    town.minds.load('town-g')
    town.minds.setEnabledSource(() => false)
    let state = createTownSimulation(project, { interactions: false })
    while (!(state.residents[4].activity === 'working' && state.residents[4].activityUntil - state.timeMinutes <= 15)) state = tickTownSimulation(state, project, 1)
    town.simulation = state
    await town.minds.checkAvailability()
    town.minds.setEnabledSource(() => true)
    // 已經排過今天的計畫，只看當下的決定。
    for (const id of ['lin', 'yu', 'chen', 'an', 'mu', 'xia']) town.minds.mindOf(id)!.planDay = 1
    town.minds.observe(town.simulation, project, town.actions)
    const decide = town.calls.filter(({ path }) => path === '/api/mind/decide')
    expect(decide.map(({ body }) => body.resident.id)).toContain('mu')
    await settle()
    expect(town.decided).toEqual([{ id: 'mu', input: { thought: '想去書屋找小安聊聊。', stop: expect.objectContaining({ sceneId: 'library-interior', meetId: 'an' }) } }])
    expect(town.simulation.residents[4].nextUp).toMatchObject({ action: '找小安聊書' })
    expect(town.minds.mindOf('mu')!.lastDecision).toMatchObject({ changed: true, text: '想去書屋找小安聊聊。' })
    // 剛想過，兩小時內不會再為同一件事想一次。
    town.minds.observe(town.simulation, project, town.actions)
    expect(town.calls.filter(({ path, body }) => path === '/api/mind/decide' && body.resident.id === 'mu')).toHaveLength(1)
  })

  it('店員上班時間不問要不要臨時改去別的地方（聽到消息也一樣），下班後才問', async () => {
    const town = setup({ decide: () => Response.json({ change: false, thought: '照原本的安排就好。', stop: null }) })
    town.minds.load('town-shift')
    town.minds.setEnabledSource(() => false)
    const asked = async (startTimeMinutes: number) => {
      let state = createTownSimulation(project, { interactions: false, startTimeMinutes })
      while (state.residents[0].activity !== 'working') state = tickTownSimulation(state, project, 1)
      town.simulation = state
      await town.minds.checkAvailability()
      town.minds.setEnabledSource(() => true)
      for (const id of ['lin', 'yu', 'chen', 'an', 'mu', 'xia']) town.minds.mindOf(id)!.planDay = 1
      const before = town.calls.length
      town.minds.decideNow('lin', '聽說廣場有市集')
      town.minds.observe(town.simulation, project, town.actions)
      await settle()
      return town.calls.slice(before).filter(({ path, body }) => path === '/api/mind/decide' && body.resident.id === 'lin').length
    }
    expect(await asked(10 * 60)).toBe(0)
    expect(await asked(17 * 60 + 5)).toBe(1)
  })

  it('keeps plan and decide requests within the server limits when the town is full', async () => {
    const town = setup()
    town.minds.load('town-full')
    // 開局有警消修車，再搬來一位新居民：鎮上 11 人，每個人身邊都超過 8 位鄰居。
    let state = createTownSimulation(project, { seed: 3, incidents: true, newcomers: true })
    state = moveInResident(state, project, 'bo').state
    expect(state.residents.length).toBeGreaterThan(9)
    town.simulation = state
    await town.minds.checkAvailability()
    town.minds.observe(town.simulation, project, town.actions)
    const plans = town.calls.filter(({ path }) => path === '/api/mind/plan')
    expect(plans.length).toBeGreaterThan(0)
    for (const { body } of plans) expect(planRequestSchema.safeParse(body).success).toBe(true)
    await settle()
    for (const resident of town.simulation.residents) town.minds.mindOf(resident.id)!.planDay = 1
    town.minds.decideNow('xia', '剛剛聽說廣場有市集')
    town.minds.observe(town.simulation, project, town.actions)
    const decide = town.calls.find(({ path, body }) => path === '/api/mind/decide' && body.resident.id === 'xia')!
    expect(decideRequestSchema.safeParse(decide.body).success).toBe(true)
  })

  describe('novel theater', () => {
    afterEach(() => { setStory(undefined); setCast(undefined) })
    type StoryBody = Body & { resident: { id: string; persona: string }; goals: string[]; theme?: string; style?: string; places: { id: string; name: string; use: string }[]; others: { id: string }[] }

    it('plays the book character: persona, script goal, chapter premise, place names and who is on stage', async () => {
      const town = setup()
      town.minds.load('town-story-a')
      town.simulation = createTownSimulation(project, { seed: 3, story: testPack() })
      setStory(town.simulation.story!.pack)
      await town.minds.checkAvailability()
      town.minds.observe(town.simulation, project, town.actions)
      const yu = town.calls.find(({ path, body }) => path === '/api/mind/plan' && body.resident.id === 'yu')!.body as StoryBody
      expect(yu.resident).toMatchObject({ name: '潘乙', persona: '膽小的占卜社員' })
      expect(yu.goals[0]).toBe('陪梁甲一起去')
      expect(yu.theme).toBe('書院地下傳出怪聲。')
      expect(yu.style).toBe('奇幻懸疑的校園故事')
      expect(yu.places).toContainEqual({ id: 'library-interior', name: '藏書閣', use: '查古書的地方' })
      // 這一章有戲的梁甲（an）排在鄰居清單最前面。
      expect(yu.others[0].id).toBe('an')
      const lin = town.calls.find(({ path, body }) => path === '/api/mind/plan' && body.resident.id === 'lin')!.body as StoryBody
      expect(lin.goals).toEqual([])
    })

    it('plans tomorrow with tomorrow\'s chapter and keeps the script goal out of the reflected goals', async () => {
      const town = setup({ reflect: () => Response.json({ reflections: ['今天跟著梁甲跑了一整天'], goals: ['陪梁甲一起去', '明天去書屋'], mood: '緊張' }) })
      town.minds.load('town-story-b')
      town.simulation = createTownSimulation(project, { seed: 3, story: testPack(), startTimeMinutes: 1275 })
      setStory(town.simulation.story!.pack)
      await town.minds.checkAvailability()
      // 每人聊兩次：今天至少要有兩件事才會睡前回想。
      for (const [index, id] of ['lin', 'yu', 'chen', 'an', 'mu', 'xia', 'mei', 'yu', 'mei'].entries()) {
        town.minds.rememberChat([{ speakerId: id, text: `晚安${index}。` }, { speakerId: id === 'lin' ? 'chen' : 'lin', text: '晚安～' }], { lin: '小霖', chen: '阿辰', yu: '潘乙', an: '梁甲', mu: '小沐', xia: '小夏', mei: '黃丙' }, 1200)
      }
      town.minds.observe(town.simulation, project, town.actions)
      for (let round = 0; round < 8; round += 1) {
        await settle()
        town.minds.observe(town.simulation, project, town.actions)
      }
      await settle()
      // 一次只問幾個人，全部問完後再看潘乙（yu）的回想請求。
      const reflect = town.calls.find(({ path, body }) => path === '/api/mind/reflect' && body.resident.id === 'yu')!.body as StoryBody
      expect(reflect.goals[0]).toBe('陪梁甲一起去')
      expect(reflect.style).toBe('奇幻懸疑的校園故事')
      expect(town.minds.mindOf('yu')!.goals).toEqual(['明天去書屋'])
      const plans = town.calls.filter(({ path }) => path === '/api/mind/plan').map(({ body }) => body as StoryBody)
      const yu = plans.find(({ resident }) => resident.id === 'yu')!
      expect(yu).toMatchObject({ lifeDay: 2, forToday: false, theme: '藏書閣裡藏著線索。' })
      // 第 2 章沒有給潘乙劇本目標，只剩她自己的。
      expect(yu.goals).toEqual(['明天去書屋'])
      expect(plans.find(({ resident }) => resident.id === 'mei')?.goals[0]).toBe('盯住可疑的人')
    })
  })

  it('thinks right away after hearing a whisper, and passes known news to the AI', async () => {
    const town = setup()
    town.minds.load('town-h')
    await town.minds.checkAvailability()
    for (const id of ['lin', 'yu', 'chen', 'an', 'mu', 'xia']) town.minds.mindOf(id)!.planDay = 1
    town.simulation = tellResident(town.simulation, project, 'xia', { text: '下午三點廣場有市集', sceneId: 'town-square', at: 900 }).state
    town.minds.decideNow('xia', '剛剛有人悄悄告訴我：「下午三點廣場有市集」')
    town.minds.observe(town.simulation, project, town.actions)
    const call = town.calls.find(({ path, body }) => path === '/api/mind/decide' && body.resident.id === 'xia')!
    expect(call.body).toMatchObject({ trigger: '剛剛有人悄悄告訴我：「下午三點廣場有市集」' })
    expect((call.body as unknown as { news: string[] }).news[0]).toBe('下午三點廣場有市集（地點：小鎮街道；時間：第1天 15:00；有人悄悄告訴我）')
    await settle()
    expect(town.minds.mindOf('xia')!.lastDecision).toMatchObject({ changed: false, text: '照原本的安排就好。' })
  })

  it('shares something with the town after reflecting, if the resident wants to', async () => {
    const town = setup({ reflect: (body) => Response.json({ reflections: ['想讓更多人喝到好咖啡'], goals: [], mood: '期待', share: body.resident.id === 'lin' ? '週六下午咖啡館辦試喝會' : '' }) })
    town.minds.load('town-i')
    await town.minds.checkAvailability()
    town.simulation = createTownSimulation(project, { seed: 3, startTimeMinutes: 1275 })
    // 回想需要當天至少兩件事。
    town.minds.rememberChat([{ speakerId: 'lin', text: '今天好多客人。' }, { speakerId: 'chen', text: '辛苦了！' }], { lin: '小霖', chen: '阿辰' }, 1200)
    town.minds.rememberChat([{ speakerId: 'lin', text: '想辦個試喝會。' }, { speakerId: 'chen', text: '好主意！' }], { lin: '小霖', chen: '阿辰' }, 1210)
    town.minds.observe(town.simulation, project, town.actions)
    await settle()
    expect(town.simulation.news).toEqual([expect.objectContaining({ text: '週六下午咖啡館辦試喝會', origin: 'lin' })])
    expect(town.simulation.journal[0].text).toBe('小霖想讓大家知道：「週六下午咖啡館辦試喝會」')
  })
})


describe('resuming a saved town', () => {
  it('keeps counting the same days and does not remember saved events twice', () => {
    const storage = memoryStorage()
    let simulation: TownSimulationState = createTownSimulation(project, { seed: 3 })
    const actions: MindActions = { applyPlan: () => false, applyDecision: () => false, share: () => false }
    const first = new ResidentMinds({ fetch: vi.fn(async () => Response.json({ enabled: false })), now: () => 0, storage, enabled: () => false })
    first.load('resume-test')
    // 過到第 2 天下午。
    for (let step = 0; step < 900; step += 1) { simulation = tickTownSimulation(simulation, project, 1); first.observe(simulation, project, actions) }
    expect(first.lifeDayAt(simulation.timeMinutes)).toBe(2)
    const remembered = first.mindOf('lin')!.memories.length
    first.save(true)

    const second = new ResidentMinds({ fetch: vi.fn(async () => Response.json({ enabled: false })), now: () => 0, storage, enabled: () => false })
    second.load('resume-test', simulation)
    second.observe(simulation, project, actions)
    expect(second.lifeDayAt(simulation.timeMinutes)).toBe(2)
    expect(second.mindOf('lin')!.memories.length).toBe(remembered)
  })
})
