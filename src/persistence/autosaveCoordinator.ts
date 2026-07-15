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
  let pendingDue = false
  let inFlight: Promise<void> | null = null
  let state: AutosaveState = { status: 'idle', error: null }

  const updateState = (next: AutosaveState) => {
    state = next
    onStateChange(state)
  }

  const persistPending = async () => {
    if (inFlight) return inFlight
    if (!pending || !pendingDue) return
    const snapshot = pending
    pending = null
    pendingDue = false
    inFlight = (async () => {
      let drainNext = false
      updateState({ status: 'saving', error: null })
      try {
        await save(snapshot)
        const hasNewerPending = pending !== null
        drainNext = hasNewerPending && pendingDue
        if (!hasNewerPending) updateState({ status: 'saved', error: null })
      } catch (error) {
        const hasNewerPending = pending !== null
        drainNext = hasNewerPending && pendingDue
        if (!hasNewerPending) {
          pending = snapshot
          pendingDue = true
          updateState({
            status: 'error',
            error: error instanceof Error ? error.message : 'Unable to save project',
          })
        }
      } finally {
        inFlight = null
        if (drainNext) await persistPending()
      }
    })()
    return inFlight
  }

  return {
    schedule(project: MapProject) {
      pending = validateProject(project)
      pendingDue = false
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        pendingDue = true
        void persistPending()
      }, 500)
    },
    async retry() {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      pendingDue = pending !== null
      await persistPending()
    },
    async flush() {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      pendingDue = pending !== null
      if (inFlight) await inFlight
      await persistPending()
    },
    hasUnsavedChanges: () => pending !== null || inFlight !== null,
    getState: () => state,
    dispose() {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}
