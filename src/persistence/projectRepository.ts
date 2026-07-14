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

export async function saveProject(project: unknown): Promise<void> {
  const snapshot = validateProject(project)
  const database = await openProjectDatabase()
  try {
    const transaction = database.transaction(['projects', 'lastValidProjects'], 'readwrite')
    await Promise.all([
      transaction.objectStore('projects').put(snapshot, snapshot.projectId),
      transaction.objectStore('lastValidProjects').put(snapshot, snapshot.projectId),
      transaction.done,
    ])
  } finally {
    database.close()
  }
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
