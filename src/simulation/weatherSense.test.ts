import { describe, expect, it } from 'vitest'
import { createTownProject, eastActivities, leisureSpots } from '../domain/townProject'
import { createTownSimulation, mealOf, RAINCOAT, tickTownSimulation, UMBRELLA, type TownSimulationState } from './townSimulation'
import { weatherAt, type WeatherKind } from './weather'
import { fitsWeather } from './weatherSense'

const project = createTownProject('weather-sense')
const OUTDOOR = project.scenes.find(({ kind }) => kind === 'outdoor')!.id
const SHOPS = ['cafe-interior', 'market-interior', 'library-interior', 'florist-interior', 'bakery-interior', 'post-office']
const at = (hour: number, minute = 0) => hour * 60 + minute

/** 找一個從 from 到 to 都是這種天氣的天氣種子。 */
function seedFor(kind: WeatherKind, from: number, to: number) {
  for (let seed = 1; seed < 200000; seed += 1) {
    let ok = true
    for (let minute = from; minute <= to && ok; minute += 30) ok = weatherAt(seed, minute) === kind
    if (ok) return seed
  }
  throw new Error(`no ${kind} seed`)
}

function run(state: TownSimulationState, minutes: number, each: (state: TownSimulationState) => void) {
  const end = state.timeMinutes + minutes
  while (state.timeMinutes < end) {
    state = tickTownSimulation(state, project, 1 / state.minutesPerSecond)
    each(state)
  }
  return state
}

describe('weather sense', () => {
  function outing(kind: WeatherKind, action: string, preferredActions: readonly string[]) {
    const state = createTownSimulation(project, { seed: 5, weather: true, startTimeMinutes: at(8) })
    state.weatherSeed = seedFor(kind, at(8), at(9))
    state.weather = 'sunny'
    const resident = state.residents.find(({ id }) => id === 'xia')!
    resident.impulse = { sceneId: OUTDOOR, activity: 'visiting', action, preferredActions, durationMinutes: 40 }
    return { state, resident }
  }

  it('routes a lake stroll to a lakeside rest stop even when both benches are busy', () => {
    const stroll = leisureSpots.find(spot => spot.id === 'stroll')!
    const { state } = outing('sunny', stroll.action, stroll.words)
    const scene = project.scenes.find(scene => scene.id === OUTDOOR)!
    for (const [i, key] of ['lake-bench-west', 'lake-bench-south'].entries()) {
      const other = state.residents[i]
      other.position = scene.objects.find(object => object.id === key)!.interaction!.standAt
      other.activity = 'visiting'
      other.activityUntil = at(9)
    }
    const next = tickTownSimulation(state, project, 1)
    expect(next.residents.find(r => r.id === 'xia')?.destination).toMatchObject({ objectId: expect.stringMatching(/^lake-bench-/) })
  })

  it('reroutes a resident already heading to the boat rental when fog arrives', () => {
    const { state } = outing('sunny', '去鏡湖划船', ['划船'])
    const walking = tickTownSimulation(state, project, 1)
    expect(walking.residents.find(r => r.id === 'xia')?.destination).toMatchObject({ objectId: 'lake-boat-rental' })
    const next = tickTownSimulation({ ...walking, weatherSeed: seedFor('fog', at(8), at(9)) }, project, 1)
    expect(next.residents.find(r => r.id === 'xia')?.destination).toMatchObject({ objectId: expect.stringMatching(/^lake-bench-/) })
    const cleared = tickTownSimulation({ ...next, weatherSeed: state.weatherSeed }, project, 1)
    expect(cleared.residents.find(r => r.id === 'xia')?.destination).toMatchObject({ objectId: 'lake-boat-rental' })
  })

  it('出發前已經下起小雨，排好的東區活動改往室內', () => {
    for (const { action } of eastActivities) {
      const { state, resident } = outing('drizzle', action, [action])
      state.weather = 'drizzle'
      resident.activity = 'waiting'
      resident.destination = null
      resident.path = []
      const next = tickTownSimulation(state, project, 1)
      expect(next.residents.find(r => r.id === 'xia')?.targetSceneId, action).not.toBe(OUTDOOR)
    }
  })

  it('still cancels a picnic when drizzle begins', () => {
    const { state, resident } = outing('drizzle', '在鏡湖邊野餐', ['野餐'])
    resident.activity = 'visiting'
    resident.activityUntil = at(9)
    resident.currentAction = '在鏡湖邊野餐'
    const next = tickTownSimulation(state, project, 1)
    const visitor = next.residents.find(r => r.id === 'xia')!
    expect(visitor.impulse).toBeNull()
    expect(visitor.currentAction).not.toContain('野餐')
  })

  it('keeps the injured resident in place through a weather change and routes the responder to them', () => {
    const { state, resident } = outing('drizzle', '在鏡湖邊野餐', ['野餐'])
    state.incidentsEnabled = true
    state.randomIncidents = false
    resident.currentAction = '扭到腳，坐在原地等人來幫忙'
    resident.activity = 'waiting'
    resident.retryAtMinutes = at(12)
    const location = { ...resident.position }
    // 舊存檔只有原本的目的地，沒有受傷座標。
    state.incidents = [{
      id: 1, kind: 'injury', sceneId: OUTDOOR, victimIds: [resident.id], responderId: 'yu',
      reportedAt: state.timeMinutes, status: 'reported', title: '途中扭傷',
      stop: { incidentId: 1, sceneId: OUTDOOR, activity: 'working', action: '去救扭傷的小夏', preferredActions: ['野餐'], durationMinutes: 30, keepAction: true },
    }]
    let reached = false
    const end = run(state, 100, current => {
      const event = current.incidents![0]
      if (event.status === 'resolved') return
      const patient = current.residents.find(r => r.id === resident.id)!
      expect(patient.position).toEqual(location)
      expect(patient.activity).toBe('waiting')
      if (event.status === 'handling') {
        reached = true
        expect(current.residents.find(r => r.id === event.responderId)?.position).toEqual(location)
      }
    })
    expect(reached).toBe(true)
    expect(end.incidents![0].status).toBe('resolved')
    expect(end.residents.find(r => r.id === resident.id)?.currentAction).not.toContain('扭到腳')
    expect(state.incidents[0].stop.standAt).toBeUndefined()
  })

  it('distinguishes lake and stream fishing even when the preferred locations are occupied', () => {
    for (const [action, expected] of [['去鏡湖釣魚', /^lake-/], ['在溪邊釣魚', /^river-/]] as const) {
      const { state } = outing('sunny', action, ['釣魚'])
      const scene = project.scenes.find(scene => scene.id === OUTDOOR)!
      const spots = scene.objects.filter(o => expected.test(o.id) && o.interaction?.action.includes('釣魚'))
      for (const [i, spot] of spots.entries()) {
        const other = state.residents[i]
        other.position = spot.interaction!.standAt
        other.activity = 'visiting'
        other.activityUntil = at(9)
      }
      const next = tickTownSimulation(state, project, 1)
      expect(next.residents.find(r => r.id === 'xia')?.destination).toMatchObject({ objectId: expect.stringMatching(expected) })
    }
  })

  it('preserves assigned outdoor work when rain starts', () => {
    const { state, resident } = outing('drizzle', '到指定位置工作', [])
    resident.impulse = { ...resident.impulse!, activity: 'working', standAt: resident.position }
    const next = tickTownSimulation(state, project, 1)
    expect(next.residents.find(r => r.id === 'xia')?.impulse).toEqual(resident.impulse)
  })

  it('keeps lines in step with the weather and the hour', () => {
    expect(fitsWeather('今天天氣這麼好，一起去走走吧！', 'storm', at(10))).toBe(false)
    expect(fitsWeather('今天天氣這麼好，一起去走走吧！', 'sunny', at(10))).toBe(true)
    expect(fitsWeather('陽光好舒服，好想睡。', 'sunny', at(22))).toBe(false)
    expect(fitsWeather('陽光好舒服，好想睡。', 'cloudy', at(12))).toBe(false)
    expect(fitsWeather('下雨也不錯呀，可以聽雨聲！', 'sunny', at(12))).toBe(false)
    expect(fitsWeather('下雨也不錯呀，可以聽雨聲！', 'drizzle', at(12))).toBe(true)
    expect(fitsWeather('晚上的星星真好看。', 'cloudy', at(23))).toBe(false)
    // 沒開天氣時不擋。
    expect(fitsWeather('陽光好舒服，好想睡。', undefined, at(23))).toBe(true)
  })

  it('names the meal after the hour', () => {
    expect(mealOf('準備晚餐', at(8))).toBe('準備早餐')
    expect(mealOf('準備晚餐', at(12))).toBe('準備午餐')
    expect(mealOf('準備晚餐', at(15))).toBe('準備點心')
    expect(mealOf('準備晚餐', at(19))).toBe('準備晚餐')
    expect(mealOf('看書', at(19))).toBe('看書')
    // AI 寫的餐名跟時間對不上（下午一點半「吃早餐」）：照時間改；「早午餐」不改。
    expect(mealOf('吃早餐', at(13))).toBe('吃午餐')
    expect(mealOf('回家吃午餐', at(19))).toBe('回家吃晚餐')
    expect(mealOf('回家煮午餐', at(14))).toBe('回家煮午餐')
    expect(mealOf('吃早午餐喝杯咖啡', at(11))).toBe('吃早午餐喝杯咖啡')
  })

  it('opens an umbrella outside in the rain, and only there', () => {
    const weatherSeed = seedFor('drizzle', at(12), at(17, 30))
    let state: TownSimulationState = { ...createTownSimulation(project, { seed: 5, weather: true, startTimeMinutes: at(12) }), weatherSeed }
    let outside = 0
    state = run(state, 5 * 60, (current) => {
      for (const resident of current.residents) {
        const dressed = resident.currentAction.startsWith(UMBRELLA) || resident.currentAction.startsWith(RAINCOAT)
        if (resident.sceneId !== OUTDOOR) expect(dressed, `${resident.name} ${resident.currentAction}`).toBe(false)
        else if (resident.travel?.stage !== 'riding' || resident.travel.kind === 'bike') {
          outside += 1
          expect(dressed, `${resident.name} ${resident.currentAction}`).toBe(true)
        }
        if (resident.travel?.stage === 'riding' && resident.travel.kind === 'bike' && resident.sceneId === OUTDOOR) expect(resident.currentAction.startsWith(RAINCOAT)).toBe(true)
      }
    })
    expect(outside).toBeGreaterThan(0)
    // 天晴了就收傘。
    const sunnySeed = seedFor('sunny', at(12), at(13))
    state = { ...createTownSimulation(project, { seed: 5, weather: true, startTimeMinutes: at(12) }), weatherSeed: sunnySeed }
    run(state, 60, (current) => {
      for (const resident of current.residents) expect(resident.currentAction.startsWith(UMBRELLA)).toBe(false)
    })
  })

  it('drops an AI-written umbrella when it is not raining', () => {
    const weatherSeed = seedFor('fog', at(6), at(11))
    let state: TownSimulationState = { ...createTownSimulation(project, { seed: 5, weather: true, startTimeMinutes: at(8) }), weatherSeed }
    state = { ...state, residents: state.residents.map((resident) => resident.id === 'yu' ? { ...resident, impulse: { sceneId: OUTDOOR, activity: 'visiting', action: '撐傘去廣場找阿辰', preferredActions: ['休息'], durationMinutes: 30, keepAction: true }, destination: null, path: [], activity: 'waiting', retryAtMinutes: at(8) } : resident) }
    const seen = new Set<string>()
    run(state, 90, (current) => { seen.add(current.residents.find(({ id }) => id === 'yu')!.currentAction) })
    expect([...seen].some((action) => action.includes('去廣場找阿辰'))).toBe(true)
    expect([...seen].some((action) => action.includes('傘'))).toBe(false)
  })

  it('does not idle, picnic or row outside in a storm', () => {
    const weatherSeed = seedFor('storm', at(12), at(17, 30))
    const state = { ...createTownSimulation(project, { seed: 7, weather: true, incidents: true, newcomers: true, startTimeMinutes: at(12) }), weatherSeed }
    let sheltering = 0
    run(state, 5 * 60, (current) => {
      for (const resident of current.residents) {
        if (resident.currentAction.includes('躲雨')) sheltering += 1
        if (resident.sceneId !== OUTDOOR || resident.activity !== 'visiting') continue
        expect(resident.currentAction, resident.name).toMatch(/消防員|通報|不在家|敲/)
      }
    })
    expect(sheltering).toBeGreaterThan(0)
  })

  it('下小雨時不會撐著傘在湖邊做體能訓練：改到消防局裡做', () => {
    const weatherSeed = seedFor('drizzle', at(9), at(12))
    const start = createTownSimulation(project, { seed: 7, weather: true, incidents: true, interactions: false, startTimeMinutes: at(9) })
    // 從輪到「在湖邊做體能訓練」那一項開始（上班時輪著做的第四件工作）。
    const state = { ...start, weatherSeed, residents: start.residents.map((resident) => resident.id === 'yong' ? { ...resident, routineIndex: 3 } : resident) }
    const seen = new Set<string>()
    run(state, 2 * 60, (current) => {
      const yong = current.residents.find(({ id }) => id === 'yong')!
      if (yong.activity === 'working') seen.add(`${yong.sceneId === OUTDOOR ? '外面' : '室內'}：${yong.currentAction}`)
    })
    expect([...seen].filter((line) => line.includes('體能訓練'))).toEqual(['室內：在消防局裡做體能訓練'])
  })

  it('leaves the shops at nine at night, and does not "stay up" at dawn', () => {
    const weatherSeed = seedFor('sunny', at(20), 1440 + at(7))
    let state: TownSimulationState = { ...createTownSimulation(project, { seed: 3, weather: true, personalities: { lin: 'nightowl', yu: 'partyanimal', chen: 'entrepreneur', mu: 'inventor' }, startTimeMinutes: at(19, 30) }), weatherSeed }
    state = run(state, 18 * 60 - 30 + 30, (current) => {
      const minute = current.timeMinutes % 1440
      for (const resident of current.residents) {
        if (resident.phase !== 'day') continue
        // 21:05 以後店都關了，沒有人還在店裡做事（正走出店門的不算；這裡沒有回店裡加班的工作狂）。
        if ((minute >= at(21, 5) || minute < at(7)) && resident.activity !== 'walking' && resident.activity !== 'waiting') expect(SHOPS, `${resident.name} ${resident.currentAction}`).not.toContain(resident.sceneId)
        if (minute >= at(5) && minute < at(7)) expect(resident.currentAction, resident.name).not.toMatch(/熬夜|半夜|宵夜/)
      }
    })
    expect(state.journal.some(({ text }) => text.startsWith('阿辰'))).toBe(true)
  })
})
