import { describe, expect, it } from 'vitest'

import { assets } from '../assets/manifest'
import type { MapObject, MapProject, MapScene } from '../domain/mapProject'
import { createTownProject } from '../domain/townProject'
import { buildWalkGrid } from '../preview/navigation'
import { createTownSimulation, residentDefinitions, tickTownSimulation, type ResidentState, type TownSimulationState } from './index'
import { shopsOf } from './plans'

it('starts residents on spaced walkable positions instead of overlapping in a pile', () => {
  const project = createTownProject()
  const residents = createTownSimulation(project).residents
  const grid = buildWalkGrid(project.scenes[0], assets)
  residents.forEach((resident, index) => {
    expect(grid.walkable[resident.position.y][resident.position.x]).toBe(true)
    residents.slice(0, index).forEach((other) => {
      expect(Math.abs(resident.position.x - other.position.x) + Math.abs(resident.position.y - other.position.y)).toBeGreaterThanOrEqual(4)
    })
  })
})

it.each([
  ['去鏡湖划船', '划船', ['lake-boat-rental', 'lake-boat-rental']],
  ['在廣場休息', '廣場休息', ['plaza-bench-west', 'plaza-bench-east']],
  ['去鏡湖釣魚', '釣魚', ['lake-pier', 'lake-rock-fishing']],
  ['在東區運動場跑步', '在東區運動場跑步', ['arts-sprint-159', 'arts-sprint-170']],
] as const)('滿位時等候，空出後再前往指定位置：%s', (action, word, spots) => {
  const project = createTownProject()
  const town = createTownSimulation(project, { interactions: false })
  town.residents = town.residents.slice(0, 3)
  for (const resident of town.residents) {
    resident.impulse = { sceneId: project.scenes[0].id, activity: 'visiting', action, preferredActions: [word], durationMinutes: 60 }
  }
  const next = tickTownSimulation(town, project, 1)
  const targets = (state: TownSimulationState) => state.residents.map(({ destination }) => destination?.kind === 'activity' ? destination.objectId : null)
  expect(targets(next)).toEqual([...spots, null])
  expect(next.residents[2].activity).toBe('waiting')
  const boats = (state: TownSimulationState) => state.residents.map(({ destination }) => destination?.kind === 'activity' ? destination.boatSlot : undefined)
  if (word === '划船') expect(boats(next)).toEqual([0, 1, undefined])
  next.residents.shift()
  const resumed = tickTownSimulation(next, project, 3)
  expect(targets(resumed)).toEqual([spots[1], spots[0]])
  if (word === '划船') expect(boats(resumed)).toEqual([1, 0])
})

function interaction(id: string, action: string): MapObject {
  return {
    id, assetId: 'simulation-test-marker', name: action, position: { x: 7, y: 5 },
    layerId: 'objects', visible: true, locked: false, collision: [], rotation: 0,
    interaction: { action, standAt: { x: 7, y: 5 }, facing: 'up' },
  }
}

function fixtureTown(): MapProject {
  const outdoor: MapScene = {
    id: 'town-square', name: '廣場', kind: 'outdoor', width: 8, height: 6,
    tileLayers: [], objects: [interaction('bench', '欣賞噴泉')],
    spawnPoints: [{ id: 'start', position: { x: 1, y: 1 } }], portals: [],
  }
  const indoor = [
    ['home-river', '河畔小屋', '準備晚餐'], ['home-hill', '山丘小屋', '作畫'],
    ['cafe-interior', '咖啡館', '沖泡咖啡'], ['market-interior', '市集', '整理貨架'],
    ['library-interior', '圖書館', '閱讀'], ['florist-interior', '花店', '照顧花草'],
  ].map(([id, name, action], index): MapScene => {
    const position = { x: 2 + index * 2, y: 2 }
    outdoor.spawnPoints.push({ id: `${id}-outside`, position })
    outdoor.portals.push({ id: `${id}-door`, position, targetSceneId: id, targetSpawnId: 'entrance' })
    return {
      id, name, kind: 'indoor', width: 8, height: 6, tileLayers: [],
      objects: [interaction(`${id}-activity`, action), { ...interaction(`${id}-bed`, '睡覺'), position: { x: 4, y: 5 }, interaction: { action: '睡覺', standAt: { x: 4, y: 5 }, facing: 'left' } }],
      spawnPoints: [{ id: 'entrance', position: { x: 1, y: 1 } }],
      portals: [{ id: `${id}-exit`, position: { x: 1, y: 2 }, targetSceneId: outdoor.id, targetSpawnId: `${id}-outside` }],
    }
  })
  return { schemaVersion: 1, projectId: 'simulation-fixture', name: '測試小鎮', gridSize: 24, assetPackIds: [], scenes: [outdoor, ...indoor] }
}

function runUntil(state: TownSimulationState, project: MapProject, predicate: (state: TownSimulationState) => boolean, limit = 300) {
  for (let count = 0; count < limit; count += 1) {
    if (predicate(state)) return state
    state = tickTownSimulation(state, project, 1)
  }
  throw new Error('Resident did not reach the expected activity')
}

describe('autonomous town residents', () => {
  it('咖啡館兩張桌子各有一個位子，客人會分散到兩張桌子', () => {
    const project = createTownProject('cafe-tables')
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    // 每張桌子正前面有一張椅子，客人坐在椅子上（背對我們），咖啡和點心擺在頭的兩邊。
    const seats = cafe.objects.filter(({ id, interaction }) => /-seat-\d[ab]$/.test(id) && interaction)
    const tableOf = new Map(seats.map(({ id, interaction }) => [`${interaction!.standAt.x},${interaction!.standAt.y}`, id.slice(-1)]))
    expect(new Set(tableOf.values())).toEqual(new Set(['a', 'b']))
    expect(tableOf.size).toBe(2)
    let state = createTownSimulation(project, { seed: 7, minutesPerSecond: 1 })
    const minutes = new Map<string, number>()
    for (let minute = 0; minute < 1440 * 3; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      const seated = state.residents.filter(({ sceneId, activity }) => sceneId === cafe.id && activity !== 'walking').map(({ position }) => tableOf.get(`${position.x},${position.y}`)).filter(Boolean)
      for (const table of new Set(seated)) minutes.set(table!, (minutes.get(table!) ?? 0) + 1)
    }
    for (const table of ['a', 'b']) expect(minutes.get(table) ?? 0, table).toBeGreaterThan(30)
  })

  it('AI 把整句行程當成想做的事（「在小屋裡慢慢作畫」）：照句子裡的事去畫架，不是隨便坐扶手椅', () => {
    const project = createTownProject('whole-sentence')
    let state = createTownSimulation(project, { seed: 3, minutesPerSecond: 1 })
    state = { ...state, residents: state.residents.map((resident) => resident.id !== 'mu' ? resident : {
      ...resident, sceneId: 'home-hill', position: { x: 18, y: 22 }, destination: null, path: [], activity: 'waiting', retryAtMinutes: state.timeMinutes, plan: null,
      impulse: { sceneId: 'home-hill', activity: 'working', action: '在小屋裡慢慢作畫', preferredActions: ['在小屋裡慢慢作畫', '休息'], durationMinutes: 60, keepAction: true },
    }) }
    let easel = false
    for (let minute = 0; minute < 20 && !easel; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      const mu = state.residents.find(({ id }) => id === 'mu')!
      easel = mu.destination?.kind === 'activity' && mu.destination.objectId === 'home-hill-easel'
    }
    expect(easel).toBe(true)
  })

  it('到了午餐、晚餐時間還沒吃的人會去吃：回家煮或去咖啡館、麵包坊，不會整天沒吃飯', () => {
    for (const seed of [1, 3]) {
      const project = createTownProject('meals')
      let state = createTownSimulation(project, { seed, minutesPerSecond: 1, startTimeMinutes: 7 * 60 })
      const lunch = new Set<string>()
      const dinner = new Set<string>()
      for (let minute = 0; minute < 14 * 60; minute += 1) {
        state = tickTownSimulation(state, project, 1)
        const clock = state.timeMinutes % 1440
        for (const resident of state.residents) {
          if (resident.activity === 'walking' || resident.activity === 'waiting' || !/吃|餐|飯/.test(resident.currentAction)) continue
          if (clock >= 11 * 60 + 30 && clock < 15 * 60) lunch.add(resident.id)
          if (clock >= 17 * 60 + 30 && clock < 21 * 60) dinner.add(resident.id)
        }
      }
      // 吃飯以外臨時被事件叫走的人可能少吃一餐，其他人都吃了。
      expect(lunch.size, `seed ${seed} 午餐`).toBeGreaterThanOrEqual(state.residents.length - 1)
      expect(dinner.size, `seed ${seed} 晚餐`).toBeGreaterThanOrEqual(state.residents.length - 1)
    }
  }, 60000)

  it('AI 把煮晚餐排了兩小時、八點多才開始煮：煮四十分鐘左右就好，坐下來吃，過了九點也吃完才去做晚上的事', () => {
    const project = createTownProject('late-dinner')
    let state = createTownSimulation(project, { seed: 3, minutesPerSecond: 1, startTimeMinutes: 20 * 60 + 10 })
    state = { ...state, residents: state.residents.map((resident) => resident.id !== 'lin' ? resident : {
      ...resident, sceneId: 'home-river', position: { x: 12, y: 20 }, destination: null, path: [], activity: 'waiting', retryAtMinutes: state.timeMinutes, plan: null,
      impulse: { sceneId: 'home-river', activity: 'resting', action: '煮晚餐早點休息', preferredActions: ['準備晚餐'], durationMinutes: 120, keepAction: true },
    }) }
    let cookedUntil = 0
    const afterNine: string[] = []
    for (let minute = 0; minute < 90; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      const lin = state.residents.find(({ id }) => id === 'lin')!
      if (lin.destination?.kind === 'activity' && lin.destination.objectId === 'home-river-kitchen' && lin.activity !== 'walking') cookedUntil = state.timeMinutes
      if (state.timeMinutes > 21 * 60 && lin.activity !== 'walking' && lin.activity !== 'waiting') {
        afterNine.push(`${lin.currentAction}@${lin.destination?.kind === 'activity' ? lin.destination.objectId : ''}`)
      }
    }
    // 沒有煮到兩小時：五十分鐘內就離開廚房。
    expect(cookedUntil).toBeGreaterThan(0)
    expect(cookedUntil).toBeLessThanOrEqual(20 * 60 + 10 + 50)
    // 九點過後沒有直接去睡：先坐到餐桌前把晚餐吃完（二十分鐘以上），才去做晚上的事。
    expect(afterNine[0]).toBe('吃晚餐@home-river-chair-front')
    expect(afterNine.filter((seen) => seen === '吃晚餐@home-river-chair-front').length).toBeGreaterThanOrEqual(20)
  })

  it('在家煮好晚餐就坐到餐桌前吃，吃完再照原本的安排走', () => {
    const project = createTownProject('dinner')
    let state = createTownSimulation(project, { seed: 3, minutesPerSecond: 1, startTimeMinutes: 18 * 60 })
    state = { ...state, residents: state.residents.map((resident) => resident.id !== 'lin' ? resident : {
      ...resident, sceneId: 'home-river', position: { x: 12, y: 20 }, destination: null, path: [], activity: 'waiting', retryAtMinutes: state.timeMinutes, plan: null,
      impulse: { sceneId: 'home-river', activity: 'resting', action: '準備晚餐', preferredActions: ['準備晚餐'], durationMinutes: 15, keepAction: true },
    }) }
    const seen: string[] = []
    let eating: ResidentState | undefined
    for (let minute = 0; minute < 60 && !eating; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      const lin = state.residents.find(({ id }) => id === 'lin')!
      if (lin.activity !== 'walking' && lin.activity !== 'waiting') seen.push(lin.currentAction)
      if (lin.currentAction === '吃晚餐' && lin.activity !== 'walking') eating = lin
    }
    expect(seen).toContain('準備晚餐')
    expect(eating?.destination).toMatchObject({ kind: 'activity', objectId: 'home-river-chair-front' })
    for (let minute = 0; minute < 40; minute += 1) state = tickTownSimulation(state, project, 1)
    expect(state.residents.find(({ id }) => id === 'lin')!.currentAction).not.toBe('吃晚餐')
  })

  it('存檔裡站在現在不能站的地方（例如吧台上）：走到最近能站的地方繼續過日子', () => {
    const project = createTownProject('blocked-spot')
    const state = createTownSimulation(project, { seed: 7, minutesPerSecond: 1 })
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    const grid = buildWalkGrid(cafe, assets)
    const counterTop = { x: 10, y: 10 }
    expect(grid.walkable[counterTop.y][counterTop.x]).toBe(false)
    const lin = state.residents.find(({ id }) => id === 'lin')!
    Object.assign(lin, { sceneId: cafe.id, position: { ...counterTop }, destination: null, path: [], activity: 'working', activityUntil: state.timeMinutes, interaction: null })
    let next = tickTownSimulation(state, project, 1)
    const moved = next.residents.find(({ id }) => id === 'lin')!
    expect(grid.walkable[moved.position.y][moved.position.x]).toBe(true)
    for (let minute = 0; minute < 30; minute += 1) next = tickTownSimulation(next, project, 1)
    expect(next.residents.find(({ id }) => id === 'lin')!.currentAction).not.toContain('等待道路恢復')
  })

  it('住在一起的人不會擠在同一張床上：一個睡床，其他人睡沙發或別處', () => {
    const project = createTownProject('shared-bed')
    let state = createTownSimulation(project, { seed: 7, minutesPerSecond: 1 })
    const beds = new Map(project.scenes.flatMap((scene) => scene.objects.filter((object) => object.assetId === 'town-bed' && object.interaction).map((object) => [`${scene.id}:${object.interaction!.standAt.x},${object.interaction!.standAt.y}`, object.id])))
    let checked = 0
    for (let minute = 0; minute < 1440 * 2; minute += 1) {
      state = tickTownSimulation(state, project, 1)
      if (minute % 30) continue
      const sleepers = new Map<string, string[]>()
      for (const resident of state.residents) {
        const key = `${resident.sceneId}:${resident.position.x},${resident.position.y}`
        if (resident.activity !== 'walking' && beds.has(key)) sleepers.set(key, [...sleepers.get(key) ?? [], resident.id])
      }
      for (const [bed, ids] of sleepers) expect(ids, `${bed} 第 ${minute} 分`).toHaveLength(1)
      checked += sleepers.size
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('starts at 08:00 with seven distinct residents (six plus the mayor) and independently chosen places and activities', () => {
    const project = fixtureTown()
    const initial = createTownSimulation(project)
    expect(initial.timeMinutes).toBe(480)
    expect(initial.minutesPerSecond).toBe(2)
    expect(initial.residents.map(({ id }) => id)).toEqual(['lin', 'yu', 'chen', 'an', 'mu', 'xia', 'mayor'])
    expect(new Set(initial.residents.map(({ position }) => `${position.x},${position.y}`)).size).toBe(7)
    const state = tickTownSimulation(initial, project, 30)
    expect(new Set(state.residents.map(({ targetSceneId }) => targetSceneId)).size).toBeGreaterThan(3)
    expect(state.residents.find(({ id }) => id === 'lin')).toMatchObject({ sceneId: 'cafe-interior', activity: 'working', currentAction: '沖泡咖啡' })
    expect(state.residents.find(({ id }) => id === 'yu')).toMatchObject({ sceneId: 'florist-interior', activity: 'working', currentAction: '照顧花草' })
    expect(state.residents.find(({ id }) => id === 'mu')).toMatchObject({ sceneId: 'home-hill', activity: 'working', currentAction: '作畫' })
  })

  it('finishes an activity, exits through the outdoor portal and enters the next workplace or home', () => {
    const project = fixtureTown()
    // 檢查的是固定作息的順序；關掉隨機互動，免得臨時起意插進別的行程。
    let state = createTownSimulation(project, { interactions: false })
    const scenes: string[] = []
    const actions = new Set<string>()
    for (let index = 0; index < 180; index += 1) {
      state = tickTownSimulation(state, project, 0.5)
      // 看在家畫畫的小沐：店員九點到五點待在店裡，不會照作息到處走。
      const mu = state.residents.find(({ id }) => id === 'mu')!
      if (scenes.at(-1) !== mu.sceneId) scenes.push(mu.sceneId)
      if (mu.activity !== 'walking' && mu.activity !== 'waiting') actions.add(mu.currentAction)
    }
    expect(scenes.slice(0, 4)).toEqual(['town-square', 'home-hill', 'town-square', 'florist-interior'])
    expect(actions.has('作畫')).toBe(true)
    expect(actions.has('照顧花草')).toBe(true)
  })

  it('only walks adjacent free half-grid cells and changes scenes at a portal and its named spawn', () => {
    const project = fixtureTown()
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    cafe.objects.push({ ...interaction('barrier', 'wall'), interaction: null, position: { x: 3, y: 0 }, collision: [{ x: 0, y: 0, width: 1, height: 4 }] })
    let state = createTownSimulation(project)
    const gridByScene = new Map(project.scenes.map((scene) => [scene.id, buildWalkGrid(scene, assets)]))
    for (let index = 0; index < 1000; index += 1) {
      const previous = state
      state = tickTownSimulation(state, project, 0.125)
      state.residents.forEach((resident, residentIndex) => {
        const before = previous.residents[residentIndex]
        expect(gridByScene.get(resident.sceneId)!.walkable[resident.position.y][resident.position.x]).toBe(true)
        if (resident.sceneId === before.sceneId) {
          expect(Math.abs(resident.position.x - before.position.x) + Math.abs(resident.position.y - before.position.y)).toBeLessThanOrEqual(1)
        } else {
          const source = project.scenes.find(({ id }) => id === before.sceneId)!
          const portal = source.portals.find((candidate) => candidate.targetSceneId === resident.sceneId)!
          const target = project.scenes.find(({ id }) => id === resident.sceneId)!
          expect(resident.position).toEqual(target.spawnPoints.find(({ id }) => id === portal.targetSpawnId)!.position)
          expect(Math.abs(before.position.x - portal.position.x) + Math.abs(before.position.y - portal.position.y)).toBeLessThanOrEqual(1)
        }
      })
    }
  })

  it('is deterministic across repeated runs and frame sizes without modifying project or input state', () => {
    const project = fixtureTown()
    const originalProject = structuredClone(project)
    const state = createTownSimulation(project)
    const originalState = structuredClone(state)
    const singleTick = tickTownSimulation(state, project, 60)
    let smallTicks = state
    for (let index = 0; index < 600; index += 1) smallTicks = tickTownSimulation(smallTicks, project, 0.1)
    expect(smallTicks).toEqual(singleTick)
    expect(tickTownSimulation(createTownSimulation(project), project, 60)).toEqual(singleTick)
    expect(project).toEqual(originalProject)
    expect(state).toEqual(originalState)
  })

  it('pauses all state at zero delta and supports an explicit clock rate', () => {
    const project = fixtureTown()
    const state = createTownSimulation(project)
    expect(tickTownSimulation(state, project, 0)).toBe(state)
    expect(tickTownSimulation(state, project, -1)).toBe(state)
    expect(tickTownSimulation(state, project, Number.NaN)).toBe(state)
    expect(tickTownSimulation(createTownSimulation(project, { minutesPerSecond: 4 }), project, 30)).toMatchObject({ timeMinutes: 600 })
  })

  it('safely waits for broken, blocked or deleted portal destinations instead of teleporting', () => {
    for (const mode of ['missing-spawn', 'blocked-spawn', 'missing-scene'] as const) {
      const project = fixtureTown()
      const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
      if (mode === 'missing-spawn') cafe.spawnPoints = []
      if (mode === 'blocked-spawn') cafe.objects.push({ ...interaction('blocked-entrance', ''), interaction: null, position: { x: 1, y: 1 }, collision: [{ x: 0, y: 0, width: 1, height: 1 }] })
      if (mode === 'missing-scene') project.scenes = project.scenes.filter(({ id }) => id !== cafe.id)
      // 不讓路上碰到的人停下來聊天，只看找不到門時會不會停在原地等。
      const state = tickTownSimulation(createTownSimulation(project, { interactions: false }), project, 30)
      expect(state.residents[0]).toMatchObject({ sceneId: 'town-square', activity: 'waiting', path: [] })
    }
  })

  it('stops a cached route after an editor changes collision and resumes after the road reopens', () => {
    const project = fixtureTown()
    let state = tickTownSimulation(createTownSimulation(project), project, 0.125)
    const next = state.residents[0].path[0]
    expect(next).toBeDefined()
    const blocked = structuredClone(project)
    blocked.scenes[0].objects.push({ ...interaction('new-wall', ''), interaction: null, position: next, collision: [{ x: 0, y: 0, width: 1, height: 1 }] })
    const before = { ...state.residents[0].position }
    state = tickTownSimulation(state, blocked, 0.125)
    expect(state.residents[0]).toMatchObject({ position: before, activity: 'waiting', path: [] })
    state = runUntil(state, project, (value) => value.residents[0].activity === 'working')
    expect(state.residents[0].sceneId).toBe('cafe-interior')
  })

  it('falls back to a reachable center when interactions are removed, and goes home to sleep at night', () => {
    const project = fixtureTown()
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    cafe.objects = []
    const day = runUntil(createTownSimulation(project), project, (value) => value.residents[0].activity === 'working')
    expect(day.residents[0]).toMatchObject({ currentAction: '沖泡咖啡', position: { x: cafe.width, y: cafe.height } })
    const night = tickTownSimulation(createTownSimulation(project, { startTimeMinutes: 1260 }), project, 30)
    night.residents.forEach((resident, index) => {
      // 測試用的小鎮沒有晨光大樓，住在大樓的鎮長就不檢查。
      if (!project.scenes.some(({ id }) => id === residentDefinitions[index].homeSceneId)) return
      expect(resident).toMatchObject({ sceneId: residentDefinitions[index].homeSceneId, activity: 'resting', currentAction: '睡覺' })
    })
  })

  it('stops an activity whose object was deleted and chooses a remaining reachable activity', () => {
    const project = fixtureTown()
    let state = runUntil(createTownSimulation(project), project, (value) => value.residents[0].activity === 'working')
    const changed = structuredClone(project)
    changed.scenes.find(({ id }) => id === 'cafe-interior')!.objects = [interaction('new-counter', '沖泡咖啡')]
    state = tickTownSimulation(state, changed, 0.125)
    expect(state.residents[0]).toMatchObject({ activity: 'waiting', destination: null, currentAction: '目的地已改動，重新規劃路線' })
    state = runUntil(state, changed, (value) => value.residents[0].activity === 'working')
    expect(state.residents[0].destination).toMatchObject({ objectId: 'new-counter' })
  })

  it('uses the nearest reachable side of the center instead of crossing a solid room divider', () => {
    const project = fixtureTown()
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    cafe.objects = [{ ...interaction('divider', ''), interaction: null, position: { x: 4, y: 0 }, collision: [{ x: 0, y: 0, width: 1, height: 12 }] }]
    const state = runUntil(createTownSimulation(project), project, (value) => value.residents[0].activity === 'working')
    expect(state.residents[0].position).toEqual({ x: 3, y: 6 })
  })

  it('returns home when the clock reaches night and starts a new workday at 07:00', () => {
    const project = fixtureTown()
    // 本測試只檢查固定作息的日夜切換；同住的居民早上會隨機閒聊，故關閉隨機互動。
    let state = tickTownSimulation(createTownSimulation(project, { startTimeMinutes: 1259, interactions: false }), project, 30)
    expect(state.residents[0]).toMatchObject({ phase: 'night', targetSceneId: 'home-river', activity: 'resting' })
    // Route planning now starts a fresh stride instead of charging half a step
    // retroactively; include its fixed 0.125-second planning step after the door.
    state = tickTownSimulation({ ...state, timeMinutes: 1859 }, project, 2.125)
    expect(state.residents[0]).toMatchObject({ phase: 'day', targetSceneId: 'cafe-interior', activity: 'walking', routineIndex: 0 })
  })

  it('completes real activities and visits several places in the furnished town', () => {
    const project = createTownProject()
    let state = createTownSimulation(project)
    const visited = new Map(residentDefinitions.map(({ id }) => [id, new Set<string>()]))
    const actions = new Map(residentDefinitions.map(({ id }) => [id, new Set<string>()]))
    // 08:00 到 15:00（中間會花半小時到一小時吃午餐）。
    for (let index = 0; index < 210; index += 1) {
      state = tickTownSimulation(state, project, 1)
      state.residents.forEach((resident) => {
        visited.get(resident.id)!.add(resident.sceneId)
        if (resident.activity !== 'walking' && resident.activity !== 'waiting') actions.get(resident.id)!.add(resident.currentAction)
      })
    }
    for (const definition of residentDefinitions) {
      const { id } = definition
      // 有店要顧的人九點起待在店裡（午餐也在店裡吃），去的地方比較少。
      expect(visited.get(id)!.size, `${id} visits`).toBeGreaterThanOrEqual(shopsOf(definition).length ? 2 : 3)
      expect(actions.get(id)!.size, `${id} activities`).toBeGreaterThanOrEqual(2)
    }
    expect(actions.get('mu')!.has('作畫')).toBe(true)
    expect(actions.get('lin')!.has('沖泡咖啡')).toBe(true)
  })
})
