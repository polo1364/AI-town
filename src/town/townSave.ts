import type { MapProject } from '../domain/mapProject'
import { BIKE_STATIONS } from '../domain/townProject'
import { assets } from '../assets/manifest'
import { buildWalkGrid } from '../preview/navigation'
import { brokenBikeSpot } from '../simulation/repairs'
import { initialBikes } from '../simulation/vehicles'
import type { TownSimulationState } from '../simulation/townSimulation'
import { definitionOf } from '../simulation/residents'
import { readRelationships } from '../simulation/relationshipMemory'
import { EVENT_LIMIT, type TownEvent } from './townEvents'

/** 小鎮的進度：存在瀏覽器裡，重新整理後接著過日子；按「新遊戲」才會從頭開始。 */
export interface TownSave {
  simulation: TownSimulationState
  /** 日誌面板上的紀錄。 */
  events: TownEvent[]
  /** 結局已經揭曉過（接著玩時不再跳一次）。 */
  endingDone: boolean
}

interface Stored extends TownSave { version: 1; mapKey: string }

const STORAGE_KEY = 'town-save:v1'
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>
const defaultStorage = (): Storage | null => { try { return globalThis.localStorage ?? null } catch { return null } }

const mapKeys = new WeakMap<MapProject, string>()
/** 地圖的指紋：地圖改版後，舊進度裡的位置和路線可能對不上，就不沿用。 */
export function mapKeyOf(project: MapProject): string {
  const known = mapKeys.get(project)
  if (known) return known
  const text = JSON.stringify(project.scenes)
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  const key = `${text.length}:${(hash >>> 0).toString(16)}`
  mapKeys.set(project, key)
  return key
}

function usable(simulation: TownSimulationState | undefined, project: MapProject): simulation is TownSimulationState {
  if (!simulation || typeof simulation !== 'object') return false
  if (!Number.isFinite(simulation.timeMinutes) || !Number.isFinite(simulation.minutesPerSecond) || !Number.isFinite(simulation.rngState)) return false
  if (!Array.isArray(simulation.residents) || !simulation.residents.length) return false
  for (const list of [simulation.journal, simulation.news, simulation.board, simulation.decisionLog, simulation.pendingNotices]) if (!Array.isArray(list)) return false
  if (!simulation.friendships || typeof simulation.friendships !== 'object' || !simulation.pairCooldowns || typeof simulation.pairCooldowns !== 'object') return false
  const sceneIds = new Set(project.scenes.map(({ id }) => id))
  return simulation.residents.every((resident) => resident && typeof resident.id === 'string' && Boolean(definitionOf(resident.id))
    && sceneIds.has(resident.sceneId) && Number.isFinite(resident.position?.x) && Number.isFinite(resident.position?.y) && Array.isArray(resident.path))
}

// 舊站搬遷只影響借還車及維修位置。
function relocateStations(simulation: TownSimulationState, project: MapProject) {
  simulation.bikes = { ...initialBikes(), ...simulation.bikes }
  for (const resident of simulation.residents) {
    const repair = resident.impulse?.repair
    if (repair?.kind === 'bike') {
      const station = BIKE_STATIONS.find(({ id }) => id === repair.target)!
      const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')!
      Object.assign(resident.impulse!, brokenBikeSpot(buildWalkGrid(outdoor, assets), station, simulation.bikes[station.id]))
      if (simulation.repairJob) simulation.repairJob.working = false
    } else if (resident.travel?.kind !== 'bike' || resident.travel.stage === 'alighting') continue
    // 下次規劃時由 planTravel 退回剛刷卡的車，或讓騎乘者從原地改道。
    resident.path = []
    resident.destination = null
    resident.activity = 'waiting'
    resident.retryAtMinutes = simulation.timeMinutes
  }
}

export function loadTown(project: MapProject, storage: Storage | null = defaultStorage()): TownSave | null {
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null') as Partial<Stored> | null
    if (!saved || saved.version !== 1 || !usable(saved.simulation, project)) return null
    const key = mapKeyOf(project)
    if (saved.mapKey !== key) {
      // 南岸、東區和一樓樓梯均沿邊界延伸，舊路線仍可通行。只接受已驗證的舊圖。
      if (key !== '852958:bc6900aa') return null
      if (saved.mapKey === '691177:bfd13d95') relocateStations(saved.simulation, project)
      else if (saved.mapKey === '691565:cfd89068' || saved.mapKey === '724434:4ee839a8') {
        saved.simulation.bikes = { ...initialBikes(), ...saved.simulation.bikes }
      }
      // 二樓新增互動站位，既有家具和通行範圍不變。
      else if (saved.mapKey !== '772246:44100834' && saved.mapKey !== '852234:63caa39e') return null
    }
    const simulation = saved.simulation
    if (simulation.relationships !== undefined) {
      simulation.relationships = readRelationships(simulation.relationships, simulation.residents, simulation.timeMinutes)
    }
    const events = Array.isArray(saved.events)
      ? saved.events.filter((event) => event && Number.isFinite(event.id) && typeof event.text === 'string' && Array.isArray(event.residentIds)).slice(0, EVENT_LIMIT)
      : []
    return { simulation: saved.simulation, events, endingDone: saved.endingDone === true }
  } catch {
    return null
  }
}

/** 存不進去（空間滿了、無痕模式）就回 false，這次先不存。 */
export function saveTown(project: MapProject, save: TownSave, storage: Storage | null = defaultStorage()): boolean {
  if (!storage) return false
  // 聊天的 AI 台詞不跨重新整理保留，紀錄上的連結一起拿掉。
  const events = save.events.map((event) => { const rest = { ...event }; delete rest.chatKey; return rest })
  const stored: Stored = { version: 1, mapKey: mapKeyOf(project), simulation: save.simulation, events, endingDone: save.endingDone }
  try { storage.setItem(STORAGE_KEY, JSON.stringify(stored)); return true } catch { return false }
}

export function clearTown(storage: Storage | null = defaultStorage()) {
  try { storage?.removeItem(STORAGE_KEY) } catch { /* 清不掉也沒關係，下次存檔會蓋過去 */ }
}
