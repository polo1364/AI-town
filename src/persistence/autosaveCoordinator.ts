import type { MapProject } from '../domain/mapProject'
import { validateProject } from './projectFiles'

export type AutosaveState = {
  status: 'idle' | 'saving' | 'saved' | 'error'
  error: string | null
}

type SaveProject = (project: MapProject) => Promise<void>
type StateListener = (state: AutosaveState) => void

export function createAutosaveCoordinator(
  save: SaveProject,
  onStateChange: StateListener = () => undefined,
) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: MapProject | null = null
  let state: AutosaveState = { status: 'idle', error: null }

  const updateState = (next: AutosaveState) => {
    state = next
    onStateChange(state)
  }

  const persistPending = async () => {
    if (!pending) return
    const snapshot = pending
    updateState({ status: 'saving', error: null })
    try {
      await save(snapshot)
      if (pending === snapshot) pending = null
      updateState({ status: 'saved', error: null })
    } catch (error) {
      updateState({
        status: 'error',
        error: error instanceof Error ? error.message : 'Unable to save project',
      })
    }
  }

  return {
    schedule(project: MapProject) {
      pending = validateProject(project)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        void persistPending()
      }, 500)
    },
    async retry() {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      await persistPending()
    },
    getState: () => state,
    dispose() {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}
