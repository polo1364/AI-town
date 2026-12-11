import { describe, expect, it, vi } from 'vitest'
import { buildPlanPrompt, buildReflectPrompt, buildThinkPrompt, type PlanRequest, type ThinkRequest } from '../../server/townMind.ts'
import { buildTalkPrompt, talkRequestSchema, type TalkRequest } from '../../server/townTalk.ts'
import { createTownProject } from '../domain/townProject'
import { loadSetup, saveSetup, defaultSetup } from '../town/gameSetup'
import { ResidentMinds, type MindActions } from '../town/residentMinds'
import { townSituation } from './incidents'
import { allResidentDefinitions, MAYOR_ID } from './residents'
import { themeOutcome, townMetrics } from './endings'
import { NEUTRAL_TRAITS } from './personalities'
import { CUSTOM_THEME_ID, isThemeChoice, STORM_DAY, THEME_GROUPS, THEME_PRESETS, THEME_RULES, themedWeather, themeThoughtsFor, townThemeFor } from './themes'
import { quarrelChance } from './interactions'
import { thoughtCandidates } from './thoughts'
import { boardPosts, createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'

const project = createTownProject('theme-test')

describe('這場的主題', () => {
  it('預設主題給每位居民一個小目標：有身分的照身分，其他人輪流用通用的', () => {
    const theme = townThemeFor({ id: 'festival' }, allResidentDefinitions)!
    expect(theme.name).toBe('籌備小鎮祭典')
    expect(theme.goals.lin).toBe('祭典那天推出特製飲料')
    expect(theme.goals.le).toBe('練一首祭典上要唱的歌')
    expect(Object.keys(theme.goals)).toHaveLength(allResidentDefinitions.length)
    for (const preset of THEME_PRESETS) {
      const each = townThemeFor({ id: preset.id }, allResidentDefinitions)!
      expect([...each.notice].length).toBeLessThanOrEqual(40)
      expect(Object.values(each.goals).every((goal) => goal.length > 0 && [...goal].length <= 40)).toBe(true)
    }
  })

  it('預設主題夠多，每個都有規則、話題、內心話和分組', () => {
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(64)
    expect(new Set(THEME_PRESETS.map(({ id }) => id)).size).toBe(THEME_PRESETS.length)
    const grouped = THEME_GROUPS.flatMap(({ ids }) => ids)
    expect([...grouped].sort()).toEqual(THEME_PRESETS.map(({ id }) => id).sort())
    const scenes = new Set(['outdoor', ...project.scenes.map(({ id }) => id)])
    for (const preset of THEME_PRESETS) {
      const rules = THEME_RULES[preset.id]
      expect(rules, preset.id).toBeDefined()
      expect(rules.topics?.length ?? 0, preset.id).toBeGreaterThanOrEqual(3)
      expect(rules.thoughts?.length ?? 0, preset.id).toBeGreaterThanOrEqual(4)
      expect(scenes.has(rules.errand!.sceneId), preset.id).toBe(true)
      expect(preset.generic.length, preset.id).toBeGreaterThanOrEqual(3)
      expect(townThemeFor({ id: preset.id }, allResidentDefinitions)!.prompt.length).toBeLessThanOrEqual(120)
    }
  })

  it('自己寫的主題會整理過；空白的、不認得的都不算', () => {
    const theme = townThemeFor({ id: CUSTOM_THEME_ID, text: '  大家都想「學做菜」\n' }, allResidentDefinitions)!
    expect(theme.name).toBe('大家都想 學做菜')
    expect(theme.notice).toBe('這陣子鎮上的大事：大家都想 學做菜')
    expect(theme.goals.lin).toContain('大家都想 學做菜')
    expect(townThemeFor({ id: CUSTOM_THEME_ID, text: '   ' }, allResidentDefinitions)).toBeNull()
    expect(townThemeFor({ id: 'nope' }, allResidentDefinitions)).toBeNull()
    expect(townThemeFor(null, allResidentDefinitions)).toBeNull()
    expect(isThemeChoice({ id: 'storm' })).toBe(true)
  })

  it('開場鎮長就拿著主題公告去布告欄貼', () => {
    const theme = townThemeFor({ id: 'shop' }, allResidentDefinitions)!
    let state = createTownSimulation(project, { seed: 5, theme })
    expect(state.theme?.id).toBe('shop')
    expect(state.pendingNotices.map(({ input }) => input.text)).toEqual([theme.notice])
    for (let second = 0; second < 300 && !boardPosts(state).length; second += 1) state = tickTownSimulation(state, project, 1)
    const [post] = boardPosts(state)
    expect(post.text).toBe(theme.notice)
    expect(post.by).toBe(MAYOR_ID)
    // 沒有主題就不貼。
    expect(createTownSimulation(project, { seed: 5 }).pendingNotices).toHaveLength(0)
  })

  it('主題跟著小鎮的情況一起交給 AI', () => {
    const theme = townThemeFor({ id: 'mystery' }, allResidentDefinitions)!
    const state = createTownSimulation(project, { seed: 5, theme })
    expect(townSituation(state).theme).toBe(theme.prompt)
    expect(townSituation(createTownSimulation(project, { seed: 5 })).theme).toBeUndefined()
  })

  it('排行程、內心話、聊天、睡前回想的提示都有主題', () => {
    const theme = '週末要在噴泉廣場辦一場小鎮祭典。'
    const plan: PlanRequest = {
      resident: { id: 'lin', name: '小霖', persona: '咖啡館店長', work: '' },
      places: [{ id: 'cafe-interior', name: '咖啡館', use: '喝咖啡' }, { id: 'town-square', name: '街上', use: '散步' }],
      others: [], lifeDay: 1, forToday: true, time: '08:00', reflections: [], goals: [], memories: [], usual: [], theme,
    }
    expect(buildPlanPrompt(plan)).toContain(`小鎮這陣子的大事：${theme}`)
    expect(buildPlanPrompt({ ...plan, theme: undefined })).not.toContain('小鎮這陣子的大事')
    const think: ThinkRequest = {
      resident: { id: 'lin', name: '小霖', persona: '咖啡館店長' }, others: [], lifeDay: 1, time: '08:00', doing: '', next: '',
      triggers: [], nearby: [], recentThoughts: [], news: [], goals: [], reflections: [], memories: [], theme,
    }
    expect(buildThinkPrompt(think)).toContain(`小鎮這陣子的大事：${theme}`)
    expect(buildReflectPrompt({ resident: think.resident, lifeDay: 1, memories: ['08:00 開店'], previous: [], goals: [], theme })).toContain(`小鎮這陣子的大事：${theme}`)
    const talk: TalkRequest = {
      speakers: [{ id: 'lin', name: '小霖', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
      place: '咖啡館', time: '10:00', topic: '閒聊', friendship: { value: 40, label: '熟識' }, recent: [], example: ['你好', '你好'], theme,
    }
    expect(talkRequestSchema.safeParse(talk).success).toBe(true)
    expect(buildTalkPrompt(talk)).toContain(`小鎮這陣子的大事：${theme}`)
  })

  it('新遊戲設定記得選了哪個主題，壞掉的就當沒選', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
    expect(loadSetup(storage).theme).toBeNull()
    saveSetup({ ...defaultSetup(), theme: { id: CUSTOM_THEME_ID, text: '大家都想學做菜' } }, storage)
    expect(loadSetup(storage).theme).toEqual({ id: CUSTOM_THEME_ID, text: '大家都想學做菜' })
    saveSetup({ ...defaultSetup(), theme: { id: 'nope' } }, storage)
    expect(loadSetup(storage).theme).toBeNull()
  })

  it('居民的腦一開場就把主題目標放在第一位，同一場只給一次', async () => {
    const theme = townThemeFor({ id: 'festival' }, allResidentDefinitions)!
    const simulation = createTownSimulation(project, { seed: 5, theme })
    const minds = new ResidentMinds({ fetch: vi.fn(async () => Response.json({ enabled: false })), now: () => 0, storage: null })
    minds.load('theme-town')
    const actions: MindActions = { applyPlan: () => false, applyDecision: () => false, share: () => false }
    minds.observe(simulation, project, actions)
    expect(minds.mindOf('lin')!.goals[0]).toBe('祭典那天推出特製飲料')
    minds.mindOf('lin')!.goals = ['自己的目標']
    minds.observe(simulation, project, actions)
    expect(minds.mindOf('lin')!.goals).toEqual(['自己的目標'])
  })
})

describe('預設主題的規則（沒開 AI 也看得出來）', () => {
  const run = (themeId: string | null, days: number, seed = 11) => {
    const theme = themeId ? townThemeFor({ id: themeId }, allResidentDefinitions) : null
    let state = createTownSimulation(project, { seed, minutesPerSecond: 1, weather: true, incidents: true, theme, gameDays: 7 })
    for (let minute = 0; minute < days * 1440; minute += 1) state = tickTownSimulation(state, project, 1)
    return state
  }

  it('暴風雨主題：第 3 天一定颳暴風雨，前一天下午天色轉陰', () => {
    const storm = { id: 'storm' }
    expect(themedWeather(storm, STORM_DAY * 1440 + 600, 'sunny')).toBe('storm')
    expect(themedWeather(storm, (STORM_DAY - 1) * 1440 + 800, 'sunny')).toBe('cloudy')
    expect(themedWeather(storm, (STORM_DAY - 1) * 1440 + 600, 'sunny')).toBe('sunny')
    expect(themedWeather(storm, (STORM_DAY + 1) * 1440 + 600, 'sunny')).toBe('sunny')
    expect(themedWeather({ id: 'festival' }, STORM_DAY * 1440 + 600, 'sunny')).toBe('sunny')
    expect(themedWeather(undefined, STORM_DAY * 1440 + 600, 'sunny')).toBe('sunny')
  })

  it('熱浪主題天天大太陽；吵架類主題讓脾氣大的人更容易吵起來', () => {
    for (const minute of [0, 600, 1440 + 300, STORM_DAY * 1440 + 900]) expect(themedWeather({ id: 'heatwave' }, minute, 'drizzle')).toBe('sunny')
    const personalities = { lin: 'hothead', yu: 'volcano' }
    const calm = createTownSimulation(project, { seed: 5, personalities })
    const feud = createTownSimulation(project, { seed: 5, personalities, theme: townThemeFor({ id: 'feud' }, allResidentDefinitions) })
    expect(quarrelChance(feud, 'lin', 'yu')).toBeGreaterThan(quarrelChance(calm, 'lin', 'yu'))
  })

  it('為主題跑腿會記在每個人頭上（評冠軍用）', () => {
    const state = run('lostcat', 3)
    const progress = state.themeProgress ?? {}
    const perResident = Object.entries(progress).filter(([key]) => key.startsWith('errand:')).reduce((sum, [, value]) => sum + value, 0)
    expect(progress.errands ?? 0).toBeGreaterThan(5)
    expect(perResident).toBe(progress.errands)
  })

  it('雜貨鋪主題：大家會臨時起意去雜貨鋪捧場；聊天也常聊到主題', () => {
    const state = run('shop', 2)
    expect(state.themeProgress?.errands ?? 0).toBeGreaterThan(5)
    expect(state.themeProgress?.talks ?? 0).toBeGreaterThan(5)
    expect(state.journal.some(({ text }) => text.includes('想去雜貨鋪買點東西捧個場'))).toBe(true)
    expect(run(null, 2).themeProgress).toBeUndefined()
  })

  it('失竊案主題的事件比平常多；戀愛主題的交情長得比平常快', () => {
    const count = (state: ReturnType<typeof run>) => Object.values(state.incidentsHandled ?? {}).reduce((sum, value) => sum + value, 0)
    expect(count(run('mystery', 3))).toBeGreaterThan(count(run(null, 3)))
    const average = (state: ReturnType<typeof run>) => { const values = Object.values(state.friendships); return values.reduce((sum, value) => sum + value, 0) / values.length }
    expect(average(run('romance', 3))).toBeGreaterThan(average(run(null, 3)))
  })

  it('沒開 AI 時，內心話也會想到主題', () => {
    const festival = themeThoughtsFor({ id: 'festival', name: '籌備小鎮祭典' })
    expect(festival).toContain('祭典那天會有多少人來呢？')
    expect(themeThoughtsFor({ id: CUSTOM_THEME_ID, name: '大家都想學做菜' })[0]).toContain('大家都想學做菜')
    const context = { minuteOfDay: 600, activity: 'visiting', action: '散步', place: '街上', home: false, traits: { ...NEUTRAL_TRAITS }, own: [], experiences: [], nearby: [], themeThoughts: festival }
    expect(thoughtCandidates(context).some(({ text }) => text === '祭典那天會有多少人來呢？')).toBe(true)
  })
})

describe('照主題評結局', () => {
  const ending = (themeId: string, progress: Record<string, number>, patch: Partial<TownSimulationState> = {}) => {
    const theme = townThemeFor(themeId === CUSTOM_THEME_ID ? { id: CUSTOM_THEME_ID, text: '大家都想學做菜' } : { id: themeId }, allResidentDefinitions)
    const state = { ...createTownSimulation(project, { seed: 5, theme, gameDays: 7, startTimeMinutes: 6 * 1440 + 1320 }), themeProgress: progress, ...patch }
    return themeOutcome(state, townMetrics(state), (id) => state.residents.find((resident) => resident.id === id)?.name ?? id)!
  }

  it('祭典辦得成不成，看大家聊了多少、幫了多少忙', () => {
    expect(ending('festival', { talks: 200, errands: 100 }).title).toBe('祭典辦得熱鬧非凡')
    expect(ending('festival', { talks: 50, errands: 10 }).title).toBe('溫馨的小祭典')
    expect(ending('festival', {}).title).toBe('祭典延期了')
  })

  it('雜貨鋪撐不撐得下去，看捧場的次數', () => {
    expect(ending('shop', { errands: 60 }).title).toBe('雜貨鋪撐下來了')
    expect(ending('shop', { errands: 25 }).title).toBe('雜貨鋪勉強撐著')
    expect(ending('shop', { errands: 2 }).title).toBe('雜貨鋪拉下了鐵門')
  })

  it('選舉由人緣最好的人當選；戀愛看最要好的一對', () => {
    const state = createTownSimulation(project, { seed: 5 })
    const friendships = { ...state.friendships }
    for (const other of ['yu', 'chen', 'an', 'mu']) friendships[['xia', other].sort().join(':')] = 95
    expect(ending('election', {}, { friendships }).title).toBe('小夏當選新鎮長')
    expect(ending('romance', {}, { friendships }).title).toMatch(/小夏.*在一起了$/)
    expect(ending('romance', {}).title).toBe('春天過去了')
  })

  it('失竊案抓到犯人就真相大白；自己寫的主題只做總結', () => {
    const solved = ending('mystery', { cases: 6, solved: 6, caught: 3 }, { stats: { chen: { chats: 0, quarrels: 0, told: 0, greetings: 0, impulses: 0, schemes: 4 } } })
    expect(solved.title).toBe('真相大白：是阿辰')
    expect(ending('mystery', { cases: 6, solved: 2, caught: 1 }, { stats: { chen: { chats: 0, quarrels: 0, told: 0, greetings: 0, impulses: 0, schemes: 1 } } }).title).toBe('抓到了一些，但還沒完')
    expect(ending('mystery', { cases: 6, solved: 1 }).title).toBe('成了懸案')
    expect(ending(CUSTOM_THEME_ID, {}).title).toBe('「大家都想學做菜」')
  })

  it('比賽和尋找類的主題，跑最多趟的人當冠軍；沒人動就是冷清的結局', () => {
    const busy = { errands: 60, talks: 40, 'errand:xia': 9, 'errand:lin': 4 }
    expect(ending('cooking', busy).title).toBe('小夏奪下美食大賽冠軍')
    expect(ending('sports', busy).title).toBe('小夏拿下運動會總冠軍')
    expect(ending('fishing', busy).title).toBe('小夏釣到了最大的魚')
    expect(ending('treasure', busy).title).toBe('小夏找到了寶藏')
    expect(ending('lostcat', busy).title).toBe('小夏找到了麻糬')
    expect(ending('cleanup', busy).text).toContain('最勤快的是小夏')
    expect(ending('cooking', {}).title).toBe('比賽變成了便當聚餐')
    expect(ending('treasure', {}).title).toBe('藏寶圖被遺忘了')
    expect(ending('lostcat', {}).title).toBe('麻糬還沒回來')
    expect(ending('cleanup', {}).title).toBe('垃圾還堆在角落')
  })

  it('每個預設主題都有自己的結局，不會落到自己寫主題的總結', () => {
    for (const preset of THEME_PRESETS) {
      for (const progress of [{}, { errands: 60, talks: 80, cases: 4, solved: 4, caught: 2, 'errand:xia': 6 }] as Record<string, number>[]) {
        const outcome = ending(preset.id, progress)
        expect(outcome.title, preset.id).not.toBe(`「${preset.name}」`)
        expect(outcome.text.length, preset.id).toBeGreaterThan(10)
        expect(outcome.text, preset.id).not.toMatch(/[{}]/)
      }
    }
    const stats = { chen: { chats: 0, quarrels: 0, told: 0, greetings: 0, impulses: 0, schemes: 4 } }
    expect(ending('ghost', { caught: 1 }, { stats }).title).toBe('鬼是假的：是阿辰')
    expect(ending('rumor', {}, { stats }).title).toBe('謠言的源頭是阿辰')
  })
})
