import { describe, expect, it } from 'vitest'
import { createTownProject, NOTICE_BOARD_ID } from '../domain/townProject'
import { newsKnownBy } from '../simulation/news'
import { boardPosts, createTownSimulation, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { noticeTime, parseTownCommand, runTownCommand } from './townCommands'

const project = createTownProject('board-test')
const fresh = (startTimeMinutes = 600) => createTownSimulation(project, { seed: 7, startTimeMinutes })
const run = (state: TownSimulationState, text: string) => runTownCommand(state, project, parseTownCommand(text, state.residents, state.timeMinutes)!)
const advance = (state: TownSimulationState, steps: number, until?: (state: TownSimulationState) => boolean) => {
  for (let step = 0; step < steps && !until?.(state); step += 1) state = tickTownSimulation(state, project, 0.5)
  return state
}

describe('mayor commands', () => {
  const residents = fresh().residents

  it('is played by the mayor, who lives in town like everyone else', () => {
    const mayor = residents.find(({ id }) => id === 'mayor')!
    expect(mayor.name).toBe('鎮長')
    expect(mayor.homeSceneId).toBe('apartment-5f-b')
  })

  it('reads who should go where and do what; with no name it is the mayor himself', () => {
    expect(parseTownCommand('小琳去咖啡館看書', residents, 600)).toMatchObject({ kind: 'request', residentIds: ['lin'], action: '看書', place: { sceneId: 'cafe-interior' } })
    expect(parseTownCommand('請阿辰和小安到書屋', residents, 600)).toMatchObject({ kind: 'request', residentIds: ['chen', 'an'], action: '看書', place: { sceneId: 'library-interior' } })
    expect(parseTownCommand('去咖啡館看看', residents, 600)).toMatchObject({ kind: 'request', residentIds: ['mayor'], action: '喝杯咖啡' })
    expect(parseTownCommand('鎮長回家', residents, 600)).toMatchObject({ kind: 'request', residentIds: ['mayor'], place: { sceneId: 'home' } })
    const everyone = parseTownCommand('大家到噴泉集合！', residents, 600)
    expect(everyone).toMatchObject({ kind: 'request', everyone: true, action: '到噴泉邊集合', place: { spot: '噴泉' } })
    expect(everyone?.kind === 'request' && everyone.residentIds).toContain('mayor')
    expect(parseTownCommand('跟小琳說明天來喝茶', residents, 600)).toEqual({ kind: 'tell', residentId: 'lin', message: '明天來喝茶', text: '跟小琳說明天來喝茶' })
    expect(parseTownCommand('告訴阿辰：番茄到貨了', residents, 600)).toMatchObject({ kind: 'tell', residentId: 'chen', message: '番茄到貨了' })
    expect(parseTownCommand('徵求新鄰居搬來', residents, 600)).toMatchObject({ kind: 'move-in' })
  })

  it('treats everything else as a notice, with the place and time it mentions', () => {
    expect(parseTownCommand('下午三點廣場有市集', residents, 600)).toEqual({ kind: 'notice', text: '下午三點廣場有市集', sceneId: 'outdoor', at: 900 })
    expect(parseTownCommand('貼公告：今晚有煙火', residents, 600)).toMatchObject({ kind: 'notice', text: '今晚有煙火', at: null })
    expect(parseTownCommand('告訴大家明天休市', residents, 600)).toMatchObject({ kind: 'notice', text: '明天休市' })
    expect(parseTownCommand('   ', residents, 600)).toBeNull()
    expect(noticeTime('明天早上八點半在書屋說故事', 600)).toBe(1440 + 510)
    expect(noticeTime('15:30 咖啡試喝', 2000)).toBe(1440 + 930)
  })

  it('asks a named resident to go, and the mayor himself when no one is named', () => {
    const result = run(fresh(), '小琳去咖啡館看書')
    expect(result.ok).toBe(true)
    expect(result.reply).toContain('小琳')
    const lin = result.state.residents.find(({ id }) => id === 'lin')!
    expect(lin.impulse ?? lin.nextUp).toMatchObject({ sceneId: 'cafe-interior', action: '看書' })
    expect(result.state.journal.at(-1)?.text).toContain('答應了鎮長的請託')
    const self = run(fresh(), '去書屋看看')
    const mayor = self.state.residents.find(({ id }) => id === 'mayor')!
    expect(mayor.impulse ?? mayor.nextUp).toMatchObject({ sceneId: 'library-interior' })
    expect(self.reply).toContain('鎮長')
  })

  it('walks the whole town to the fountain and lets them stand by it', () => {
    const fountain = project.scenes[0].objects.find(({ id }) => id === 'plaza-fountain')!
    const state = advance(run(fresh(), '大家到噴泉集合').state, 80)
    const there = state.residents.filter(({ sceneId, position }) => sceneId === 'town-square'
      && Math.abs(position.x - fountain.interaction!.standAt.x) <= 2 && Math.abs(position.y - fountain.interaction!.standAt.y) <= 2)
    expect(there.length).toBeGreaterThan(0)
  })

  it('does not wake residents at night', () => {
    const state = tickTownSimulation(fresh(22 * 60), project, 1)
    const result = run(state, '小琳去咖啡館')
    expect(result.ok).toBe(false)
    expect(result.reply).toContain('睡了')
    expect(result.state).toBe(state)
  })

  it('the mayor carries a notice to the board; residents read it there and pass it on', () => {
    const result = run(fresh(), '下午三點廣場有市集')
    expect(result.ok).toBe(true)
    expect(result.state.pendingNotices).toHaveLength(1)
    expect(boardPosts(result.state)).toHaveLength(0)
    let state = advance(result.state, 400, (current) => boardPosts(current).length > 0)
    const post = boardPosts(state)[0]
    expect(post).toMatchObject({ text: '下午三點廣場有市集', by: 'mayor' })
    expect(state.journal.some(({ text }) => text.includes('鎮長在布告欄貼上新公告'))).toBe(true)
    state = advance(state, 400, (current) => Object.keys(current.news.find(({ id }) => id === post.newsId)!.heard).length >= 2)
    const heard = Object.entries(state.news.find(({ id }) => id === post.newsId)!.heard).filter(([id]) => id !== 'mayor')
    expect(heard.length).toBeGreaterThan(0)
    expect(newsKnownBy(state, heard[0][0], state.timeMinutes)[0].text).toBe('下午三點廣場有市集')
    expect(project.scenes[0].objects.find(({ id }) => id === NOTICE_BOARD_ID)?.interaction?.action).toBe('看布告欄')
  })

  it('posts straight away at night', () => {
    const state = tickTownSimulation(fresh(22 * 60), project, 1)
    const result = run(state, '明天早上八點在書屋說故事')
    expect(result.ok).toBe(true)
    expect(boardPosts(result.state)).toHaveLength(1)
    expect(result.state.news.at(-1)?.at).toBe(1440 + 480)
  })

  it('carries a message to one resident and tells it when they meet', () => {
    const result = run(fresh(), '跟小琳說明天來喝茶')
    expect(result.ok).toBe(true)
    const mayor = result.state.residents.find(({ id }) => id === 'mayor')!
    expect((mayor.impulse ?? mayor.nextUp)?.friendId).toBe('lin')
    const item = result.state.news.at(-1)!
    expect(item.heard.mayor).toBeDefined()
    const state = advance(result.state, 1200, (current) => Boolean(current.news.find(({ id }) => id === item.id)?.heard.lin))
    expect(state.news.find(({ id }) => id === item.id)?.heard.lin?.from).toBe('mayor')
  })

  it('invites a newcomer when there is a free room', () => {
    const result = run(fresh(), '徵求新鄰居搬來')
    expect(result.ok).toBe(true)
    expect(result.state.residents.length).toBe(fresh().residents.length + 1)
    expect(result.residentIds).toHaveLength(1)
  })
})
