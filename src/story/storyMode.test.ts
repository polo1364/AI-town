import { afterEach, describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { themeOutcome, townMetrics } from '../simulation/endings'
import { setCast } from '../simulation/residents'
import { createTownSimulation, MOVE_IN_MINUTE, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { testPack } from './testPack'
import { chapterCast, chapterFor, scriptGoalOf, storyThemeFor } from './storyMode'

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

  it('ends with the play being over instead of a scored theme ending', () => {
    const state = createTownSimulation(project, { seed: 1, story: testPack() })
    const outcome = themeOutcome(state, townMetrics(state))!
    expect(outcome.title).toBe('《試煉書》全劇終')
    expect(outcome.text).toContain('梁甲、潘乙、黃丙')
  })
})
