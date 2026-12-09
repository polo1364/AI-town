import { describe, expect, it } from 'vitest'
import { createTownProject, TOWN_GATE_SPAWN } from '../domain/townProject'
import { friendshipOf, startInteractions } from './interactions'
import { createNews, newsKnownBy } from './news'
import { newcomerDefinitions, residentDefinitions } from './residents'

/** 小鎮一開始住的人（原本六位加上鎮長）。 */
const FOUNDERS = residentDefinitions.length
import { createTownSimulation, moveInResident, tickTownSimulation, waitingNewcomers, type TownSimulationState } from './townSimulation'

const project = createTownProject('newcomer-test')
const gate = project.scenes[0].spawnPoints.find(({ id }) => id === TOWN_GATE_SPAWN)!.position
const find = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)!

function tickUntil(state: TownSimulationState, done: (state: TownSimulationState) => boolean, limit = 1500) {
  for (let second = 0; second < limit && !done(state); second += 1) state = tickTownSimulation(state, project, 1)
  return state
}

describe('residents moving in from elsewhere', () => {
  it('nobody moves in unless the town opens its doors to newcomers', () => {
    const state = tickUntil(createTownSimulation(project, { seed: 3 }), (current) => current.timeMinutes >= 720, 200)
    expect(state.residents).toHaveLength(FOUNDERS)
  })

  it('the first newcomer arrives at 10:00 through the town gate, and the news starts to spread', () => {
    let state = createTownSimulation(project, { seed: 3, newcomers: true })
    state = tickUntil(state, (current) => current.timeMinutes >= 598, 200)
    expect(state.residents).toHaveLength(FOUNDERS)
    state = tickTownSimulation(state, project, 1)
    expect(state.residents).toHaveLength(FOUNDERS + 1)
    const newcomer = state.residents[FOUNDERS]
    const definition = newcomerDefinitions.find(({ id }) => id === newcomer.id)!
    expect(newcomer).toMatchObject({ sceneId: 'town-square', homeSceneId: definition.homeSceneId, arrivedAt: 600 })
    expect(Math.abs(newcomer.position.x - gate.x) + Math.abs(newcomer.position.y - gate.y)).toBeLessThanOrEqual(2)
    expect(state.journal.some(({ text }) => text === `${newcomer.name}從${definition.origin}搬來了，住進${project.scenes.find(({ id }) => id === definition.homeSceneId)!.name}`)).toBe(true)
    // 誰都還不認識；看到他搬來的鄰居知道這件事。
    for (const other of state.residents.slice(0, FOUNDERS)) expect(friendshipOf(state, newcomer.id, other.id)).toBe(0)
    const news = state.news.find(({ aboutId }) => aboutId === newcomer.id)!
    expect(Object.keys(news.heard)).toHaveLength(2)
    // 一天只看一次：同一天不會再有人搬來。
    state = tickUntil(state, (current) => current.timeMinutes >= 1000, 400)
    expect(state.residents).toHaveLength(FOUNDERS + 1)
  })

  it('a newcomer takes the elevator straight to their floor, opens their own door, then follows their routine', () => {
    let state = createTownSimulation(project, { seed: 4, interactions: false, startTimeMinutes: 620 })
    const moved = moveInResident(state, project, 'le')
    expect(moved.resident).toMatchObject({ id: 'le', currentAction: '剛從南方的海島搬來' })
    expect(state.residents).toHaveLength(FOUNDERS) // 不改動傳入的狀態
    state = moved.state
    const visited: string[] = []
    const actions = new Set<string>()
    let waitedFrom = -1
    let rodeAt = -1
    state = tickUntil(state, (current) => {
      const le = find(current, 'le')
      if (visited.at(-1) !== le.sceneId) visited.push(le.sceneId)
      actions.add(le.currentAction)
      if (le.currentAction === '等電梯' && waitedFrom < 0) waitedFrom = current.timeMinutes
      if (le.sceneId === 'apartment-5f' && rodeAt < 0) rodeAt = current.timeMinutes
      return le.currentAction === '搬進新家、整理行李'
    })
    expect(find(state, 'le')).toMatchObject({ sceneId: 'apartment-5f-a', activity: 'resting' })
    // 一樓直達五樓，不經過其他樓層；搭電梯要先等一下。
    expect(visited).toEqual(['town-square', 'apartment-lobby', 'apartment-5f', 'apartment-5f-a'])
    expect(actions.has('等電梯')).toBe(true)
    const left = find(state, 'le').leftElevatorAt!
    expect(left).toBeGreaterThan(waitedFrom)
    expect(left).toBeLessThanOrEqual(rodeAt)
    expect(left - waitedFrom).toBeGreaterThanOrEqual(1.5)
    state = tickUntil(state, (current) => find(current, 'le').currentAction === '在噴泉旁彈吉他')
    expect(find(state, 'le')).toMatchObject({ sceneId: 'town-square', activity: 'working' })
  })

  it('stops when every home is full, and never moves the same person in twice', () => {
    let state = createTownSimulation(project, { startTimeMinutes: 620 })
    for (const { id } of newcomerDefinitions) state = moveInResident(state, project, id).state
    expect(state.residents).toHaveLength(FOUNDERS + newcomerDefinitions.length)
    expect(waitingNewcomers(state, project)).toEqual([])
    expect(moveInResident(state, project, 'bo').resident).toBeNull()
    expect(moveInResident(state, project, 'nobody').resident).toBeNull()
    // 房子不存在的小鎮（例如舊的專案）就不會有人搬進那裡。
    const oldTown = { ...project, scenes: project.scenes.filter(({ id }) => !id.startsWith('apartment-')) }
    // 現在每個人都有自己的家：沒有大樓時，只剩住松林小屋的阿柏搬得進來。
    expect(waitingNewcomers(createTownSimulation(oldTown), oldTown).map(({ id }) => id).sort()).toEqual(['bo'])
  })

  it('neighbours hear about the newcomer, go to say hello, and introduce themselves', () => {
    let state = createTownSimulation(project, { seed: 11, newcomers: true })
    const texts = new Set<string>()
    // 地圖往南延伸後，阿海會走到比較遠的鏡湖釣魚，多看一段時間。
    // 消息過一陣子會過期，所以記下最多有幾個人同時知道。
    let heard = 0
    for (let second = 0; second < 1500; second += 1) {
      state = tickTownSimulation(state, project, 1)
      for (const { text } of state.journal) texts.add(text)
      const arrived = state.residents[FOUNDERS]
      if (arrived && second % 30 === 0) heard = Math.max(heard, state.residents.filter(({ id }) => newsKnownBy(state, id, state.timeMinutes).some(({ aboutId }) => aboutId === arrived.id)).length)
    }
    const newcomer = state.residents[FOUNDERS]
    expect(newcomer).toBeDefined()
    expect(heard).toBeGreaterThanOrEqual(3)
    expect([...texts].some((text) => text.includes('第一次見面，互相自我介紹'))).toBe(true)
    expect(state.residents.slice(0, FOUNDERS).some(({ id }) => friendshipOf(state, id, newcomer.id) >= 3)).toBe(true)

  }, 30000)

  it('a first meeting is also a chance to pass on news', () => {
    const state = moveInResident(createTownSimulation(project, { seed: 5, newcomers: true }), project, 'bo').state
    createNews(state, { text: '週六河邊有煙火', origin: 'lin', tellIds: ['lin'] })
    const lin = find(state, 'lin')
    const bo = find(state, 'bo')
    for (const [resident, x] of [[lin, 40], [bo, 42]] as const) {
      Object.assign(resident, { sceneId: 'town-square', position: { x, y: 40 }, activity: 'visiting', interaction: null, socialCooldownUntil: 0, path: [] })
    }
    lin.seekingId = 'bo'
    for (let attempt = 0; attempt < 200 && !bo.interaction; attempt += 1) startInteractions(state, [lin, bo], state.timeMinutes, 'town-square')
    expect(bo.interaction?.topic).toBe('第一次見面，互相自我介紹')
    expect(newsKnownBy(state, 'bo', state.timeMinutes).some(({ text }) => text.includes('煙火'))).toBe(true)
    expect(lin.speech?.text).toContain('週六河邊有煙火')
  })

  it('the same seed brings the same newcomers on the same days', () => {
    const run = () => {
      let state = createTownSimulation(project, { seed: 21, newcomers: true })
      for (let second = 0; second < 2200; second += 4) state = tickTownSimulation(state, project, 4)
      return state
    }
    const first = run()
    expect(first.residents.length).toBeGreaterThanOrEqual(8)
    expect(run()).toEqual(first)
  // 模擬整整六天、跑兩次，比一般測試久。
  }, 20_000)
})
