import { describe, expect, it } from 'vitest'
import { createTownProject, groundFloorOf } from '../domain/townProject'
import { onShift, shiftWorkStop, shopsOf, validatePlan, type PlanInput } from './plans'
import { buildPlanPrompt, type PlanRequest } from '../../server/townMind'
import { newcomerDefinitions, residentDefinitions, serviceDefinitions } from './residents'
import { activePlan, applyResidentDecision, applyResidentPlan, createTownSimulation, replayDecision, tellResident, tickTownSimulation, type TownSimulationState } from './townSimulation'

const project = createTownProject('plan-test')
const sceneIds = new Set(project.scenes.map(({ id }) => id))
const residentIds = new Set(residentDefinitions.map(({ id }) => id))
const lin = residentDefinitions.find(({ id }) => id === 'lin')!
// 咖啡館吧台後面店員做事的地方。
const BEHIND_THE_BAR = ['cafe-interior-counter', 'cafe-interior-beans']
const find = (state: TownSimulationState, id: string) => state.residents.find((resident) => resident.id === id)!

const libraryDay = (day = 0): PlanInput => ({
  day, thought: '今天想去書屋找一本詩集。',
  stops: [
    { sceneId: 'library-interior', activity: 'visiting', action: '讀詩集', minutes: 40, note: '想安靜一下' },
    { sceneId: 'cafe-interior', activity: 'working', action: '沖泡咖啡', minutes: 90 },
  ],
})

function tickUntil(state: TownSimulationState, done: (state: TownSimulationState) => boolean, limit = 900) {
  for (let second = 0; second < limit && !done(state); second += 1) state = tickTownSimulation(state, project, 1)
  return state
}

describe('resident self-made daily plans', () => {
  it('turns an AI suggestion into a plan the town can actually walk', () => {
    const plan = validatePlan({
      day: 0, thought: '「今天\n想到處走走」',
      stops: [
        { sceneId: 'library-interior', activity: 'working', action: '幫忙整理書', minutes: 5 },
        { sceneId: 'cafe-interior', activity: 'resting', action: '在咖啡館打盹', minutes: 999 },
        { sceneId: 'home-river', activity: 'resting', action: '午睡', minutes: 40, meetId: 'lin' },
        { sceneId: 'moon-base', activity: 'visiting', action: '去月球', minutes: 30 },
        { sceneId: 'cafe-interior', activity: 'working', action: '沖泡咖啡', minutes: 60, meetId: 'xia' },
        { sceneId: 'town-square', activity: 'visiting', action: '', minutes: 30 },
      ],
    }, lin, sceneIds, residentIds)!
    expect(plan.thought).toBe('今天 想到處走走')
    expect(plan.stops.map(({ sceneId, activity, durationMinutes }) => [sceneId, activity, durationMinutes])).toEqual([
      ['library-interior', 'visiting', 15], // 不是自己的店，不能「工作」；時間至少 15 分鐘
      ['cafe-interior', 'visiting', 150], // 只能在自己家休息；時間最多 150 分鐘
      ['home-river', 'resting', 40],
      ['cafe-interior', 'working', 60],
    ])
    expect(plan.stops[2].friendId).toBeUndefined() // 不能約自己
    expect(plan.stops[3].friendId).toBe('xia')
    expect(validatePlan({ day: 0, thought: '', stops: [{ sceneId: 'town-square', activity: 'visiting', action: '散步', minutes: 30 }] }, lin, sceneIds, residentIds)).toBeNull()
  })

  it('a resident who is between activities follows the new plan right away', () => {
    const start = createTownSimulation(project, { interactions: false })
    const { state, plan } = applyResidentPlan(start, project, 'lin', libraryDay())
    expect(plan).not.toBeNull()
    expect(start.residents[0].plan).toBeNull() // 不改動傳入的狀態
    expect(state.decisionLog).toEqual([{ kind: 'plan', time: 480, residentId: 'lin', input: libraryDay() }])
    expect(state.journal[0].text).toBe('小霖想了想今天要做的事：今天想去書屋找一本詩集。')
    const arrived = tickUntil(state, (current) => find(current, 'lin').currentAction === '讀詩集')
    expect(find(arrived, 'lin')).toMatchObject({ sceneId: 'library-interior', activity: 'visiting' })
    const next = tickUntil(arrived, (current) => find(current, 'lin').currentAction === '沖泡咖啡')
    expect(find(next, 'lin')).toMatchObject({ sceneId: 'cafe-interior', activity: 'working' })
  })

  it('AI 排的上班行程寫得很籠統（「煮咖啡招呼客人」）：咖啡師還是站到吧台後面，不會坐到客人的位子', () => {
    const start = createTownSimulation(project, { interactions: false })
    const day: PlanInput = { day: 0, thought: '開店。', stops: [{ sceneId: 'cafe-interior', activity: 'working', action: '煮咖啡招呼客人', minutes: 120 }, { sceneId: 'library-interior', activity: 'visiting', action: '讀詩集', minutes: 40 }] }
    const { state, plan } = applyResidentPlan(start, project, 'lin', day)
    expect(plan).not.toBeNull()
    const working = tickUntil(state, (current) => find(current, 'lin').currentAction === '煮咖啡招呼客人' && find(current, 'lin').activity === 'working')
    const linNow = find(working, 'lin')
    expect(linNow).toMatchObject({ sceneId: 'cafe-interior', currentAction: '煮咖啡招呼客人' })
    expect(linNow.destination).toMatchObject({ kind: 'activity', objectId: 'cafe-interior-counter' })
  })

  // 咖啡館客人的位子（兩張桌子和沙發）都已經有人坐了。
  const cafeFull = (start: TownSimulationState, sitters: readonly string[]): TownSimulationState => {
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    const seats = ['cafe-interior-seat-1a', 'cafe-interior-seat-1b', 'cafe-interior-sofa']
    return { ...start, residents: start.residents.map((resident) => {
      const objectId = seats[sitters.indexOf(resident.id)]
      if (!objectId) return resident
      const { standAt, action, facing } = cafe.objects.find(({ id }) => id === objectId)!.interaction!
      return { ...resident, sceneId: cafe.id, position: { ...standAt }, path: [], plan: null, activity: 'visiting' as const, activityUntil: start.timeMinutes + 600,
        destination: { kind: 'activity' as const, position: { ...standAt }, objectId, action, facing },
        impulse: { sceneId: cafe.id, activity: 'visiting' as const, action: '喝咖啡', preferredActions: ['喝咖啡'], durationMinutes: 600 } }
    }) }
  }

  it('客人來喝咖啡、客人的位子都坐滿了：不會走進吧台後面店員的位置', () => {
    const start = cafeFull(createTownSimulation(project, { interactions: false }), ['an', 'xia', 'mu'])
    let state: TownSimulationState = { ...start, residents: start.residents.map((resident) => resident.id !== 'chen' ? resident : {
      ...resident, sceneId: 'cafe-interior', position: { x: 16, y: 20 }, destination: null, path: [], plan: null, activity: 'waiting' as const, retryAtMinutes: start.timeMinutes,
      impulse: { sceneId: 'cafe-interior', activity: 'visiting' as const, action: '喝咖啡找阿雨聊天', preferredActions: ['喝', '咖啡'], durationMinutes: 60, keepAction: true },
    }) }
    state = tickUntil(state, (current) => find(current, 'chen').destination?.kind === 'activity', 30)
    const chen = find(state, 'chen')
    expect(chen.destination?.kind).toBe('activity')
    expect(BEHIND_THE_BAR).not.toContain(chen.destination?.kind === 'activity' ? chen.destination.objectId : null)
  })

  it('出去吃午餐、走到咖啡館位子都被坐走了：買外帶就走，不會站在甜點櫃前吃一頓飯', () => {
    const start = cafeFull(createTownSimulation(project, { interactions: false, startTimeMinutes: 12 * 60 }), ['an', 'xia', 'mu'])
    let state: TownSimulationState = { ...start, residents: start.residents.map((resident) => resident.id !== 'chen' ? resident : {
      ...resident, sceneId: 'cafe-interior', position: { x: 16, y: 20 }, destination: null, path: [], plan: null, activity: 'waiting' as const, retryAtMinutes: start.timeMinutes,
      impulse: { sceneId: 'cafe-interior', activity: 'visiting' as const, action: '在咖啡館吃午餐', preferredActions: ['喝咖啡'], durationMinutes: 35, keepAction: true },
    }) }
    state = tickUntil(state, (current) => find(current, 'chen').activity === 'visiting', 30)
    const chen = find(state, 'chen')
    expect(chen.currentAction).toBe('買外帶當午餐')
    expect(chen.activityUntil - state.timeMinutes).toBeLessThanOrEqual(10)
    expect(chen.ateAt).toBeDefined()
  })

  it('AI 排不在咖啡館上班的人去咖啡館「上班」（畫家去烤可頌）：客人的位子坐滿了也不會跑到吧台後面', () => {
    const day: PlanInput = { day: 0, thought: '去咖啡館。', stops: [{ sceneId: 'cafe-interior', activity: 'working', action: '烤可頌和麵包', minutes: 120 }, { sceneId: 'library-interior', activity: 'visiting', action: '讀詩集', minutes: 40 }] }
    const { state, plan } = applyResidentPlan(cafeFull(createTownSimulation(project, { interactions: false }), ['an', 'xia', 'chen']), project, 'mu', day)
    expect(plan).not.toBeNull()
    const there = tickUntil(state, (current) => find(current, 'mu').sceneId === 'cafe-interior' && find(current, 'mu').destination?.kind === 'activity')
    const mu = find(there, 'mu')
    expect(mu.destination?.kind).toBe('activity')
    expect(BEHIND_THE_BAR).not.toContain(mu.destination?.kind === 'activity' ? mu.destination.objectId : null)
  })

  it('AI 把麵包師傅、甜點師的本業排到咖啡館（「去咖啡館烤可頌」）：改回麵包坊上班', () => {
    const bo = newcomerDefinitions.find(({ id }) => id === 'bo')!
    const mi = newcomerDefinitions.find(({ id }) => id === 'mi')!
    const boPlan = validatePlan({ day: 0, thought: '烤麵包。', stops: [
      { sceneId: 'cafe-interior', activity: 'working', action: '烤可頌和麵包', minutes: 120 },
      { sceneId: 'cafe-interior', activity: 'visiting', action: '喝杯咖啡', minutes: 30 },
    ] }, bo, sceneIds, residentIds)!
    expect(boPlan.stops[0]).toMatchObject({ sceneId: 'bakery-interior', activity: 'working', action: '烤可頌和麵包' })
    // 下班去咖啡館喝咖啡還是去咖啡館。
    expect(boPlan.stops[1]).toMatchObject({ sceneId: 'cafe-interior', activity: 'visiting' })
    const miPlan = validatePlan({ day: 0, thought: '做甜點。', stops: [
      { sceneId: 'cafe-interior', activity: 'working', action: '烤檸檬塔和蛋糕', minutes: 90 },
      { sceneId: 'town-square', activity: 'visiting', action: '散步', minutes: 30 },
    ] }, mi, sceneIds, residentIds)!
    expect(miPlan.stops[0]).toMatchObject({ sceneId: 'bakery-interior', activity: 'working' })
  })

  it('不是自己本業的「工作」（警察去咖啡館調查）、去別家店做客人的事：照原本排的地方', () => {
    const zheng = serviceDefinitions.find(({ id }) => id === 'zheng')!
    const police = validatePlan({ day: 0, thought: '查案。', stops: [
      { sceneId: 'cafe-interior', activity: 'working', action: '調查咖啡館失竊', minutes: 40 },
      { sceneId: 'police-station', activity: 'working', action: '寫報告', minutes: 40 },
    ] }, zheng, sceneIds, residentIds)!
    expect(police.stops[0]).toMatchObject({ sceneId: 'cafe-interior', activity: 'visiting' })
    const barista = validatePlan({ day: 0, thought: '休假。', stops: [
      { sceneId: 'bakery-interior', activity: 'visiting', action: '吃剛出爐的麵包', minutes: 30 },
      { sceneId: 'bakery-interior', activity: 'working', action: '幫忙招呼客人', minutes: 30 },
    ] }, lin, sceneIds, residentIds)!
    expect(barista.stops[0]).toMatchObject({ sceneId: 'bakery-interior', activity: 'visiting' })
    expect(barista.stops[1]).toMatchObject({ sceneId: 'bakery-interior', activity: 'visiting' })
  })

  it('AI 排「回家煮晚餐」：先到廚房煮，煮好坐到餐桌吃', () => {
    const plan = validatePlan({ day: 0, thought: '回家吃飯。', stops: [
      { sceneId: 'home-river', activity: 'resting', action: '回家煮晚餐', minutes: 60 },
      { sceneId: 'home-river', activity: 'resting', action: '看書休息', minutes: 30 },
    ] }, lin, sceneIds, residentIds)!
    expect(plan.stops[0].preferredActions[0]).toBe('準備晚餐')
    expect(plan.stops[1].preferredActions).not.toContain('準備晚餐')
  })

  it('消防員排「煮大鍋飯」：到消防局的廚房煮，不是站到裝備架前', () => {
    const yong = serviceDefinitions.find(({ id }) => id === 'yong')!
    const plan = validatePlan({ day: 0, thought: '今天輪我煮飯。', stops: [
      { sceneId: 'fire-station', activity: 'working', action: '保養消防裝備', minutes: 60 },
      { sceneId: 'fire-station', activity: 'working', action: '煮大鍋飯', minutes: 60 },
    ] }, yong, sceneIds, residentIds)!
    const words = plan.stops[1].preferredActions
    expect(words.indexOf('準備晚餐')).toBeGreaterThanOrEqual(0)
    expect(words.indexOf('準備晚餐')).toBeLessThan(words.findIndex((word) => /裝備/.test(word)))
    // 保養裝備還是先找裝備架。
    const gear = plan.stops[0].preferredActions
    expect(gear.findIndex((word) => /裝備/.test(word))).toBeLessThan(gear.indexOf('準備晚餐'))
  })

  it('a busy resident finishes what they are doing before starting the first stop', () => {
    // 用在家畫畫的小沐：店員上班時間不會照行程離開店裡（見「上班時間」的測試）。
    let state = tickUntil(createTownSimulation(project, { interactions: false }), (current) => find(current, 'mu').activity === 'working')
    const until = find(state, 'mu').activityUntil
    state = applyResidentPlan(state, project, 'mu', libraryDay()).state
    expect(find(state, 'mu').plan).toMatchObject({ index: 0, started: false })
    // 小鎮一步走 2 分鐘：停在做完前的最後一步。
    state = tickUntil(state, (current) => current.timeMinutes >= until - 2)
    expect(find(state, 'mu').currentAction).toBe('作畫')
    state = tickUntil(state, (current) => find(current, 'mu').activity === 'walking', 30)
    expect(find(state, 'mu').targetSceneId).toBe('library-interior')
    expect(find(state, 'mu').plan).toMatchObject({ index: 0, started: true })
  })

  it('a plan made at night for tomorrow starts when the day begins', () => {
    let state = createTownSimulation(project, { interactions: false, startTimeMinutes: 1300 })
    state = applyResidentPlan(state, project, 'lin', libraryDay(1)).state
    expect(state.journal[0].text).toContain('想好了明天的計畫')
    expect(activePlan(find(state, 'lin'), state.timeMinutes)).toBeNull()
    expect(find(state, 'lin').targetSceneId).not.toBe('library-interior')
    state = tickUntil(state, (current) => current.timeMinutes >= 1440 + 425)
    expect(activePlan(find(state, 'lin'), state.timeMinutes)).not.toBeNull()
    expect(find(state, 'lin').targetSceneId).toBe('library-interior')
    // 隔天沒有新計畫就回到固定作息。
    state = tickUntil(state, (current) => current.timeMinutes >= 2880 + 425, 2000)
    expect(activePlan(find(state, 'lin'), state.timeMinutes)).toBeNull()
    expect(find(state, 'lin').targetSceneId).toBe('cafe-interior')
  })

  it('residents with a plan stop rolling random impulses, and seek out the neighbour they planned to meet', () => {
    let state = createTownSimulation(project, { seed: 5 })
    state = applyResidentPlan(state, project, 'xia', {
      day: 0, thought: '想找小霖聊聊新食譜。',
      stops: [
        { sceneId: 'cafe-interior', activity: 'visiting', action: '找小霖聊天', minutes: 40, meetId: 'lin' },
        { sceneId: 'town-square', activity: 'visiting', action: '散步', minutes: 30 },
      ],
    }).state
    const texts: string[] = []
    for (let second = 0; second < 400; second += 1) {
      state = tickTownSimulation(state, project, 1)
      texts.push(...state.journal.map(({ text }) => text))
    }
    expect(texts.some((text) => text.startsWith('小夏') && (text.includes('臨時起意') || text.includes('突然想去')))).toBe(false)
    expect(texts.some((text) => text.includes('小夏和小霖') || text.includes('小霖和小夏'))).toBe(true)
  })

  it('replaying the decision log reproduces the same town', () => {
    const plans: Array<[number, string, PlanInput]> = [
      [20, 'lin', libraryDay()],
      [90, 'chen', { day: 0, thought: '今天想早點收店去廣場。', stops: [
        { sceneId: 'market-interior', activity: 'working', action: '整理貨架', minutes: 60 },
        { sceneId: 'town-square', activity: 'visiting', action: '在噴泉邊發呆', minutes: 45, meetId: 'mu' },
      ] }],
    ]
    let live = createTownSimulation(project, { seed: 9 })
    for (let second = 0; second < 240; second += 1) {
      for (const [at, id, input] of plans) if (second === at) live = applyResidentPlan(live, project, id, input).state
      if (second === 60) live = tellResident(live, project, 'xia', { text: '下午三點廣場有市集', sceneId: 'town-square', at: 900 }).state
      if (second === 130) live = applyResidentDecision(live, project, 'mu', { thought: '想去廣場畫市集', stop: { sceneId: 'town-square', activity: 'visiting', action: '畫市集', minutes: 40 } }).state
      live = tickTownSimulation(live, project, 1)
    }
    let replay = createTownSimulation(project, { seed: 9 })
    const log = [...live.decisionLog]
    for (let second = 0; second < 240; second += 1) {
      while (log.length && log[0].time === replay.timeMinutes) {
        const entry = log.shift()!
        replay = replayDecision(replay, project, entry)
      }
      replay = tickTownSimulation(replay, project, 1)
    }
    expect(live.decisionLog.map(({ kind }) => kind)).toEqual(['plan', 'whisper', 'plan', 'decision'])
    expect(replay).toEqual(live)
  })
})

describe('上班時間', () => {
  const definition = (id: string) => [...residentDefinitions, ...newcomerDefinitions, ...serviceDefinitions].find((entry) => entry.id === id)!
  const shops: Record<string, string> = { lin: 'cafe-interior', yu: 'florist-interior', chen: 'market-interior', an: 'library-interior' }

  it('有店要顧的人才有上班時間：九點到五點，剛搬來那天不算', () => {
    expect(shopsOf(definition('lin'))).toEqual(['cafe-interior'])
    expect(shopsOf(definition('zheng'))).toEqual(['police-station'])
    // 在家畫畫的、在街上擺攤的、沒有固定工作的：沒有店要顧。
    for (const id of ['mu', 'xia', 'kui', 'le']) expect(shopsOf(definition(id)), id).toEqual([])
    const awake = { phase: 'day' as const }
    expect(onShift(awake, definition('lin'), 9 * 60)).toBe(true)
    expect(onShift(awake, definition('lin'), 16 * 60 + 59)).toBe(true)
    expect(onShift(awake, definition('lin'), 8 * 60 + 59)).toBe(false)
    expect(onShift(awake, definition('lin'), 1440 + 17 * 60)).toBe(false)
    expect(onShift(awake, definition('mu'), 10 * 60)).toBe(false)
    expect(onShift({ phase: 'night' }, definition('lin'), 10 * 60)).toBe(false)
    // 麵包師傅阿柏第 1 天早上十點搬來：那天整理新家，隔天才上班。
    expect(onShift({ ...awake, arrivedAt: 10 * 60 }, definition('bo'), 11 * 60)).toBe(false)
    expect(onShift({ ...awake, arrivedAt: 10 * 60 }, definition('bo'), 1440 + 11 * 60)).toBe(true)
    // 上班時輪著做自己的工作：警察在局裡寫報告、上街巡邏、整理失物招領。
    expect([0, 1, 2, 3, 4].map((index) => shiftWorkStop(definition('zheng'), index)!.action)).toEqual(['在值勤台寫報告', '騎腳踏車沿街巡邏', '整理失物招領', '到市集街巡邏', '在值勤台寫報告'])
    expect(shiftWorkStop(definition('xia'), 0)).toBeNull()
  })

  it('店員九點到五點待在店裡：不照作息到處逛、不臨時起意出門，只有吃午餐會離開；下班後才出門', () => {
    let state = createTownSimulation(project, { seed: 3 })
    const away: string[] = []
    const lunch = new Set<string>()
    const afterWork = new Set<string>()
    const baristaPlaces = new Set<string | null>()
    while (state.timeMinutes < 21 * 60) {
      state = tickTownSimulation(state, project, 1)
      const clock = state.timeMinutes % 1440
      for (const [id, shop] of Object.entries(shops)) {
        const resident = find(state, id)
        if (resident.interaction) continue
        const eating = /吃|煮|餐/.test(`${resident.impulse?.action ?? ''}${resident.currentAction}`)
        if (clock >= 9 * 60 && clock < 17 * 60) {
          if (id === 'lin') baristaPlaces.add(groundFloorOf(resident.targetSceneId ?? ''))
          if (eating) lunch.add(id)
          else if (groundFloorOf(resident.targetSceneId ?? '') !== shop) away.push(`${Math.floor(clock / 60)}:${Math.floor(clock % 60)} ${resident.name} ${resident.currentAction}`)
        } else if (clock >= 17 * 60 && groundFloorOf(resident.targetSceneId ?? '') !== shop) afterWork.add(id)
      }
    }
    expect(away).toEqual([])
    expect([...lunch].sort()).toEqual(Object.keys(shops).sort())
    expect([...afterWork].sort()).toEqual(Object.keys(shops).sort())
    // 咖啡師的午餐就在自己店裡吃：中午客人最多的時候，咖啡館不會沒人顧。
    expect([...baristaPlaces]).toEqual(['cafe-interior'])
  })

  it('AI 排的行程在上班時間排了別的事也不去，留在店裡工作；下班後照行程走', () => {
    const errands: PlanInput = { day: 0, thought: '', stops: [
      { sceneId: 'market-interior', activity: 'visiting', action: '買牛奶', minutes: 20 },
      { sceneId: 'library-interior', activity: 'visiting', action: '讀詩集', minutes: 30 },
      { sceneId: 'cafe-interior', activity: 'working', action: '沖泡咖啡', minutes: 30 },
    ] }
    let state = applyResidentPlan(createTownSimulation(project, { interactions: false, startTimeMinutes: 9 * 60 + 30 }), project, 'lin', errands).state
    const seen = new Set<string>()
    while (state.timeMinutes < 11 * 60 + 20) {
      state = tickTownSimulation(state, project, 1)
      seen.add(find(state, 'lin').targetSceneId ?? '')
    }
    expect([...seen]).toEqual(['cafe-interior'])
    expect(find(state, 'lin')).toMatchObject({ sceneId: 'cafe-interior', activity: 'working' })
    // 同一份行程，下班後就會去買牛奶。
    state = applyResidentPlan(createTownSimulation(project, { interactions: false, startTimeMinutes: 17 * 60 + 5 }), project, 'lin', errands).state
    state = tickUntil(state, (current) => find(current, 'lin').currentAction === '買牛奶')
    expect(find(state, 'lin').sceneId).toBe('market-interior')
  })

  it('排行程時告訴 AI 上班時間；沒有店要顧的人不提', () => {
    const request: PlanRequest = {
      resident: { id: 'lin', name: '小霖', persona: '咖啡師', work: '在咖啡館沖咖啡' }, places: [{ id: 'cafe-interior', name: '小麥咖啡館', use: '喝咖啡' }, { id: 'town-square', name: '廣場', use: '散步' }],
      others: [], lifeDay: 1, forToday: true, time: '07:10', reflections: [], goals: [], memories: [], usual: [], news: [],
    }
    expect(buildPlanPrompt({ ...request, shift: '小麥咖啡館' })).toContain('上班時間是早上 9 點到下午 5 點，這段時間要待在小麥咖啡館工作')
    expect(buildPlanPrompt(request)).not.toContain('上班時間')
  })
})
