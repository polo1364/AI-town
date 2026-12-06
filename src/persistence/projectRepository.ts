import { openDB, type DBSchema } from 'idb'

import type { MapProject } from '../domain/mapProject'
import { validateProject } from './projectFiles'

const DB_NAME = 'ai-town-map-editor'
const DB_VERSION = 1

interface ProjectDatabase extends DBSchema {
  projects: {
    key: string
    value: unknown
  }
  lastValidProjects: {
    key: string
    value: unknown
  }
}

async function openProjectDatabase() {
  return openDB<ProjectDatabase>(DB_NAME, DB_VERSION, {
    upgrade(database) {
      if (!database.objectStoreNames.contains('projects')) database.createObjectStore('projects')
      if (!database.objectStoreNames.contains('lastValidProjects')) {
        database.createObjectStore('lastValidProjects')
      }
    },
  })
}

/**
 * 「上次編輯的是哪一份專案」記在 localStorage：小鎮和舊的咖啡館範例各記各的。
 * 存檔本身以 projectId 為鍵放在 IndexedDB；沒有這個記號的話，下次開啟根本不知道該讀哪一份。
 */
export type ProjectSlot = 'town' | 'cafe'
const CURRENT_PROJECT_KEY = 'ai-town:current-project'
const SLOTS: readonly ProjectSlot[] = ['town', 'cafe']

export function currentProjectSlot(search: string = typeof window === 'undefined' ? '' : window.location.search): ProjectSlot {
  return new URLSearchParams(search).get('example') === 'cafe' ? 'cafe' : 'town'
}

function rememberedProjectId(slot: ProjectSlot): string | null {
  try { return window.localStorage.getItem(`${CURRENT_PROJECT_KEY}:${slot}`) || null } catch { return null }
}

function rememberProjectId(slot: ProjectSlot, projectId: string) {
  // 瀏覽器不給用 localStorage（例如隱私模式）時，存檔照常進行，只是下次不會自動讀回。
  try { window.localStorage.setItem(`${CURRENT_PROJECT_KEY}:${slot}`, projectId) } catch { /* 見上 */ }
}

export async function saveProject(project: unknown, slot: ProjectSlot = currentProjectSlot()): Promise<void> {
  const snapshot = validateProject(project)
  const previousId = rememberedProjectId(slot)
  // 換了一份專案（匯入或還原預設）：前一份再也讀不到了，一起清掉，不讓瀏覽器裡越積越多。
  const replaced = previousId && previousId !== snapshot.projectId
    && !SLOTS.some((other) => other !== slot && rememberedProjectId(other) === previousId) ? previousId : null
  const database = await openProjectDatabase()
  try {
    const transaction = database.transaction(['projects', 'lastValidProjects'], 'readwrite')
    await Promise.all([
      transaction.objectStore('projects').put(snapshot, snapshot.projectId),
      transaction.objectStore('lastValidProjects').put(snapshot, snapshot.projectId),
      ...(replaced ? [transaction.objectStore('projects').delete(replaced), transaction.objectStore('lastValidProjects').delete(replaced)] : []),
      transaction.done,
    ])
  } finally {
    database.close()
  }
  rememberProjectId(slot, snapshot.projectId)
}

/** 開啟時讀回上次自動儲存的專案；沒有存過、讀不到或資料壞了都回傳 null（改用預設地圖）。 */
export async function loadCurrentProject(slot: ProjectSlot = currentProjectSlot()): Promise<MapProject | null> {
  const projectId = rememberedProjectId(slot)
  if (!projectId) return null
  try { return await loadProject(projectId) } catch { return null }
}

export async function loadProject(projectId: string): Promise<MapProject | null> {
  const database = await openProjectDatabase()
  try {
    const current = await database.get('projects', projectId)
    if (current === undefined) return null
    try {
      return validateProject(current)
    } catch {
      const recovery = await database.get('lastValidProjects', projectId)
      if (recovery !== undefined) return validateProject(recovery)
      return validateProject(current)
    }
  } finally {
    database.close()
  }
}
