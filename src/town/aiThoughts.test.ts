import { describe, expect, it, vi } from 'vitest'
import { buildThinkPrompt, thinkRequestSchema, type ThinkRequest } from '../../server/townMind.ts'
import { buildTalkPrompt, type TalkRequest } from '../../server/townTalk.ts'
import { createTownProject } from '../domain/townProject'
import { applyResidentThought, createTownSimulation, setAiThoughts, THOUGHT_WAIT_MINUTES, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { ResidentMinds, type MindActions } from './residentMinds'

const project = createTownProject('ai-thought-test')
const personalities = { lin: 'sunny', yu: 'shy', an: 'gossip', chen: 'hothead', xia: 'gentle', mu: 'lazy' }
const fresh = () => setAiThoughts(createTownSimulation(project, { seed: 7, minutesPerSecond: 1, personalities }), true)
const thoughtsIn = (state: TownSimulationState) => state.journal.filter(({ kind }) => kind === 'thought')
const pendingOf = (state: TownSimulationState) => state.residents.find(({ pendingThought }) => pendingThought)

/** 跑到有人心裡冒出念頭為止。 */
function untilPending(state: TownSimulationState) {
  for (let minute = 0; minute < 600 && !pendingOf(state); minute += 1) state = tickTownSimulation(state, project, 1)
  if (!pendingOf(state)) throw new Error('no thought came up')
  return state
}

describe('內心話交給 AI 寫（模擬端）', () => {
  it('開著時先把念頭留著等 AI，不直接寫進日誌', () => {
    const state = untilPending(fresh())
    const resident = pendingOf(state)!
    expect(thoughtsIn(state)).toHaveLength(0)
    expect(resident.pendingThought!.text.length).toBeGreaterThan(0)
  })

  it('AI 寫好就用 AI 的；沒寫好就用規則寫的那句', () => {
    const state = untilPending(fresh())
    const resident = pendingOf(state)!
    const written = applyResidentThought(state, resident.id, '小琳剛才「那句話」\n是不是在暗示我什麼？')
    expect(written.thought).toBe('小琳剛才 那句話 是不是在暗示我什麼？')
    expect(thoughtsIn(written.state)[0].text).toBe(`${resident.name}心想：「小琳剛才 那句話 是不是在暗示我什麼？」`)
    expect(written.state.residents.find(({ id }) => id === resident.id)!.pendingThought).toBeUndefined()
    const fallback = applyResidentThought(state, resident.id, null)
    expect(fallback.thought).toBe(resident.pendingThought!.text)
    // 沒有醞釀中的念頭時什麼都不做。
    expect(applyResidentThought(written.state, resident.id, '再想一次').thought).toBeNull()
  })

  it('AI 一直沒回來，過一陣子就用規則寫的那句', () => {
    let state = untilPending(fresh())
    const resident = pendingOf(state)!
    const text = resident.pendingThought!.text
    for (let minute = 0; minute <= THOUGHT_WAIT_MINUTES + 2; minute += 1) state = tickTownSimulation(state, project, 1)
    expect(thoughtsIn(state).some((entry) => entry.text === `${resident.name}心想：「${text}」`)).toBe(true)
  })

  it('關掉以後，等著的念頭馬上照規則寫出來', () => {
    let state = untilPending(fresh())
    const resident = pendingOf(state)!
    state = tickTownSimulation(setAiThoughts(state, false), project, 1)
    expect(thoughtsIn(state).some(({ residentIds }) => residentIds[0] === resident.id)).toBe(true)
  })
})

function setup(think: (body: ThinkRequest) => Response) {
  const calls: ThinkRequest[] = []
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/mind/status') return Response.json({ enabled: true })
    if (path !== '/api/mind/think') return new Response('{}', { status: 500 })
    const body = JSON.parse(String(init?.body)) as ThinkRequest
    calls.push(body)
    return think(body)
  })
  const minds = new ResidentMinds({ fetch, now: () => 0, storage: null })
  let simulation = createTownSimulation(project, { seed: 7, minutesPerSecond: 1, personalities })
  const actions: MindActions = {
    applyPlan: () => false, applyDecision: () => false, share: () => false,
    applyThought: (id, text) => {
      const result = applyResidentThought(simulation, id, text)
      simulation = result.state
      return Boolean(result.thought)
    },
    setAiThoughts: (on) => { simulation = setAiThoughts(simulation, on) },
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  /** 小鎮往前走，每分鐘讓居民的腦看一次，直到 AI 被問到念頭並且寫回來。 */
  async function run() {
    minds.load('thought-town')
    await minds.checkAvailability()
    for (let minute = 0; minute < 600 && !thoughtsIn(simulation).length; minute += 1) {
      simulation = tickTownSimulation(simulation, project, 1)
      minds.observe(simulation, project, actions)
      await settle()
    }
  }
  return { minds, calls, run, get simulation() { return simulation } }
}

describe('內心話交給 AI 寫（居民的腦）', () => {
  it('有 AI 時告訴模擬把念頭留給 AI，並把剛發生的事、最近想過的話一起送去', async () => {
    const town = setup((body) => Response.json({ thought: `${body.resident.name}在想阿辰剛才說的話。`, aboutId: 'chen', say: '你上次說的事我想過了' }))
    await town.run()
    expect(town.simulation.aiThoughts).toBe(true)
    expect(town.calls.length).toBeGreaterThan(0)
    const request = town.calls[0]
    expect(thinkRequestSchema.safeParse(request).success).toBe(true)
    const thought = thoughtsIn(town.simulation)[0]
    expect(thought.text).toBe(`${request.resident.name}心想：「${request.resident.name}在想阿辰剛才說的話。」`)
    const mind = town.minds.mindOf(request.resident.id)!
    expect(mind.musing).toMatchObject({ aboutId: 'chen', say: '你上次說的事我想過了' })
    // 見到正在想的那個人，想說的話會帶進聊天；見到別人只帶念頭本身。
    const now = town.simulation.timeMinutes
    expect(town.minds.musingFor(request.resident.id, 'chen', '阿辰', now)).toContain('想對阿辰說：你上次說的事我想過了')
    expect(town.minds.musingFor(request.resident.id, 'xia', '小夏', now)).not.toContain('想對')
    // 隔天念頭就淡了。
    expect(town.minds.musingFor(request.resident.id, 'chen', '阿辰', now + 1440)).toBe('')
  })

  it('AI 失敗時用規則寫的那句，念頭不會消失', async () => {
    const town = setup(() => new Response('{}', { status: 502 }))
    await town.run()
    expect(town.calls.length).toBeGreaterThan(0)
    const thought = thoughtsIn(town.simulation)[0]
    expect(thought.text).toMatch(/心想：「.+」$/)
    expect(town.minds.mindOf(town.calls[0].resident.id)!.musing ?? null).toBeNull()
  })
})

describe('給 AI 的提示', () => {
  const request: ThinkRequest = {
    resident: { id: 'lin', name: '小琳', persona: '咖啡館店長' },
    others: [{ id: 'chen', name: '阿辰', persona: '雜貨鋪老闆', now: '在山谷雜貨鋪整理貨架' }],
    lifeDay: 3, time: '14:20', doing: '在小麥咖啡館沖泡咖啡', next: '森林書屋找本好書',
    triggers: ['剛剛和阿辰聊今天進的貨，阿辰說：今天的番茄特別新鮮'], nearby: ['小夏'],
    recentThoughts: ['今天也要讓大家笑一個。'], mood: '愉快',
    news: [], goals: ['練習葉子拉花'], reflections: [], memories: ['第3天 14:10 和阿辰聊天｜阿辰：今天的番茄特別新鮮 小琳：那我晚點去買'],
  }

  it('念頭的提示裡有剛發生的事、身邊的人、對方說過的話和最近想過的', () => {
    const prompt = buildThinkPrompt(request)
    expect(prompt).toContain('剛剛和阿辰聊今天進的貨，阿辰說：今天的番茄特別新鮮')
    expect(prompt).toContain('就在身邊的人：小夏')
    expect(prompt).toContain('阿辰：今天的番茄特別新鮮 小琳：那我晚點去買')
    expect(prompt).toContain('最近想過的（不要重複）：\n- 今天也要讓大家笑一個。')
    expect(prompt).toContain('心情愉快')
  })

  it('聊天的提示會帶上兩個人各自心裡想的事', () => {
    const talk: TalkRequest = {
      speakers: [{ id: 'lin', name: '小琳', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
      place: '小麥咖啡館', time: '15:00', topic: '閒聊', friendship: { value: 52, label: '熟識' }, recent: [], example: ['你好呀。', '你好！'],
    }
    expect(buildTalkPrompt(talk)).not.toContain('心裡想的')
    const prompt = buildTalkPrompt({ ...talk, minds: ['阿辰說的番茄，晚點真想去買。（想對阿辰說：番茄還有嗎）', ''] })
    expect(prompt).toContain('A 此刻心裡想的：阿辰說的番茄，晚點真想去買。（想對阿辰說：番茄還有嗎）')
    expect(prompt).not.toContain('B 此刻心裡想的')
  })
})
