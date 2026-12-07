import { describe, expect, it, vi } from 'vitest'
import { buildPlanPrompt, buildReflectPrompt, buildThinkPrompt, type PlanRequest, type ThinkRequest } from '../../server/townMind.ts'
import { buildTalkPrompt, talkRequestSchema, type TalkRequest } from '../../server/townTalk.ts'
import { createTownProject } from '../domain/townProject'
import { loadSetup, saveSetup, defaultSetup } from '../town/gameSetup'
import { ResidentMinds, type MindActions } from '../town/residentMinds'
import { townSituation } from './incidents'
import { allResidentDefinitions, MAYOR_ID } from './residents'
import { CUSTOM_THEME_ID, isThemeChoice, THEME_PRESETS, townThemeFor } from './themes'
import { boardPosts, createTownSimulation, tickTownSimulation } from './townSimulation'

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
      resident: { id: 'lin', name: '小琳', persona: '咖啡館店長', work: '' },
      places: [{ id: 'cafe-interior', name: '咖啡館', use: '喝咖啡' }, { id: 'town-square', name: '街上', use: '散步' }],
      others: [], lifeDay: 1, forToday: true, time: '08:00', reflections: [], goals: [], memories: [], usual: [], theme,
    }
    expect(buildPlanPrompt(plan)).toContain(`小鎮這陣子的大事：${theme}`)
    expect(buildPlanPrompt({ ...plan, theme: undefined })).not.toContain('小鎮這陣子的大事')
    const think: ThinkRequest = {
      resident: { id: 'lin', name: '小琳', persona: '咖啡館店長' }, others: [], lifeDay: 1, time: '08:00', doing: '', next: '',
      triggers: [], nearby: [], recentThoughts: [], news: [], goals: [], reflections: [], memories: [], theme,
    }
    expect(buildThinkPrompt(think)).toContain(`小鎮這陣子的大事：${theme}`)
    expect(buildReflectPrompt({ resident: think.resident, lifeDay: 1, memories: ['08:00 開店'], previous: [], goals: [], theme })).toContain(`小鎮這陣子的大事：${theme}`)
    const talk: TalkRequest = {
      speakers: [{ id: 'lin', name: '小琳', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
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
