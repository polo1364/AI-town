import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { activeIncidents, townSituation } from './incidents'
import { createTownSimulation, tickTownSimulation } from './townSimulation'

const project = createTownProject('incident-test')

describe('town incidents', () => {
  it('keeps police and firefighters out of the plain town', () => {
    const plain = createTownSimulation(project, { seed: 2 })
    expect(plain.residents.some(({ id }) => id === 'zheng' || id === 'yong')).toBe(false)
    expect(plain.incidents).toBeUndefined()
  })

  it('starts the police officer and firefighter at their stations', () => {
    const state = createTownSimulation(project, { seed: 2, incidents: true })
    expect(state.residents.find(({ id }) => id === 'zheng')).toMatchObject({ sceneId: 'police-station', homeSceneId: 'police-station', role: 'police' })
    expect(state.residents.find(({ id }) => id === 'yong')).toMatchObject({ sceneId: 'fire-station', homeSceneId: 'fire-station', role: 'firefighter' })
  })

  it('reports bad things, sends the right person, and they sort it out', () => {
    let state = createTownSimulation(project, { seed: 4, incidents: true, weather: true, newcomers: true })
    for (let minute = 0; minute < 1440 * 5; minute += 30) state = tickTownSimulation(state, project, 15)
    const incidents = state.incidents ?? []
    expect(incidents.length).toBeGreaterThanOrEqual(2)
    for (const incident of incidents) {
      expect(incident.responderId).toBe(incident.kind === 'fire' || incident.kind === 'fallen-tree' ? 'yong' : incident.kind === 'injury' ? expect.stringMatching(/^(sen|yong)$/) : 'zheng')
    }
    const resolved = incidents.filter(({ status }) => status === 'resolved')
    expect(resolved.length).toBeGreaterThanOrEqual(incidents.length - 1)
    expect(activeIncidents(state).length).toBeLessThanOrEqual(1)
    const journal = state.journal.filter(({ kind }) => kind === 'incident').map(({ text }) => text)
    expect(journal.some((text) => text.includes('趕到了'))).toBe(true)
    expect(journal.some((text) => text.startsWith('✅'))).toBe(true)
    expect(Object.values(state.incidentsHandled ?? {}).reduce((sum, count) => sum + count, 0)).toBeGreaterThan(0)
  }, 60000)

  it('sums up the weather and the incident being handled for the AI', () => {
    expect(townSituation(createTownSimulation(project, { seed: 2 }))).toEqual({})
    const state = createTownSimulation(project, { seed: 2, weather: true, incidents: true })
    expect(townSituation({ ...state, weather: 'drizzle' })).toEqual({ weather: '外面下著小雨' })
    const incident = { id: 1, kind: 'fire' as const, sceneId: 'cafe', victimIds: [], responderId: 'yong', reportedAt: 0, status: 'handling' as const, title: '咖啡館的廚房冒出濃煙', stop: { sceneId: 'cafe', activity: 'visiting' as const, action: '滅火', preferredActions: [], durationMinutes: 30 } }
    expect(townSituation({ ...state, weather: 'sunny', incidents: [incident] })).toEqual({ weather: '天氣很好', alert: '咖啡館的廚房冒出濃煙（正在處理）' })
  })
})

describe('villains', () => {
  // 幾位居民挑了反派性格：會造謠、惡作劇、偷東西，被警察查出來後大家就不太想理他。
  const villains = { lin: 'schemer', chen: 'twofaced', mu: 'trickster', xia: 'sticky', yu: 'saint', an: 'pushover' }

  it('spread rumors that hurt friendships, and the slandered resident gets angry', () => {
    let state = createTownSimulation(project, { seed: 11, personalities: villains })
    for (let minute = 0; minute < 1440 * 2; minute += 15) state = tickTownSimulation(state, project, 15)
    const schemes = state.journal.filter(({ kind }) => kind === 'scheme').map(({ text }) => text)
    expect(schemes.some((text) => /跟.+說.+的壞話/.test(text))).toBe(true)
    expect(Object.values(state.stats ?? {}).reduce((sum, stats) => sum + (stats.schemes ?? 0), 0)).toBeGreaterThan(0)
  }, 60000)

  it('commit mischief that the police trace back to them', () => {
    let state = createTownSimulation(project, { seed: 7, incidents: true, personalities: villains })
    for (let minute = 0; minute < 1440 * 6; minute += 30) state = tickTownSimulation(state, project, 15)
    const guilty = (state.incidents ?? []).filter(({ culpritId }) => culpritId)
    expect(guilty.length).toBeGreaterThan(0)
    for (const incident of guilty) expect(['schemer', 'twofaced', 'trickster', 'sticky']).toContain(villains[incident.culpritId as keyof typeof villains])
    expect(state.journal.some(({ kind, text }) => kind === 'incident' && /查(到|出)是/.test(text))).toBe(true)
  }, 60000)
})
