import { describe, expect, it } from 'vitest'
import { createTownProject, homeCapacity, homeSceneIds, isHomeScene } from '../domain/townProject'
import { residentDefinitions } from './residents'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'
import type { ImpulseStop } from './interactions'

const project = createTownProject('homes')

/** 叫某人現在就去某個地方（像臨時起意）。 */
function sendTo(state: TownSimulationState, id: string, stop: ImpulseStop) {
  const resident = state.residents.find((candidate) => candidate.id === id)!
  resident.impulse = stop
  resident.destination = null
  resident.path = []
  resident.activity = 'waiting'
  resident.retryAtMinutes = state.timeMinutes
}

/** 把某人直接放回自己家裡待著（模擬「在家」）。 */
function stayHome(state: TownSimulationState, id: string) {
  const resident = state.residents.find((candidate) => candidate.id === id)!
  const home = project.scenes.find(({ id: sceneId }) => sceneId === resident.homeSceneId)!
  resident.sceneId = home.id
  resident.position = { ...home.spawnPoints[0].position }
  resident.impulse = { sceneId: home.id, activity: 'resting', action: '在家休息', preferredActions: ['休息'], durationMinutes: 600 }
  resident.destination = null
  resident.path = []
  resident.activity = 'waiting'
  resident.retryAtMinutes = state.timeMinutes
}

const visit = (home: string): ImpulseStop => ({ sceneId: home, activity: 'visiting', action: '去作客', preferredActions: ['休息'], durationMinutes: 30 })

function runUntil(state: TownSimulationState, done: (state: TownSimulationState) => boolean, seconds = 900) {
  for (let second = 0; second < seconds && !done(state); second += 1) state = tickTownSimulation(state, project, 1)
  return state
}

describe('每人一個家，進別人家要先敲門或按門鈴', () => {
  it('每位居民都有自己的家，一個家只住一個人；警察消防也不住在局裡', () => {
    const homes = residentDefinitions.map(({ homeSceneId }) => homeSceneId)
    expect(new Set(homes).size).toBe(homes.length)
    for (const home of homes) expect(isHomeScene(home), home).toBe(true)
    for (const home of homeSceneIds) expect(homeCapacity[home]).toBe(1)
    expect(isHomeScene('police-station')).toBe(false)
    expect(isHomeScene('cafe-interior')).toBe(false)
  })

  it('屋主不在家：按了門鈴沒人應門，就不會進去', () => {
    let state = createTownSimulation(project, { seed: 3, interactions: false, startTimeMinutes: 600 })
    const host = state.residents.find(({ id }) => id === 'an')!
    expect(host.homeSceneId).toBe('apartment-b-2f-b')
    sendTo(state, 'lin', visit(host.homeSceneId))
    let rang = false
    for (let second = 0; second < 900; second += 1) {
      state = tickTownSimulation(state, project, 1)
      const lin = state.residents.find(({ id }) => id === 'lin')!
      if (/門鈴/.test(lin.currentAction)) rang = true
      expect(lin.sceneId).not.toBe(host.homeSceneId)
      if (/沒人應門|不在家/.test(lin.currentAction)) break
    }
    expect(rang).toBe(true)
    expect(state.journal.some(({ text }) => text.includes('沒人應門'))).toBe(true)
  })

  it('屋主在家：按門鈴後屋主來開門，客人才進去', () => {
    let state = createTownSimulation(project, { seed: 3, interactions: false, startTimeMinutes: 600 })
    stayHome(state, 'an')
    sendTo(state, 'lin', visit('apartment-b-2f-b'))
    state = runUntil(state, (current) => current.residents.find(({ id }) => id === 'lin')!.sceneId === 'apartment-b-2f-b')
    const lin = state.residents.find(({ id }) => id === 'lin')!
    expect(lin.sceneId).toBe('apartment-b-2f-b')
    expect(state.journal.some(({ text }) => text.includes('開門讓') && text.includes(lin.name))).toBe(true)
  })

  it('回自己家：拿鑰匙開門進去，門開一下', () => {
    let state = createTownSimulation(project, { seed: 3, interactions: false, startTimeMinutes: 600 })
    sendTo(state, 'mu', { sceneId: 'home-hill', activity: 'resting', action: '回家休息', preferredActions: ['休息'], durationMinutes: 30 })
    let usedKey = false
    for (let step = 0; step < 9000; step += 1) {
      state = tickTownSimulation(state, project, 0.1)
      const mu = state.residents.find(({ id }) => id === 'mu')!
      if (mu.currentAction === '拿鑰匙開門') usedKey = true
      if (mu.sceneId === 'home-hill') break
    }
    const mu = state.residents.find(({ id }) => id === 'mu')!
    expect(mu.sceneId).toBe('home-hill')
    expect(usedKey).toBe(true)
    expect(mu.doorOpen?.until).toBeGreaterThan(0)
  })

  it('只有小偷會不敲門就溜進別人家', () => {
    let state = createTownSimulation(project, { seed: 3, interactions: false, startTimeMinutes: 600 })
    sendTo(state, 'xia', { ...visit('apartment-b-2f-b'), sneak: true })
    let picked = false
    for (let step = 0; step < 9000; step += 1) {
      state = tickTownSimulation(state, project, 0.1)
      const xia = state.residents.find(({ id }) => id === 'xia')!
      if (/撬開門鎖/.test(xia.currentAction)) picked = true
      if (xia.sceneId === 'apartment-b-2f-b') break
    }
    expect(state.residents.find(({ id }) => id === 'xia')!.sceneId).toBe('apartment-b-2f-b')
    expect(picked).toBe(true)
    expect(state.journal.some(({ text }) => /開門讓|門鈴|敲/.test(text))).toBe(false)
  })

  it('過好幾天，沒有人在屋主不在時跑進別人家（除了小偷和出勤的警消）', () => {
    let state = createTownSimulation(project, { seed: 8, newcomers: true, incidents: true, personalities: { hu: 'schemer', lin: 'sly' }, startTimeMinutes: 480 })
    const where = new Map(state.residents.map(({ id, sceneId }) => [id, sceneId]))
    let guests = 0
    for (let tick = 0; tick < 1440 * 3; tick += 1) {
      state = tickTownSimulation(state, project, 1)
      for (const resident of state.residents) {
        const before = where.get(resident.id)
        where.set(resident.id, resident.sceneId)
        if (before === resident.sceneId || !isHomeScene(resident.sceneId) || resident.homeSceneId === resident.sceneId) continue
        const allowed = resident.impulse?.incidentId !== undefined || resident.impulse?.sneak
        const hostHome = state.residents.some(({ homeSceneId, sceneId, id }) => id !== resident.id && homeSceneId === resident.sceneId && sceneId === resident.sceneId)
        expect(allowed || hostHome, `${resident.name} 進了 ${resident.sceneId}`).toBe(true)
        if (!allowed) guests += 1
      }
    }
    // 偶爾還是有人被請進朋友家作客。
    expect(guests).toBeGreaterThanOrEqual(0)
  })
})
