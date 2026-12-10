import { isPersonalityId, ORIGINAL_PERSONALITY_ID, uniquePersonalities } from '../simulation/personalities'
import { isAiProvider, type AiProvider } from '../../server/aiPricing.ts'
import { GAME_LENGTHS } from '../simulation/endings'
import {
  cleanCast, FIXED_ROLES, genderOf, MAYOR_ID, newcomerDefinitions, OCCUPATION_ROLES, originalOf, residentDefinitions, serviceDefinitions,
  type Cast, type ResidentRole,
} from '../simulation/residents'
import { CUSTOM_THEME_ID, cleanThemeText, isThemeChoice, type ThemeChoice } from '../simulation/themes'

/** 新遊戲的設定：每位居民的性格與要玩幾天。存在瀏覽器裡，重新整理後沿用。 */
export interface GameSetup {
  personalities: Record<string, string>
  /** 玩幾天；null 是不結束。 */
  gameDays: number | null
  /** 每位居民由哪一家 AI 負責思考和說話（兩把金鑰都設好才會分開；只設一把就全部用那一家）。 */
  ais: Record<string, AiProvider>
  /** 這場的主題；null 是平常的日子。 */
  theme: ThemeChoice | null
  /** 每個人改的名字和職業（沒改就沒有）。 */
  cast: Cast
  /** 小說劇場選了哪一份劇本包（public/story-packs）；null 是不演。 */
  story: { packId: string; incidents?: boolean } | null
}

/** 隨機取名用的暱稱，分男生和女生（不含原本居民的名字，免得兩個人撞名）。 */
export const FEMALE_NAMES = [
  '小涵', '小芸', '小柔', '小晴', '小萱', '小瑜', '小雯', '小婷', '小慧', '小玉', '小蓉', '小筑', '小真', '小薰',
  '小蘋', '小妍', '小蝶', '小蓮', '小桃', '小鈴', '美玲', '雅婷', '怡君', '佳慧',
] as const
export const MALE_NAMES = [
  '阿凱', '阿翔', '阿福', '阿哲', '阿杰', '阿豪', '阿德', '阿宏', '阿明', '阿華', '阿誠', '阿光', '阿彬', '阿輝',
  '阿土', '阿松', '阿山', '阿達', '阿吉', '阿全', '阿峰', '阿威', '阿源', '阿寶',
] as const
export const NAME_POOL: readonly string[] = [...FEMALE_NAMES, ...MALE_NAMES]
/** 這個角色可以抽的名字：看角色圖的性別。 */
export const namesFor = (id: string): readonly string[] => genderOf(id) === 'female' ? FEMALE_NAMES : MALE_NAMES
const MAYOR_SURNAMES = ['林', '陳', '王', '張', '李', '黃', '吳', '劉', '蔡', '楊', '許', '鄭', '謝', '郭', '洪'] as const
/** 鎮上一定要有人顧的店：隨機分配時，這幾種職業一定給一開始就住在鎮上的人。 */
const ESSENTIAL_ROLES: readonly ResidentRole[] = ['coffee', 'florist', 'market', 'librarian']

const pickFrom = <T,>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length) % items.length]
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1)) % (index + 1)
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result
}
const canChangeJob = (id: string) => { const role = originalOf(id)?.role; return role !== undefined && !FIXED_ROLES.includes(role) }

/** 這個人在這份設定裡叫什麼、做什麼。 */
export const castNameIn = (cast: Cast, id: string) => cast[id]?.name?.trim() || (originalOf(id)?.name ?? '')
export const castRoleIn = (cast: Cast, id: string): ResidentRole | undefined => cast[id]?.role ?? originalOf(id)?.role

/**
 * 全部隨機：每個人一個不重複的新名字；鎮長是「某鎮長」。
 * 鎮長、警察、消防員的職業不變；其他人各拿一種不重複的職業，咖啡館、花店、雜貨鋪、書屋一定有一開始就在鎮上的人顧。
 */
export function randomCast(random: () => number = Math.random, ids: readonly string[] = SETUP_RESIDENT_IDS): Cast {
  const names = { female: shuffle(FEMALE_NAMES, random), male: shuffle(MALE_NAMES, random) }
  const cast: Cast = {}
  for (const id of ids) cast[id] = { name: id === MAYOR_ID ? `${pickFrom(MAYOR_SURNAMES, random)}鎮長` : names[genderOf(id) ?? 'male'].pop() }
  const flexible = ids.filter(canChangeJob)
  const locals = shuffle(flexible.filter((id) => residentDefinitions.some((definition) => definition.id === id)), random)
  const others = shuffle(flexible.filter((id) => !locals.includes(id)), random)
  const roles = shuffle(OCCUPATION_ROLES.filter((role) => !ESSENTIAL_ROLES.includes(role)), random)
  ESSENTIAL_ROLES.forEach((role, index) => { if (locals[index]) cast[locals[index]].role = role })
  for (const id of [...locals.slice(ESSENTIAL_ROLES.length), ...others]) cast[id].role = roles.pop() ?? originalOf(id)!.role
  return cast
}

/** 單獨重抽一個人：換一個沒人用的名字；能換職業的話，挑一種現在沒人做的職業。 */
export function rerollCast(cast: Cast, id: string, random: () => number = Math.random): Cast {
  const others = SETUP_RESIDENT_IDS.filter((other) => other !== id)
  const usedNames = new Set(others.map((other) => castNameIn(cast, other)))
  const usedRoles = new Set(others.map((other) => castRoleIn(cast, other)))
  const name = id === MAYOR_ID ? `${pickFrom(MAYOR_SURNAMES, random)}鎮長` : pickFrom(namesFor(id).filter((option) => !usedNames.has(option) && option !== castNameIn(cast, id)), random)
  const freeRoles = OCCUPATION_ROLES.filter((role) => !usedRoles.has(role) && role !== castRoleIn(cast, id))
  const role = canChangeJob(id) && freeRoles.length ? pickFrom(freeRoles, random) : cast[id]?.role
  return { ...cast, [id]: { ...(name ? { name } : { name: cast[id]?.name }), ...(role ? { role } : {}) } }
}

/** 名字重複的人（開始遊戲前要改掉）。 */
export function duplicateNames(cast: Cast): string[] {
  const seen = new Map<string, number>()
  for (const id of SETUP_RESIDENT_IDS) { const name = castNameIn(cast, id).trim(); if (name) seen.set(name, (seen.get(name) ?? 0) + 1) }
  return [...seen].filter(([, count]) => count > 1).map(([name]) => name)
}

const STORAGE_KEY = 'town-setup:v1'
export const SETUP_RESIDENT_IDS = [...residentDefinitions, ...serviceDefinitions, ...newcomerDefinitions].map(({ id }) => id)
export const DEFAULT_GAME_DAYS = 7

/** 預設一人一半：照順序 Claude、DeepSeek 輪流分配。 */
export const alternateAis = (ids: readonly string[] = SETUP_RESIDENT_IDS): Record<string, AiProvider> =>
  Object.fromEntries(ids.map((id, index) => [id, index % 2 === 0 ? 'claude' : 'deepseek']))

/**
 * 開新遊戲時自動分配 AI：能用的兩家各分一半、順序隨機；只設了一把金鑰就全部給那一家。
 * （兩家都還沒設定時也照一半一半分，之後設好金鑰就會照這個分配。）
 */
export function randomAis(ids: readonly string[], available: readonly AiProvider[], random: () => number = Math.random): Record<string, AiProvider> {
  const providers: AiProvider[] = available.length ? [...available] : ['claude', 'deepseek']
  const pool = ids.map((_, index) => providers[index % providers.length])
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1)) % (index + 1)
    ;[pool[index], pool[swap]] = [pool[swap], pool[index]]
  }
  return Object.fromEntries(ids.map((id, index) => [id, pool[index]]))
}

export const defaultSetup = (): GameSetup => ({
  personalities: Object.fromEntries(SETUP_RESIDENT_IDS.map((id) => [id, ORIGINAL_PERSONALITY_ID])),
  gameDays: DEFAULT_GAME_DAYS,
  ais: alternateAis(),
  theme: null,
  cast: {},
  story: null,
})

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
const defaultStorage = (): Storage | null => { try { return globalThis.localStorage ?? null } catch { return null } }

export function loadSetup(storage: Storage | null = defaultStorage()): GameSetup {
  const setup = defaultSetup()
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null') as Partial<GameSetup> | null
    if (!saved || typeof saved !== 'object') return setup
    for (const id of SETUP_RESIDENT_IDS) {
      const choice = saved.personalities?.[id]
      if (isPersonalityId(choice)) setup.personalities[id] = choice
    }
    // 舊的設定可能有兩個人挑了同一種性格：後面那位改回原本的個性。
    setup.personalities = uniquePersonalities(SETUP_RESIDENT_IDS, setup.personalities)
    for (const id of SETUP_RESIDENT_IDS) {
      const ai = saved.ais?.[id]
      if (isAiProvider(ai)) setup.ais[id] = ai
    }
    setup.cast = cleanCast(saved.cast)
    if (isThemeChoice(saved.theme)) setup.theme = saved.theme.id === CUSTOM_THEME_ID ? { id: CUSTOM_THEME_ID, text: cleanThemeText(saved.theme.text ?? '') } : { id: saved.theme.id }
    const packId = saved.story?.packId
    if (typeof packId === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/.test(packId)) setup.story = { packId, ...(saved.story?.incidents === true ? { incidents: true } : {}) }
    if (saved.gameDays === null || (GAME_LENGTHS as readonly number[]).includes(saved.gameDays as number)) setup.gameDays = saved.gameDays ?? null
  } catch { /* 讀不到就用預設 */ }
  return setup
}

export function saveSetup(setup: GameSetup, storage: Storage | null = defaultStorage()) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(setup)) } catch { /* 存不了就只在這次有效 */ }
}
