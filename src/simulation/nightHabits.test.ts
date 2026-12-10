import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { asleepAt, INSOMNIA, NIGHT_HABITS, nightHabitOf, nightOf, quietHours, sleeplessTonight, sleepTag } from './nightHabits'
import { PERSONALITIES } from './personalities'
import { isRainy, weatherAt } from './weather'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'

const project = createTownProject('night-test')

function advance(state: TownSimulationState, minutes: number) {
  let next = state
  for (let left = minutes; left > 0; left -= 5) next = tickTownSimulation(next, project, Math.min(5, left) / next.minutesPerSecond)
  return next
}
const find = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)!
const stopsOf = (personality: string) => [...NIGHT_HABITS[personality].late, ...(NIGHT_HABITS[personality].dawn ?? [])]
const actionsOf = (personality: string) => stopsOf(personality).map(({ action }) => action)

describe('night habits', () => {
  it('works out who is asleep from each schedule, across midnight too', () => {
    expect(asleepAt(20 * 60 + 59, null)).toBe(false)
    expect(asleepAt(21 * 60, null)).toBe(true)
    expect(asleepAt(1440 + 6 * 60 + 59, null)).toBe(true)
    expect(asleepAt(1440 + 7 * 60, null)).toBe(false)
    const owl = NIGHT_HABITS.nightowl
    expect(asleepAt(23 * 60, owl)).toBe(false)
    expect(asleepAt(1440 + 2 * 60, owl)).toBe(true)
    expect(asleepAt(1440 + 9 * 60 + 59, owl)).toBe(true)
    expect(asleepAt(1440 + 10 * 60, owl)).toBe(false)
    const early = NIGHT_HABITS.early
    expect(asleepAt(20 * 60 + 30, early)).toBe(true)
    expect(asleepAt(1440 + 5 * 60 + 30, early)).toBe(false)
    expect(quietHours(1440 + 5 * 60 + 30)).toBe(true)
    expect(quietHours(12 * 60)).toBe(false)
    // 21:00 到隔天 21:00 算同一晚。
    expect(nightOf(21 * 60)).toBe(0)
    expect(nightOf(1440 + 6 * 60)).toBe(0)
    expect(nightOf(1440 + 21 * 60)).toBe(1)
  })

  it('only uses personalities that exist, and tags them on the personality card', () => {
    const ids = new Set(PERSONALITIES.map(({ id }) => id))
    for (const id of Object.keys(NIGHT_HABITS)) expect(ids.has(id), id).toBe(true)
    expect(sleepTag('nightowl')).toBe('晚睡 02:00')
    expect(sleepTag('early')).toBe('早起 05:30')
    expect(sleepTag('sunny')).toBeNull()
  })

  it('lets ordinary people lose sleep now and then, the same way every time', () => {
    let sleepless = 0
    for (let night = 0; night < 200; night += 1) for (const id of ['lin', 'yu', 'chen', 'an', 'mu', 'xia', 'mayor', 'zheng', 'yong', 'lun']) if (sleeplessTonight(id, night)) sleepless += 1
    expect(sleepless / 2000).toBeGreaterThan(0.03)
    expect(sleepless / 2000).toBeLessThan(0.1)
    expect(sleeplessTonight('lin', 5)).toBe(sleeplessTonight('lin', 5))
    // 有自己作息的性格不看失眠。
    expect(nightHabitOf('lin', 'nightowl', 0)).toBe(NIGHT_HABITS.nightowl)
    const night = [...Array(200).keys()].find((index) => sleeplessTonight('lin', index))!
    expect(nightHabitOf('lin', 'sunny', night * 1440 + 22 * 60)).toBe(INSOMNIA)
  })

  it('keeps a night owl up doing night things while the others sleep, then sleeps in', () => {
    let state = createTownSimulation(project, { seed: 3, personalities: { lin: 'nightowl' }, startTimeMinutes: 20 * 60 + 30 })
    state = advance(state, 2 * 60 + 30)
    const lin = find(state, 'lin')
    expect(lin.phase).toBe('day')
    expect(actionsOf('nightowl').some((action) => lin.currentAction.includes(action))).toBe(true)
    expect(state.journal.filter(({ text }) => text.startsWith('小霖還不想睡，'))).toHaveLength(1)
    // 沒失眠的人都睡了。
    const asleep = state.residents.filter(({ id }) => id !== 'lin' && !sleeplessTonight(id, 0))
    expect(asleep.every(({ phase }) => phase === 'night')).toBe(true)
    // 兩點睡，十點才起床；這一晚只記一筆。
    state = advance(state, 4 * 60)
    expect(find(state, 'lin').phase).toBe('night')
    state = advance(state, 6 * 60)
    expect(state.timeMinutes % 1440).toBe(9 * 60)
    expect(find(state, 'lin').phase).toBe('night')
    expect(find(state, 'yu').phase).toBe('day')
    state = advance(state, 75)
    expect(find(state, 'lin').phase).toBe('day')
    expect(state.journal.filter(({ text }) => text.startsWith('小霖還不想睡，'))).toHaveLength(1)
  })

  it('stays in and does indoor things when it storms', () => {
    let state = createTownSimulation(project, { seed: 3, personalities: { mu: 'stargazer', lin: 'nightowl' }, startTimeMinutes: 20 * 60 + 30, weather: true })
    // 找一個整晚都在下雨的天氣種子。
    const rainyNight = (seed: number) => [...Array(25).keys()].every((step) => isRainy(weatherAt(seed, 20 * 60 + 30 + step * 10)))
    let weatherSeed = 1
    while (!rainyNight(weatherSeed)) weatherSeed += 1
    state = { ...state, weatherSeed }
    const outdoorActions = new Set(['stargazer', 'nightowl'].flatMap((id) => stopsOf(id).filter(({ where }) => where === 'outdoor').map(({ action }) => action)))
    const seen = new Set<string>()
    for (let step = 0; step < 24; step += 1) {
      state = advance(state, 10)
      expect(isRainy(state.weather)).toBe(true)
      for (const id of ['mu', 'lin']) {
        const resident = find(state, id)
        if (resident.phase === 'day' && quietHours(state.timeMinutes)) seen.add(resident.currentAction)
      }
    }
    expect(seen.size).toBeGreaterThan(0)
    expect([...seen].some((action) => outdoorActions.has(action))).toBe(false)
  })

  it('never makes tea in the street when rain starts on the way out', () => {
    // 天氣每 6 小時換一次：找一個清晨晴天、06:00 開始下雨的種子。
    const dryThenWet = (seed: number) => !isRainy(weatherAt(seed, 1440 + 5 * 60 + 50)) && isRainy(weatherAt(seed, 1440 + 6 * 60))
    let weatherSeed = 1
    while (!dryThenWet(weatherSeed) && weatherSeed < 100000) weatherSeed += 1
    expect(dryThenWet(weatherSeed)).toBe(true)
    const indoor = new Set(stopsOf('early').filter(({ where }) => where === 'home').map(({ action }) => action))
    let caughtOnTheWay = 0
    // 試不同的起床時間，總有幾次是走在去廣場的路上剛好下起雨。
    for (let wake = 5 * 60 + 25; wake < 6 * 60; wake += 1) {
      let state = createTownSimulation(project, { seed: 3, personalities: { chen: 'early' }, startTimeMinutes: 1440 + wake, weather: true })
      state = { ...state, weatherSeed }
      const chen = () => find(state, 'chen')
      while (state.timeMinutes < 1440 + 6 * 60 + 40) {
        state = tickTownSimulation(state, project, 1 / state.minutesPerSecond)
        if (state.timeMinutes >= 1440 + 6 * 60 - 1 && state.timeMinutes < 1440 + 6 * 60 && chen().activity === 'walking' && chen().destination?.kind === 'activity' && chen().sceneId !== chen().homeSceneId) caughtOnTheWay += 1
        if (indoor.has(chen().currentAction)) expect(chen().sceneId, `起床 ${wake}`).toBe(chen().homeSceneId)
      }
    }
    expect(caughtOnTheWay).toBeGreaterThan(0)
  })

  it('sends a workaholic back to work at night and an early riser out before dawn', () => {
    let state = createTownSimulation(project, { seed: 3, personalities: { lin: 'workaholic', chen: 'early' }, startTimeMinutes: 20 * 60 + 30 })
    const seen = new Set<string>()
    for (let step = 0; step < 30; step += 1) {
      state = advance(state, 10)
      const lin = find(state, 'lin')
      if (lin.phase === 'day') seen.add(`${lin.sceneId}:${lin.currentAction}`)
    }
    expect(seen).toContain('cafe-interior:回去加班')
    expect(find(state, 'chen').phase).toBe('night')
    state = advance({ ...state, timeMinutes: 1440 + 5 * 60 + 20 }, 40)
    const chen = find(state, 'chen')
    expect(chen.phase).toBe('day')
    expect(actionsOf('early').some((action) => chen.currentAction.includes(action) || chen.currentAction.includes('前往'))).toBe(true)
    expect(state.journal.some(({ text }) => text.startsWith('阿辰天還沒亮就起床，'))).toBe(true)
  })
})
