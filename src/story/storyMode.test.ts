import { afterEach, describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { themeOutcome, townMetrics } from '../simulation/endings'
import { setCast } from '../simulation/residents'
import { createTownSimulation, MOVE_IN_MINUTE, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { testPack } from './testPack'
import { canDecideAt, chapterCast, chapterFor, dueBeats, scriptGoalOf, storyCues, storyStyle, storyThemeFor } from './storyMode'
import { newsKnownBy } from '../simulation/news'
import { closeEpisode, episodeTitle } from '../simulation/episodes'

const project = createTownProject('story-test')

afterEach(() => setCast(undefined))

/** 往前推 minutes 分鐘。 */
function advance(state: TownSimulationState, minutes: number) {
  let next = state
  for (let left = minutes; left > 0; left -= 5) next = tickTownSimulation(next, project, Math.min(5, left) / next.minutesPerSecond)
  return next
}

describe('novel theater mode', () => {
  it('opens on chapter one with the cast renamed and every story resident already in town', () => {
    const state = createTownSimulation(project, { seed: 1, newcomers: true, incidents: true, story: testPack() })
    expect(state.theme).toMatchObject({ id: 'story:test-v1', name: '試煉書・第1章', prompt: '書院地下傳出怪聲。', goals: {} })
    expect(state.gameDays).toBe(2)
    const names = Object.fromEntries(state.residents.map(({ id, name }) => [id, name]))
    expect(names).toMatchObject({ an: '梁甲', yu: '潘乙', mei: '黃丙' })
    // 新居民 mei 開局就在鎮上，沒有其他新居民。
    expect(state.residents.map(({ id }) => id)).toContain('mei')
    expect(state.residents).toHaveLength(7 + 3 + 1)
    expect(state.cast).toMatchObject({ an: { name: '梁甲' }, mei: { name: '黃丙' } })
    // 第 1 章的公告開場就交給鎮長。
    expect(state.pendingNotices.map(({ input }) => input.text)).toEqual(['茶道社暫停活動'])
  })

  it('does not let anyone else move in during the play', () => {
    let state = createTownSimulation(project, { seed: 1, newcomers: true, story: testPack(), startTimeMinutes: MOVE_IN_MINUTE - 5 })
    const before = state.residents.length
    state = advance(state, 20)
    expect(state.residents).toHaveLength(before)
  })

  it('switches to the next chapter after midnight and posts its notice at 07:00', () => {
    let state = createTownSimulation(project, { seed: 1, story: testPack(), startTimeMinutes: 1440 - 10 })
    expect(state.theme?.name).toBe('試煉書・第1章')
    state = advance(state, 15)
    expect(state.theme).toMatchObject({ name: '試煉書・第2章', prompt: '藏書閣裡藏著線索。', notice: '藏書閣今日提早閉館' })
    const notices = (current: TownSimulationState) => [...current.pendingNotices.map(({ input }) => input.text), ...current.board.map(({ text }) => text)]
    expect(notices(state)).not.toContain('藏書閣今日提早閉館')
    state = { ...state, timeMinutes: 1440 + 415 }
    state = advance(state, 10)
    expect(notices(state).filter((text) => text.includes('藏書閣今日提早閉館'))).toHaveLength(1)
    expect(state.story?.noticed).toBe(2)
    // 再過一陣子也不會再貼一次。
    state = advance(state, 10)
    expect(notices(state).filter((text) => text.includes('藏書閣今日提早閉館'))).toHaveLength(1)
  })

  it('looks up chapters, script goals and the cast on stage by day', () => {
    const state = createTownSimulation(project, { seed: 1, story: testPack(), startTimeMinutes: 1440 + 480 })
    const story = state.story!
    expect(story.startDay).toBe(1)
    expect(chapterFor(story, 0)).toBeNull()
    expect(chapterFor(story, 1)?.title).toBe('怪聲')
    expect(chapterFor(story, 3)).toBeNull()
    expect(scriptGoalOf(story, 'an', 1)).toBe('查出怪聲來源')
    expect(scriptGoalOf(story, 'an', 2)).toBeUndefined()
    expect(chapterCast(story, 2)).toEqual(['mei'])
    expect(storyThemeFor(story.pack, story.pack.chapters[1]).name).toBe('試煉書・第2章')
  })

  it('plays each beat once when its time comes: notices, whispers and cues to rethink', () => {
    let state = createTownSimulation(project, { seed: 1, story: testPack(), startTimeMinutes: 8 * 60 + 50 })
    expect(dueBeats(state.story, state.timeMinutes)).toEqual([])
    const posted = (current: TownSimulationState) => [...current.pendingNotices.map(({ input }) => input.text), ...current.board.map(({ text }) => text)].filter((text) => text.includes('宵禁'))
    state = advance(state, 15)
    expect(state.story?.firedBeats).toEqual(['c1-1'])
    expect(posted(state)).toHaveLength(1)
    state = advance(state, 65)
    expect(state.story?.firedBeats).toEqual(['c1-1', 'c1-2'])
    // 潘乙（yu）知道了這件事，之後聊天會傳出去；生活紀錄寫的是她得知，不是玩家說的。
    expect(newsKnownBy(state, 'yu', state.timeMinutes).map(({ text }) => text)).toContain('地下室傳出鈴聲')
    expect(state.journal.some(({ text }) => text === '潘乙得知一件事：「地下室傳出鈴聲」')).toBe(true)
    expect(storyCues(state.story, state.timeMinutes)).toEqual([{ id: 'c1-2', residentId: 'yu', trigger: '剛剛得知一件事：「地下室傳出鈴聲」' }])
    // 劇本告訴她的是祕密：一整天聊下來，還是只有她知道。
    const secret = advance(state, 8 * 60)
    expect(secret.news.find(({ text }) => text === '地下室傳出鈴聲')).toMatchObject({ secret: true, origin: 'story' })
    expect(secret.residents.filter(({ id }) => newsKnownBy(secret, id, secret.timeMinutes).some(({ text }) => text === '地下室傳出鈴聲')).map(({ id }) => id)).toEqual(['yu'])
    expect(secret.journal.some(({ text }) => text.includes('告訴') && text.includes('地下室傳出鈴聲'))).toBe(false)
    state = advance(state, 60)
    expect(storyCues(state.story, state.timeMinutes).map(({ id, residentId, trigger }) => [id, residentId, trigger])).toContainEqual(['c1-3', 'an', '聽說藏書閣的門被打開了'])
    // 存檔再讀回來（JSON 來回一次）也不會再觸發。
    state = advance(JSON.parse(JSON.stringify(state)) as TownSimulationState, 60)
    expect(state.story?.firedBeats).toEqual(['c1-1', 'c1-2', 'c1-3'])
    expect(posted(state)).toHaveLength(1)
  })

  it('does not post a beat notice that repeats the chapter notice (older packs)', () => {
    const pack = testPack()
    pack.chapters[0].beats[0] = { id: 'c1-1', at: '09:00', kind: 'notice', text: '茶道社暫停活動喔' }
    let state = createTownSimulation(project, { seed: 1, story: pack, startTimeMinutes: 8 * 60 + 50 })
    state = advance(state, 20)
    expect(state.story?.firedBeats).toContain('c1-1')
    const posted = [...state.pendingNotices.map(({ input }) => input.text), ...state.board.map(({ text }) => text)].filter((text) => text.includes('茶道社'))
    expect(posted).toHaveLength(1)
  })

  it('catches up on the morning beats when the play starts late, and only decides during the day', () => {
    const state = createTownSimulation(project, { seed: 1, story: testPack(), startTimeMinutes: 12 * 60 })
    expect(dueBeats(state.story, state.timeMinutes).map(({ id }) => id)).toEqual(['c1-1', 'c1-2', 'c1-3'])
    expect(canDecideAt(7 * 60 + 29)).toBe(false)
    expect(canDecideAt(12 * 60)).toBe(true)
    expect(canDecideAt(19 * 60 + 31)).toBe(false)
    expect(storyStyle(state.story)).toEqual({ style: '奇幻懸疑的校園故事' })
    expect(storyStyle(undefined)).toEqual({})
  })

  it('names each episode after its chapter and teases the next one', () => {
    const state = createTownSimulation(project, { seed: 1, story: testPack(), startTimeMinutes: 22 * 60 })
    expect(episodeTitle(state, 0)).toBe('怪聲')
    // AI 取的下一集名字不算數，劇場照章名。
    const withCopy = { ...state, episodes: [{ day: 0, title: '怪聲', highlights: [], teaser: [], nextTitle: 'x', copy: { recap: [], teaser: '', nextTitle: '別的名字' } }] }
    expect(episodeTitle(withCopy, 1)).toBe('書閣')
    const record = closeEpisode(state)!
    expect(record).toMatchObject({ title: '怪聲', nextTitle: '書閣' })
    expect(record.teaser).toEqual(['最終章，故事就要落幕。', '下一章「書閣」……'])
  })

  it('keeps the police and firefighters on stage but turns random incidents off unless asked', () => {
    let state = createTownSimulation(project, { seed: 7, incidents: true, story: testPack() })
    expect(state.randomIncidents).toBe(false)
    expect(state.residents.map(({ id }) => id)).toEqual(expect.arrayContaining(['zheng', 'yong']))
    state = advance(state, 12 * 60)
    expect(state.incidents).toEqual([])
    expect(createTownSimulation(project, { seed: 7, incidents: true, story: testPack(), randomIncidents: true }).randomIncidents).toBeUndefined()
    expect(createTownSimulation(project, { seed: 7, incidents: true }).randomIncidents).toBeUndefined()
    // 平常的小鎮照樣會出事（同一個種子）。
    let town = createTownSimulation(project, { seed: 7, incidents: true })
    town = advance(town, 12 * 60)
    expect(town.incidents?.length).toBeGreaterThan(0)
  })

  it('ends with the play being over instead of a scored theme ending', () => {
    const state = createTownSimulation(project, { seed: 1, story: testPack() })
    const outcome = themeOutcome(state, townMetrics(state))!
    expect(outcome.title).toBe('《試煉書》全劇終')
    expect(outcome.text).toContain('梁甲、潘乙、黃丙')
  })
})
