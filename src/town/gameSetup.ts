import { isPersonalityId, ORIGINAL_PERSONALITY_ID, uniquePersonalities } from '../simulation/personalities'
import { isAiProvider, type AiProvider } from '../../server/aiPricing.ts'
import { GAME_LENGTHS } from '../simulation/endings'
import { newcomerDefinitions, residentDefinitions, serviceDefinitions } from '../simulation/residents'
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
    if (isThemeChoice(saved.theme)) setup.theme = saved.theme.id === CUSTOM_THEME_ID ? { id: CUSTOM_THEME_ID, text: cleanThemeText(saved.theme.text ?? '') } : { id: saved.theme.id }
    if (saved.gameDays === null || (GAME_LENGTHS as readonly number[]).includes(saved.gameDays as number)) setup.gameDays = saved.gameDays ?? null
  } catch { /* 讀不到就用預設 */ }
  return setup
}

export function saveSetup(setup: GameSetup, storage: Storage | null = defaultStorage()) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(setup)) } catch { /* 存不了就只在這次有效 */ }
}
