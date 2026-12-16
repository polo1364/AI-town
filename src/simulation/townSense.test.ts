import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import type { ImpulseStop } from './interactions'
import { residentDefinitions } from './residents'
import { townThemeFor } from './themes'
import { createTownSimulation, shopOpen, tickTownSimulation, type ResidentState, type TownSimulationState } from './townSimulation'

const project = createTownProject('town-sense')
const find = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)!
const clockOf = (state: TownSimulationState) => state.timeMinutes % 1440
const update = (state: TownSimulationState, id: string, change: Partial<ResidentState>): TownSimulationState =>
  ({ ...state, residents: state.residents.map((resident) => resident.id === id ? { ...resident, ...change } : resident) })
/** 讓這個人現在就改去做這件事（手上的事放下、重新找路）。 */
const sendTo = (state: TownSimulationState, id: string, impulse: ImpulseStop) =>
  update(state, id, { impulse, activity: 'waiting', destination: null, path: [], retryAtMinutes: state.timeMinutes })
const run = (state: TownSimulationState, minutes: number, each: (state: TownSimulationState) => void = () => {}) => {
  const end = state.timeMinutes + minutes
  while (state.timeMinutes < end) { state = tickTownSimulation(state, project, 0.5); each(state) }
  return state
}
/** 大家都在家裡待著，手上的事再五分鐘做完；今天還沒吃晚餐。 */
function everyoneHome(state: TownSimulationState): TownSimulationState {
  return { ...state, residents: state.residents.map((resident) => {
    const home = project.scenes.find(({ id }) => id === resident.homeSceneId)!
    const spot = home.objects.find(({ interaction }) => interaction)!.interaction!.standAt
    return { ...resident, sceneId: home.id, position: spot, activity: 'resting', currentAction: '休息', path: [], destination: null, impulse: null, targetSceneId: home.id, activityUntil: state.timeMinutes + 5, ateAt: undefined }
  }) }
}
const coffee: ImpulseStop = { sceneId: 'cafe-interior', activity: 'visiting', action: '喝咖啡', preferredActions: ['喝咖啡'], durationMinutes: 40 }

describe('店員不在，店就沒開', () => {
  it('店員在店裡或正走過去才算開著；不是店的地方都算開著', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 10 * 60 })
    state = run(state, 120)
    expect(find(state, 'lin').sceneId).toBe('cafe-interior')
    expect(shopOpen(state.residents, 'cafe-interior')).toBe(true)
    expect(shopOpen(state.residents.filter(({ id }) => id !== 'lin'), 'cafe-interior')).toBe(false)
    expect(shopOpen([], 'town-square')).toBe(true)
    // 麵包師傅還沒搬來：麵包坊還沒開張。
    expect(state.residents.some(({ id }) => id === 'bo')).toBe(false)
    expect(shopOpen(state.residents, 'bakery-interior')).toBe(false)
  })

  it('咖啡館沒人顧就不進去，改到廣場走走；顧店的人回來了才去', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 10 * 60 })
    state = run(state, 120)
    const away = { ...find(state, 'lin') }
    // 咖啡師不在鎮上（例如出門辦事）：小沐想去喝咖啡。
    let empty: TownSimulationState = { ...state, residents: state.residents.filter(({ id }) => id !== 'lin') }
    empty = sendTo(empty, 'mu', coffee)
    const actions = new Set<string>()
    empty = run(empty, 90, (current) => {
      const mu = find(current, 'mu')
      expect(mu.sceneId).not.toBe('cafe-interior')
      actions.add(mu.currentAction)
    })
    expect(actions.has('到廣場走走（小麥咖啡館還沒開張）')).toBe(true)
    // 咖啡師在店裡：照常進去喝。
    expect(away.sceneId).toBe('cafe-interior')
    let drank = false
    run(sendTo(state, 'mu', coffee), 120, (current) => { drank ||= find(current, 'mu').sceneId === 'cafe-interior' && find(current, 'mu').currentAction === '喝咖啡' })
    expect(drank).toBe(true)
  })

  it('店員走了，還在店裡的客人也跟著離開', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 10 * 60 })
    state = run(state, 120)
    const seat = project.scenes.find(({ id }) => id === 'cafe-interior')!.objects.find(({ interaction }) => interaction?.action === '喝咖啡')!.interaction!.standAt
    state = update(state, 'mu', { sceneId: 'cafe-interior', position: seat, activity: 'visiting', currentAction: '喝咖啡', path: [], destination: null, impulse: null, activityUntil: state.timeMinutes + 120 })
    // 還有咖啡師：坐著不走。
    expect(find(run(state, 10), 'mu').activity).toBe('visiting')
    // 咖啡師不在：馬上收拾離開。
    const closed = run({ ...state, residents: state.residents.filter(({ id }) => id !== 'lin') }, 10)
    expect(find(closed, 'mu').targetSceneId).not.toBe('cafe-interior')
  })
})

describe('晚上的作息', () => {
  it('八點以後才吃晚餐的人不從頭煮一頓，隨便吃點東西；九點半以後沒有人還在吃晚餐', () => {
    let state = everyoneHome(createTownSimulation(project, { interactions: false, startTimeMinutes: 20 * 60 + 5 }))
    const actions = new Set<string>()
    state = run(state, 90, (current) => {
      for (const resident of current.residents) {
        if (resident.activity === 'walking' || resident.activity === 'waiting') continue
        actions.add(resident.currentAction)
        if (clockOf(current) >= 21 * 60 + 30) expect(resident.currentAction, resident.name).not.toMatch(/晚餐/)
      }
    })
    expect(actions.has('隨便吃點東西當晚餐')).toBe(true)
    expect(actions.has('回家煮晚餐')).toBe(false)
  })

  it('七點一刻以後還在外面的人，回家不從頭煮晚餐（走到家就快八點了）', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 19 * 60 + 20 })
    // 小沐在書屋看完書，還沒吃晚餐。
    const seat = project.scenes.find(({ id }) => id === 'library-interior')!.objects.find(({ interaction }) => interaction)!.interaction!.standAt
    state = update(state, 'mu', { sceneId: 'library-interior', position: seat, activity: 'visiting', currentAction: '看書', path: [], destination: null, impulse: null, activityUntil: state.timeMinutes + 1, ateAt: undefined })
    const actions = new Set<string>()
    run(state, 100, (current) => { const mu = find(current, 'mu'); if (mu.activity !== 'walking' && mu.activity !== 'waiting') actions.add(mu.currentAction) })
    expect(actions.has('隨便吃點東西當晚餐')).toBe(true)
    expect(actions.has('回家煮晚餐')).toBe(false)
  })

  it('八點一刻以後在家的人不再出門（不會走到一半九點又折回來）', () => {
    const state = everyoneHome(createTownSimulation(project, { interactions: false, startTimeMinutes: 20 * 60 + 20 }))
    const actions = new Set<string>()
    run(state, 70, (current) => {
      for (const resident of current.residents) {
        expect(resident.sceneId, resident.name).toBe(resident.homeSceneId)
        actions.add(resident.currentAction)
      }
    })
    expect(actions.has('在家休息')).toBe(true)
    // 同一個時間在外面的人：行程排到別的地方也不去了，直接回家。
    let outside = createTownSimulation(project, { interactions: false, startTimeMinutes: 20 * 60 + 20 })
    const walking = new Set<string>()
    outside = run(outside, 70, (current) => { for (const resident of current.residents) walking.add(resident.targetSceneId === resident.homeSceneId ? 'home' : resident.targetSceneId ?? '') })
    expect([...walking]).toEqual(['home'])
  })
})

describe('一天只吃一頓晚餐', () => {
  it('吃過晚餐，作息排到「準備晚餐」也不再煮一頓', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 18 * 60 })
    state = everyoneHome(state)
    // 小霖的作息：沖泡咖啡 → 採買食材 → 回家準備晚餐。剛吃完晚餐，下一站正好是準備晚餐。
    state = update(state, 'lin', { ateAt: state.timeMinutes - 10, routineIndex: 1 })
    const actions: string[] = []
    run(state, 90, (current) => { const lin = find(current, 'lin'); if (lin.activity === 'resting' && actions.at(-1) !== lin.currentAction) actions.push(lin.currentAction) })
    expect(actions).toContain('在家休息')
    expect(actions.filter((action) => /準備晚餐|吃晚餐|煮晚餐/.test(action))).toEqual([])
  })

  it('消防員在別人家廚房滅完火，不會留下來吃晚餐', () => {
    // 借車路線會改變失火時居民所在的房間，確認阿勇確實在別人家滅火。
    let state = createTownSimulation(project, { seed: 1, newcomers: true, weather: true, incidents: true })
    const meals: string[] = []
    let fought = false
    state = run(state, 1440, (current) => {
      const firefighter = find(current, 'yong')
      fought ||= firefighter.sceneId !== firefighter.homeSceneId && /^(home|apartment)/.test(firefighter.sceneId)
        && !!current.incidents?.some((event) => event.kind === 'fire' && event.status === 'handling'
          && event.responderId === firefighter.id && event.sceneId === firefighter.sceneId && firefighter.currentAction === event.stop.action)
      for (const resident of current.residents) {
        if (resident.activity !== 'walking' && resident.activity !== 'waiting' && /吃晚餐/.test(resident.currentAction) && resident.sceneId !== resident.homeSceneId && /^(home|apartment)/.test(resident.sceneId)) meals.push(`${resident.name}@${resident.sceneId}`)
      }
    })
    expect(fought).toBe(true)
    expect([...new Set(meals)]).toEqual([])
  })
})

describe('聊天', () => {
  it('聊完天轉回原本的方向：看布告欄的繼續面對布告欄、坐著喝咖啡的繼續面對桌子', () => {
    const theme = townThemeFor({ id: 'kite' }, residentDefinitions.map(({ id, role }) => ({ id, role })))
    let state = createTownSimulation(project, { seed: 3, theme, newcomers: true, weather: true, incidents: true })
    const wrong: string[] = []
    let board = 0
    let chatted = 0
    state = run(state, 1440, (current) => {
      for (const resident of current.residents) {
        if (resident.interaction) { chatted += 1; continue }
        const spot = resident.destination
        if (spot?.kind !== 'activity' || !['visiting', 'working', 'resting'].includes(resident.activity)) continue
        if (resident.position.x !== spot.position.x || resident.position.y !== spot.position.y) continue
        if (spot.objectId === 'plaza-notice-board') board += 1
        if (resident.facing !== spot.facing) wrong.push(`${resident.name}「${resident.currentAction}」朝${resident.facing}，該朝${spot.facing}`)
      }
    })
    expect(board).toBeGreaterThan(0)
    expect(chatted).toBeGreaterThan(0)
    expect([...new Set(wrong)]).toEqual([])
  })

  it('室內聊天的兩個人站得夠近（不會隔著整間店聊）', () => {
    let state = createTownSimulation(project, { seed: 3, newcomers: true, weather: true, incidents: true })
    let indoor = 0
    state = run(state, 2 * 1440, (current) => {
      for (const resident of current.residents) {
        if (!resident.interaction || resident.sceneId === 'town-square') continue
        const partner = find(current, resident.interaction.partnerId)
        if (partner.sceneId !== resident.sceneId) continue
        indoor += 1
        expect(Math.hypot(partner.position.x - resident.position.x, partner.position.y - resident.position.y), `${resident.name}和${partner.name}在${resident.sceneId}`).toBeLessThanOrEqual(6)
      }
    })
    expect(indoor).toBeGreaterThan(0)
  })
})
