import { isPersonalityId, ORIGINAL_PERSONALITY_ID } from '../simulation/personalities'
import { GAME_LENGTHS } from '../simulation/endings'
import { newcomerDefinitions, residentDefinitions, serviceDefinitions } from '../simulation/residents'

/** 新遊戲的設定：每位居民的性格與要玩幾天。存在瀏覽器裡，重新整理後沿用。 */
export interface GameSetup {
  personalities: Record<string, string>
  /** 玩幾天；null 是不結束。 */
  gameDays: number | null
}

const STORAGE_KEY = 'town-setup:v1'
export const SETUP_RESIDENT_IDS = [...residentDefinitions, ...serviceDefinitions, ...newcomerDefinitions].map(({ id }) => id)
export const DEFAULT_GAME_DAYS = 7

export const defaultSetup = (): GameSetup => ({
  personalities: Object.fromEntries(SETUP_RESIDENT_IDS.map((id) => [id, ORIGINAL_PERSONALITY_ID])),
  gameDays: DEFAULT_GAME_DAYS,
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
    if (saved.gameDays === null || (GAME_LENGTHS as readonly number[]).includes(saved.gameDays as number)) setup.gameDays = saved.gameDays ?? null
  } catch { /* 讀不到就用預設 */ }
  return setup
}

export function saveSetup(setup: GameSetup, storage: Storage | null = defaultStorage()) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(setup)) } catch { /* 存不了就只在這次有效 */ }
}
