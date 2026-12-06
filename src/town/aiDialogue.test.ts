import { describe, expect, it, vi } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { AiDialogueDirector, chatKey, lineDuration, PENDING_TIMEOUT_MS } from './aiDialogue'

const project = createTownProject('ai-dialogue-test')

/** 跑到第一段聊天開始的那一刻。 */
function firstChat(): TownSimulationState {
  let state = createTownSimulation(project, { seed: 7 })
  for (let second = 0; second < 720; second += 1) {
    state = tickTownSimulation(state, project, 1)
    if (state.residents.some(({ interaction }) => interaction?.kind === 'chat')) return state
  }
  throw new Error('no chat happened')
}

function setup(reply: (body: { speakers: { id: string }[] }) => Response | Promise<Response>, enabled = true) {
  let time = 1000
  const requests: { speakers: { id: string; name: string }[]; place: string; topic: string; example: string[] }[] = []
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/talk/status') return new Response(JSON.stringify({ enabled }), { status: 200 })
    const body = JSON.parse(String(init?.body))
    requests.push(body)
    return reply(body)
  })
  const director = new AiDialogueDirector({ fetch, now: () => time, storage: null })
  return { director, fetch, requests, advance: (ms: number) => { time += ms }, at: () => time }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('AI dialogue director', () => {
  it('asks for a dialogue when a chat starts and plays it line by line in real time', async () => {
    const state = firstChat()
    const [a, b] = state.residents.filter(({ interaction }) => interaction)
    const { director, requests, advance } = setup(({ speakers }) => json({ lines: [
      { speakerId: speakers[0].id, text: '今天的風好舒服。' },
      { speakerId: speakers[1].id, text: '對呀，適合去河邊走走。' },
      { speakerId: speakers[0].id, text: '那等等一起去吧！' },
    ] }))
    await director.checkAvailability()
    expect(director.mode).toBe('on')
    director.observe(state)
    director.observe(state)
    expect(requests).toHaveLength(1)
    const [first, second] = requests[0].speakers
    expect([first.id, second.id].sort()).toEqual([a.id, b.id].sort())
    expect(requests[0].topic).toBe(a.interaction!.topic)
    expect(requests[0].example).toHaveLength(2)
    // 等待回應時，先開口的人頭上是「…」。
    expect(director.speechFor(first.id)).toBe('…')
    expect(director.speechFor(second.id)).toBeNull()
    await settle()
    const key = chatKey(a.id, b.id, a.interaction!.startedAt)
    expect(director.lineFor(key)?.text).toBe('今天的風好舒服。')
    expect(director.speechFor(first.id)).toBe('今天的風好舒服。')
    expect(director.speechFor(second.id)).toBeNull()
    advance(lineDuration('今天的風好舒服。'))
    expect(director.speechFor(second.id)).toBe('對呀，適合去河邊走走。')
    expect(director.speechFor(first.id)).toBeNull()
    advance(lineDuration('對呀，適合去河邊走走。'))
    expect(director.speechFor(first.id)).toBe('那等等一起去吧！')
    advance(lineDuration('那等等一起去吧！'))
    // 播完但模擬裡還在聊：安靜，不跳回內建台詞。
    expect(director.speechFor(first.id)).toBeNull()
    // 聊天結束後就交還給模擬。
    director.observe({ ...state, residents: state.residents.map((resident) => ({ ...resident, interaction: null })) })
    expect(director.speechFor(first.id)).toBeUndefined()
    expect(director.has(key)).toBe(false)
  })

  it('falls back to the built-in lines when the request fails or is too slow', async () => {
    const state = firstChat()
    const failing = setup(() => json({ error: 'error' }, 502))
    await failing.director.checkAvailability()
    failing.director.observe(state)
    await settle()
    const talker = state.residents.find(({ interaction }) => interaction)!
    expect(failing.director.speechFor(talker.id)).toBeUndefined()

    let resolve: (response: Response) => void = () => {}
    const slow = setup(() => new Promise<Response>((done) => { resolve = done }))
    await slow.director.checkAvailability()
    slow.director.observe(state)
    const first = slow.requests[0].speakers[0].id
    expect(slow.director.speechFor(first)).toBe('…')
    slow.advance(PENDING_TIMEOUT_MS + 1)
    expect(slow.director.speechFor(first)).toBeUndefined()
    resolve(json({ lines: [{ speakerId: first, text: '太晚了' }, { speakerId: first, text: '真的' }] }))
    await settle()
    expect(slow.director.speechFor(first)).toBeUndefined()
  })

  it('does nothing when the server has no key, or when the player turns it off', async () => {
    const state = firstChat()
    const missing = setup(() => json({}), false)
    await missing.director.checkAvailability()
    expect(missing.director.mode).toBe('unavailable')
    missing.director.observe(state)
    expect(missing.requests).toHaveLength(0)

    const off = setup(() => json({}))
    await off.director.checkAvailability()
    off.director.setEnabled(false)
    expect(off.director.mode).toBe('off')
    off.director.observe(state)
    expect(off.requests).toHaveLength(0)
  })

  it('switches itself off when the server reports the key is missing or rejected', async () => {
    const state = firstChat()
    const { director } = setup(() => json({ error: 'auth' }, 503))
    await director.checkAvailability()
    director.observe(state)
    await settle()
    expect(director.mode).toBe('unavailable')
  })

  it('treats a production build without the local server as unavailable', async () => {
    const director = new AiDialogueDirector({ fetch: async () => new Response('', { status: 404 }), storage: null })
    await director.checkAvailability()
    expect(director.mode).toBe('unavailable')
  })

  it('holds the current line while the town is paused', async () => {
    const state = firstChat()
    const { director, requests, advance } = setup(({ speakers }) => json({ lines: [
      { speakerId: speakers[0].id, text: '今天的風好舒服。' },
      { speakerId: speakers[1].id, text: '對呀，適合去河邊走走。' },
    ] }))
    await director.checkAvailability()
    director.observe(state)
    await settle()
    const [first, second] = requests[0].speakers
    expect(director.speechFor(first.id)).toBe('今天的風好舒服。')
    director.setPaused(true)
    advance(120000)
    expect(director.speechFor(first.id)).toBe('今天的風好舒服。')
    expect(director.speechFor(second.id)).toBeNull()
    director.setPaused(false)
    expect(director.speechFor(first.id)).toBe('今天的風好舒服。')
    advance(lineDuration('今天的風好舒服。'))
    expect(director.speechFor(second.id)).toBe('對呀，適合去河邊走走。')
  })
})
