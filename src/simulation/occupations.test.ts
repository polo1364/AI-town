import { afterEach, describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { personaOf, placeUseOf, workOf } from '../town/personas'
import { duplicateNames, FEMALE_NAMES, loadSetup, MALE_NAMES, NAME_POOL, randomCast, rerollCast, saveSetup, SETUP_RESIDENT_IDS } from '../town/gameSetup'
import { themeOutcome, townMetrics } from './endings'
import { newOccupations } from './occupations'
import {
  castDefinitions, cleanCast, definitionOf, FIXED_ROLES, MAYOR_ID, newcomerDefinitions, newcomerOf, OCCUPATION_ROLES, genderOf, originalOf, renameText, renameTextWith, residentDefinitions, setCast,
} from './residents'
import { themeRules, townThemeFor } from './themes'
import { ORIGINAL_PERSONALITIES, ORIGINAL_PERSONALITY_ID, personalityFor } from './personalities'
import { createTownSimulation, tickTownSimulation } from './townSimulation'

const project = createTownProject('occupation-test')
/** 可重現的亂數。 */
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000 }

afterEach(() => setCast({}))

describe('職業與名字', () => {
  it('只留下有效的改動：名字去空白、太長截斷；鎮長、警察、消防員不換職業', () => {
    expect(cleanCast({
      lin: { name: ' 小 花 ', role: 'chef' }, zheng: { name: '阿雄', role: 'chef' }, mayor: { role: 'coffee' },
      chen: { name: '阿辰', role: 'market' }, an: { name: '一二三四五六七八' }, ghost: { name: '誰' }, yu: { role: 'pilot' },
    })).toEqual({ lin: { name: '小花', role: 'chef' }, zheng: { name: '阿雄' }, an: { name: '一二三四五六' } })
    for (const role of FIXED_ROLES) expect(OCCUPATION_ROLES).not.toContain(role)
    expect(OCCUPATION_ROLES.length).toBeGreaterThanOrEqual(30)
  })

  it('換了職業的人照新職業的作息過，回的是自己的家', () => {
    setCast({ lin: { name: '小花', role: 'chef' }, an: { role: 'market' } })
    const lin = definitionOf('lin')!
    expect(lin).toMatchObject({ name: '小花', role: 'chef', homeSceneId: 'home-river' })
    expect(lin.routine.map(({ sceneId }) => sceneId)).toEqual(['cafe-interior', 'market-interior', 'town-square', 'home-river'])
    // 原本居民的職業：照阿辰的作息，他家換成小安自己的家（星光大樓 202）。
    expect(definitionOf('an')!.routine.map(({ sceneId, action }) => [sceneId, action])).toEqual(originalOf('chen')!.routine.map(({ sceneId, action }) => [sceneId === 'apartment-b-3f-a' ? 'apartment-b-2f-b' : sceneId, action]))
    // 每個新職業的作息都至少有一站在自己家，其他場景都存在。
    const scenes = new Set(project.scenes.map(({ id }) => id))
    for (const occupation of newOccupations) {
      setCast({ xia: { role: occupation.role } })
      const routine = definitionOf('xia')!.routine
      expect(routine.some(({ sceneId }) => sceneId === 'apartment-b-3f-b'), occupation.role).toBe(true)
      for (const { sceneId } of routine) expect(scenes.has(sceneId), `${occupation.role} ${sceneId}`).toBe(true)
    }
  })

  it('開新遊戲套用名字和職業；新職業的人真的去上班，新居民搬來時也用新名字', () => {
    // 每位新居民都改名、當醫生：誰先搬來都看得到。
    const newcomers = Object.fromEntries(newcomerDefinitions.map(({ id }, index) => [id, { name: NAME_POOL[index], role: 'doctor' as const }]))
    let state = createTownSimulation(project, { seed: 5, newcomers: true, cast: { lin: { name: '小花', role: 'chef' }, ...newcomers } })
    expect(state.cast?.lin).toEqual({ name: '小花', role: 'chef' })
    expect(state.residents.find(({ id }) => id === 'lin')).toMatchObject({ name: '小花', role: 'chef' })
    const arrived = () => state.residents.find(({ id }) => id in newcomers)
    let cooking = 0
    for (let minute = 0; minute < 1440 * 3 && !arrived(); minute += 2) {
      state = tickTownSimulation(state, project, 2)
      const lin = state.residents.find(({ id }) => id === 'lin')!
      if (lin.sceneId === 'cafe-interior' && lin.activity === 'working') cooking += 2
    }
    // 新居民大約一小時就搬來；廚師從廣場走過去、繞到吧台後面要半小時，之後一直在做菜。
    expect(cooking).toBeGreaterThan(20)
    const newcomer = arrived()!
    expect(newcomer).toMatchObject({ name: newcomers[newcomer.id].name, role: 'doctor' })
    expect(newcomerOf(newcomer.id)!.hello).toContain(newcomers[newcomer.id].name)
    expect(newcomerOf(newcomer.id)!.hello).toContain('醫生')
    // 沒給名字和職業的新遊戲，一切照原本。
    createTownSimulation(project, { seed: 5 })
    expect(definitionOf('lin')).toBe(originalOf('lin'))
  })

  it('寫死的名字指的是那個職業的人：換成現在做那個職業的人，沒人做就用職業稱呼', () => {
    setCast({ chen: { role: 'chef' }, yu: { name: '小花', role: 'market' }, zheng: { name: '阿雄' }, mayor: { name: '林鎮長' } })
    expect(renameText('找阿辰聊聊，記得告訴阿正。')).toBe('找小花聊聊，記得告訴阿雄。')
    expect(renameText('阿雨的花很美')).toBe('花藝師的花很美')
    expect(renameText('鎮長貼了公告')).toBe('鎮長貼了公告')
    const shop = townThemeFor({ id: 'shop' }, castDefinitions())!
    expect(shop.prompt).toContain('小花的山谷雜貨鋪')
    expect(shop.prompt).not.toContain('阿辰')
    expect(themeRules(shop)!.thoughts!.join('')).toContain('小花最近看起來好累')
    // 開新遊戲面板：照正在改的設定換名字，和開始後一樣。
    const draft = { chen: { role: 'chef' as const }, yu: { name: '小花', role: 'market' as const }, zheng: { name: '阿雄' } }
    setCast({})
    expect(renameTextWith('找阿辰聊聊，記得告訴阿正。阿雨的花很美', draft)).toBe('找小花聊聊，記得告訴阿雄。花藝師的花很美')
    expect(renameTextWith('阿辰的雜貨鋪', {})).toBe('阿辰的雜貨鋪')
    setCast({ chen: { role: 'chef' }, yu: { name: '小花', role: 'market' }, zheng: { name: '阿雄' }, mayor: { name: '林鎮長' } })
    const mystery = townThemeFor({ id: 'mystery' }, castDefinitions())!
    expect(mystery.notice).toContain('告訴阿雄')
    const state = createTownSimulation(project, { seed: 3, cast: { chen: { role: 'chef' }, yu: { name: '小花', role: 'market' } }, theme: shop, gameDays: 3 })
    const outcome = themeOutcome(state, townMetrics(state))!
    expect(`${outcome.title}${outcome.text}`).not.toContain('阿辰')
  })

  it('AI 看到的身分、工作、地點都跟著職業和名字', () => {
    setCast({ lin: { name: '小花', role: 'gardener' }, xia: { name: '阿凱' } })
    expect(personaOf('lin')).toContain('園丁')
    expect(workOf('lin')).toContain('花木')
    expect(placeUseOf('home-river')).toBe('溪畔小屋，小花的家（別人要先敲門）')
    expect(placeUseOf('apartment-b-3f-b')).toBe('星光大樓 302 室，阿凱的家（別人要先按門鈴）')
    expect(personaOf('chen')).toContain('雜貨鋪')
  })
})

describe('原本的個性跟著職業說話', () => {
  it('換了職業：台詞、內心話、介紹換成新職業的，特質還是自己的；沒換職業照舊', () => {
    setCast({ lin: { role: 'chef' }, an: { role: 'market' }, yu: { role: 'dealer' }, hu: { role: 'farmer' } })
    const lin = personalityFor('lin', ORIGINAL_PERSONALITY_ID)
    expect(lin.traits).toEqual(ORIGINAL_PERSONALITIES.lin.traits)
    expect(lin.lines).toEqual(newOccupations.find(({ role }) => role === 'chef')!.talk.lines)
    expect(lin.thoughts.join('')).not.toContain('咖啡')
    expect(lin.summary).toContain('廚師')
    // 原本居民的職業：照那位居民原本的台詞。
    expect(personalityFor('an', ORIGINAL_PERSONALITY_ID).lines).toEqual(ORIGINAL_PERSONALITIES.chen.lines)
    // 原本是壞人的職業，換人做說的是一般的話。
    expect(personalityFor('yu', ORIGINAL_PERSONALITY_ID).lines.flat().join('')).not.toContain('壞話')
    // 壞人換了職業，心機話還在。
    const hu = personalityFor('hu', ORIGINAL_PERSONALITY_ID)
    expect(hu.lines).toEqual(expect.arrayContaining([...ORIGINAL_PERSONALITIES.hu.lines]))
    expect(hu.lines.flat().join('')).toContain('高麗菜')
    expect(personalityFor('chen', ORIGINAL_PERSONALITY_ID)).toBe(ORIGINAL_PERSONALITIES.chen)
    // 挑了別的性格就照那種性格。
    expect(personalityFor('lin', 'hothead').id).toBe('hothead')
    // 開新遊戲面板：看正在挑的職業。
    expect(personalityFor('chen', ORIGINAL_PERSONALITY_ID, 'coach').summary).toContain('健身教練')
  })

  it('每個職業都有台詞和內心話', () => {
    for (const role of OCCUPATION_ROLES) {
      const talk = personalityFor('xia', ORIGINAL_PERSONALITY_ID, role)
      expect(talk.lines.length, role).toBeGreaterThan(0)
      expect(talk.thoughts.length, role).toBeGreaterThan(0)
    }
  })

  it('沒開 AI 時，換了職業的人聊天說的是新職業的話', () => {
    let state = createTownSimulation(project, { seed: 11, personalities: {}, cast: Object.fromEntries(residentDefinitions.filter(({ id }) => id !== MAYOR_ID).map(({ id }) => [id, { role: 'farmer' as const }])) })
    const farmerLines = new Set(newOccupations.find(({ role }) => role === 'farmer')!.talk.lines.flat())
    const spoken = new Set<string>()
    for (let minute = 0; minute < 1440 * 2; minute += 2) {
      state = tickTownSimulation(state, project, 2)
      for (const resident of state.residents) if (resident.speech) spoken.add(resident.speech.text)
    }
    expect([...spoken].some((text) => farmerLines.has(text))).toBe(true)
    expect([...spoken].some((text) => text === '今天想試試新的拉花圖案。')).toBe(false)
  })
})

describe('開新遊戲的隨機分配', () => {
  it('全部隨機：名字都不重複；鎮長是某鎮長；固定職業不變；四間店一定有一開始就在的人顧；職業不重複', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const cast = randomCast(seeded(seed))
      const names = SETUP_RESIDENT_IDS.map((id) => cast[id].name!)
      expect(new Set(names).size).toBe(names.length)
      expect(cast[MAYOR_ID].name).toMatch(/^.鎮長$/)
      // 名字和角色圖的性別一致。
      for (const id of SETUP_RESIDENT_IDS.filter((id) => id !== MAYOR_ID)) expect(genderOf(id) === 'female' ? FEMALE_NAMES : MALE_NAMES, id).toContain(cast[id].name)
      for (const id of ['mayor', 'zheng', 'yong']) expect(cast[id].role).toBeUndefined()
      const locals = residentDefinitions.filter(({ id }) => id !== MAYOR_ID).map(({ id }) => cast[id].role)
      for (const role of ['coffee', 'florist', 'market', 'librarian'] as const) expect(locals).toContain(role)
      const roles = SETUP_RESIDENT_IDS.map((id) => cast[id].role).filter(Boolean)
      expect(new Set(roles).size).toBe(roles.length)
      expect(duplicateNames(cast)).toEqual([])
      // 名字都是新的，每個人都有改動；抽到自己原本職業的人不算換職業。
      const clean = cleanCast(cast)
      expect(Object.keys(clean).sort()).toEqual([...SETUP_RESIDENT_IDS].sort())
      for (const id of SETUP_RESIDENT_IDS) expect(clean[id].role).toBe(cast[id].role === originalOf(id)!.role ? undefined : cast[id].role)
    }
  })

  it('每個角色都標了性別，男生女生的名字不重疊', () => {
    for (const id of SETUP_RESIDENT_IDS) expect(genderOf(id), id).toBeDefined()
    expect(FEMALE_NAMES.filter((name) => (MALE_NAMES as readonly string[]).includes(name))).toEqual([])
    expect(SETUP_RESIDENT_IDS.filter((id) => genderOf(id) === 'female').length).toBeLessThanOrEqual(FEMALE_NAMES.length)
    expect(SETUP_RESIDENT_IDS.filter((id) => genderOf(id) === 'male').length).toBeLessThanOrEqual(MALE_NAMES.length)
  })

  it('單獨重抽：換一個沒人用的名字和沒人做的職業；固定職業的人只換名字', () => {
    const cast = randomCast(seeded(7))
    const next = rerollCast(cast, 'lin', seeded(8))
    expect(next.lin.name).not.toBe(cast.lin.name)
    expect(duplicateNames(next)).toEqual([])
    const others = SETUP_RESIDENT_IDS.filter((id) => id !== 'lin').map((id) => next[id].role ?? originalOf(id)!.role)
    expect(others).not.toContain(next.lin.role)
    for (let seed = 1; seed <= 20; seed += 1) {
      expect(FEMALE_NAMES).toContain(rerollCast(cast, 'yu', seeded(seed)).yu.name)
      expect(MALE_NAMES).toContain(rerollCast(cast, 'chen', seeded(seed)).chen.name)
    }
    const police = rerollCast(cast, 'zheng', seeded(9))
    expect(police.zheng.role).toBeUndefined()
    expect(police.zheng.name).not.toBe(cast.zheng.name)
  })

  it('名字和職業存在設定裡，重新整理後還在', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) } }
    const setup = { ...loadSetup(storage), cast: { lin: { name: '小花', role: 'chef' as const }, zheng: { role: 'chef' as const } } }
    saveSetup(setup, storage)
    expect(loadSetup(storage).cast).toEqual({ lin: { name: '小花', role: 'chef' } })
    expect(duplicateNames({ lin: { name: '阿辰' } })).toEqual(['阿辰'])
  })
})
