import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { createNews, isFresh, NEWS_LIFETIME, newsKnownBy, shareNews, type NewsState } from './news'
import { applyResidentDecision, applyResidentPlan, createTownSimulation, tellResident, tickTownSimulation, type TownSimulationState } from './townSimulation'

const project = createTownProject('news-test')
const find = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)!

function tickUntil(state: TownSimulationState, done: (state: TownSimulationState) => boolean, limit = 900) {
  for (let second = 0; second < limit && !done(state); second += 1) state = tickTownSimulation(state, project, 1)
  return state
}

describe('news spreading through the town', () => {
  it('passes the newest unknown news from teller to listener, once', () => {
    const state: NewsState = { timeMinutes: 600, news: [], newsSeq: 0 }
    createNews(state, { text: '舊消息', origin: 'player', tellIds: ['lin'] })
    createNews(state, { text: '「新消息」\n很重要', origin: 'player', tellIds: ['lin'] })
    expect(state.news[1].text).toBe('新消息 很重要')
    expect(shareNews(state, 'lin', 'chen')?.text).toBe('新消息 很重要')
    expect(shareNews(state, 'lin', 'chen')?.text).toBe('舊消息')
    expect(shareNews(state, 'lin', 'chen')).toBeNull()
    expect(newsKnownBy(state, 'chen', 600).map(({ text }) => text)).toEqual(['新消息 很重要', '舊消息'])
    expect(state.news[1].heard.chen).toEqual({ from: 'lin', at: 600 })
    expect(isFresh(state.news[0], 600 + NEWS_LIFETIME)).toBe(false)
    expect(isFresh({ ...state.news[0], at: 700 }, 830)).toBe(false)
  })

  it('keeps secrets: the one who knows never passes them on in a chat', () => {
    const state: NewsState = { timeMinutes: 600, news: [], newsSeq: 0 }
    createNews(state, { text: '地下室有暗門', origin: 'story', tellIds: ['lin'], secret: true })
    createNews(state, { text: '廣場有市集', origin: 'player', tellIds: ['lin'] })
    expect(newsKnownBy(state, 'lin', 600).map(({ text }) => text)).toEqual(['廣場有市集', '地下室有暗門'])
    expect(shareNews(state, 'lin', 'chen')?.text).toBe('廣場有市集')
    expect(shareNews(state, 'lin', 'chen')).toBeNull()
    expect(newsKnownBy(state, 'chen', 600).map(({ text }) => text)).toEqual(['廣場有市集'])
  })

  it('a whisper to one resident spreads to others through their chats', () => {
    // 傳不傳得開看誰剛好遇到誰；店員上班時間都待在店裡以後，種子 1 小夏剛好只遇到一個人，換一個一般的種子。
    let state = createTownSimulation(project, { seed: 5 })
    const told = tellResident(state, project, 'xia', { text: '下午三點廣場有市集', sceneId: 'town-square', at: 900 })
    expect(told.news).toMatchObject({ text: '下午三點廣場有市集', sceneId: 'town-square', at: 900, origin: 'player' })
    state = told.state
    expect(state.journal[0].text).toBe('你悄悄告訴小夏：「下午三點廣場有市集」')
    expect(state.decisionLog.at(-1)).toMatchObject({ kind: 'whisper', residentId: 'xia' })
    const texts = new Set<string>()
    for (let second = 0; second < 600; second += 1) {
      state = tickTownSimulation(state, project, 1)
      for (const { text } of state.journal) texts.add(text)
    }
    const item = state.news[0]
    expect(Object.keys(item.heard).length).toBeGreaterThanOrEqual(3)
    expect([...texts].some((text) => /告訴.+：「下午三點廣場有市集」/.test(text))).toBe(true)
    // 每個人都記得是從誰那裡聽來的。
    for (const [id, { from }] of Object.entries(item.heard)) {
      if (id !== 'xia') expect(item.heard[from]).toBeDefined()
    }
  })

  it('rejects empty whispers and unknown places', () => {
    const state = createTownSimulation(project)
    expect(tellResident(state, project, 'xia', { text: '   ' }).news).toBeNull()
    expect(tellResident(state, project, 'xia', { text: '有市集', sceneId: 'moon' }).news?.sceneId).toBeNull()
    expect(tellResident(state, project, 'nobody', { text: '有市集' }).news).toBeNull()
  })
})

describe('in-the-moment decisions', () => {
  const library = { thought: '突然想去書屋找小安', stop: { sceneId: 'library-interior', activity: 'visiting' as const, action: '找小安聊書', minutes: 30, meetId: 'an' } }

  it('a busy resident finishes first, does the new thing, then returns to the plan', () => {
    // 小沐在家畫畫，沒有店要顧，想到就可以出門（店員上班時間不行，見下一個測試）。
    let state = applyResidentPlan(createTownSimulation(project, { interactions: false }), project, 'mu', { day: 0, thought: '', stops: [
      { sceneId: 'home-hill', activity: 'working', action: '作畫', minutes: 40 },
      { sceneId: 'market-interior', activity: 'visiting', action: '買牛奶', minutes: 20 },
    ] }).state
    state = tickUntil(state, (current) => find(current, 'mu').activity === 'working')
    const decided = applyResidentDecision(state, project, 'mu', library)
    expect(decided.stop).toMatchObject({ sceneId: 'library-interior', friendId: 'an' })
    state = decided.state
    expect(state.journal[0].text).toBe('小沐改變主意，想找小安聊書：突然想去書屋找小安')
    expect(find(state, 'mu')).toMatchObject({ activity: 'working', nextUp: { action: '找小安聊書' } })
    state = tickUntil(state, (current) => find(current, 'mu').currentAction === '找小安聊書')
    expect(find(state, 'mu')).toMatchObject({ sceneId: 'library-interior', nextUp: null, seekingId: 'an' })
    state = tickUntil(state, (current) => find(current, 'mu').currentAction === '買牛奶')
    expect(find(state, 'mu').sceneId).toBe('market-interior')
  })

  it('店員上班時間不會臨時想到就離開店裡；鎮長親自請託的才去', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 10 * 60 })
    state = tickUntil(state, (current) => find(current, 'lin').activity === 'working')
    expect(applyResidentDecision(state, project, 'lin', library).stop).toBeNull()
    // 換到店裡另一件工作可以。
    expect(applyResidentDecision(state, project, 'lin', { thought: '', stop: { sceneId: 'cafe-interior', activity: 'working', action: '整理咖啡館', minutes: 30 } }).stop).not.toBeNull()
    const asked = applyResidentDecision(state, project, 'lin', { ...library, requestedBy: 'player' })
    expect(asked.stop).toMatchObject({ sceneId: 'library-interior', byPlayer: true })
    state = tickUntil(asked.state, (current) => find(current, 'lin').currentAction === '找小安聊書')
    expect(find(state, 'lin').sceneId).toBe('library-interior')
    // 下班以後，自己想去哪就去哪。
    const evening = tickUntil(createTownSimulation(project, { interactions: false, startTimeMinutes: 17 * 60 + 5 }), (current) => find(current, 'lin').activity === 'working')
    expect(applyResidentDecision(evening, project, 'lin', library).stop).toMatchObject({ sceneId: 'library-interior' })
  })

  it('a resident on the way changes course at once; nobody decides anything at night', () => {
    let state = createTownSimulation(project, { interactions: false })
    state = tickTownSimulation(state, project, 1)
    expect(find(state, 'lin').activity).toBe('walking')
    state = applyResidentDecision(state, project, 'lin', library).state
    expect(find(state, 'lin')).toMatchObject({ activity: 'waiting', impulse: { sceneId: 'library-interior' } })
    state = tickTownSimulation(state, project, 1)
    expect(find(state, 'lin').targetSceneId).toBe('library-interior')
    const night = createTownSimulation(project, { startTimeMinutes: 1320 })
    expect(applyResidentDecision(night, project, 'lin', library).stop).toBeNull()
  })
})
