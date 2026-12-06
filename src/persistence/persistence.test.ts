import 'fake-indexeddb/auto'

import { deleteDB, openDB } from 'idb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MapProject } from '../domain/mapProject'
import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import { createAutosaveCoordinator } from './autosaveCoordinator'
import { exportProject, importProject } from './projectFiles'
import { currentProjectSlot, loadCurrentProject, loadProject, saveProject } from './projectRepository'

const DB_NAME = 'ai-town-map-editor'

function fixtureProject(name = 'Fixture'): MapProject {
  return {
    schemaVersion: 1,
    projectId: 'project-1',
    name,
    gridSize: 24,
    assetPackIds: [],
    scenes: [
      { id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 20, height: 15, tileLayers: [], objects: [], spawnPoints: [], portals: [] },
      { id: 'indoor', name: 'Indoor', kind: 'indoor', width: 20, height: 15, tileLayers: [], objects: [], spawnPoints: [], portals: [] },
    ],
  }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, reject, resolve }
}

beforeEach(async () => {
  await deleteDB(DB_NAME)
})

afterEach(async () => {
  vi.useRealTimers()
  await deleteDB(DB_NAME)
})

describe('project files', () => {
  it('rejects unsupported imports without returning editor state', async () => {
    await expect(importProject('{"schemaVersion":99}')).rejects.toThrow('Unsupported map project')
  })

  it('returns a validated clone and exports pretty JSON', async () => {
    const project = fixtureProject()
    const imported = await importProject(JSON.stringify(project))

    expect(imported).toEqual(project)
    expect(imported).not.toBe(project)
    expect(exportProject(project)).toBe(`${JSON.stringify(project, null, 2)}\n`)
    expect(JSON.parse(exportProject(project))).toEqual(project)
  })
})

describe('project repository', () => {
  it('validates before writing', async () => {
    await expect(saveProject({ ...fixtureProject(), schemaVersion: 99 } as unknown as MapProject))
      .rejects.toThrow('Unsupported map project')
    expect(await loadProject('project-1')).toBeNull()
  })

  it('loads the last valid snapshot when the current record is corrupt', async () => {
    const project = fixtureProject()
    await saveProject(project)
    const database = await openDB(DB_NAME, 1)
    await database.put('projects', { ...project, schemaVersion: 99 }, project.projectId)
    database.close()

    await expect(loadProject(project.projectId)).resolves.toEqual(project)
  })

  it('rejects corrupt data when no recovery snapshot exists', async () => {
    const database = await openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore('projects')
        db.createObjectStore('lastValidProjects')
      },
    })
    await database.put('projects', { schemaVersion: 99 }, 'broken')
    database.close()

    await expect(loadProject('broken')).rejects.toThrow('Unsupported map project')
  })

  it('reopens the project that was autosaved last, separately for the town and the cafe example', async () => {
    window.localStorage.clear()
    expect(await loadCurrentProject('town')).toBeNull()
    const town = { ...fixtureProject('My town'), projectId: 'town-edit' }
    await saveProject(town, 'town')
    await saveProject({ ...town, name: 'My town, second edit' }, 'town')
    expect((await loadCurrentProject('town'))?.name).toBe('My town, second edit')
    expect(await loadCurrentProject('cafe')).toBeNull()
    expect(currentProjectSlot('?example=cafe')).toBe('cafe')
    expect(currentProjectSlot('')).toBe('town')
  })

  it('drops the previous autosave when another project takes its place', async () => {
    window.localStorage.clear()
    await saveProject({ ...fixtureProject('Old'), projectId: 'old' }, 'town')
    await saveProject({ ...fixtureProject('Cafe'), projectId: 'cafe-edit' }, 'cafe')
    await saveProject({ ...fixtureProject('Imported'), projectId: 'imported' }, 'town')
    expect((await loadCurrentProject('town'))?.projectId).toBe('imported')
    expect(await loadProject('old')).toBeNull()
    // 另一邊（咖啡館範例）的存檔不受影響。
    expect((await loadCurrentProject('cafe'))?.projectId).toBe('cafe-edit')
  })

  it('falls back to the default map when the remembered autosave is unreadable', async () => {
    window.localStorage.clear()
    await saveProject({ ...fixtureProject(), projectId: 'damaged' }, 'town')
    const database = await openDB(DB_NAME, 1)
    await database.put('projects', { schemaVersion: 99 }, 'damaged')
    await database.delete('lastValidProjects', 'damaged')
    database.close()
    expect(await loadCurrentProject('town')).toBeNull()
  })
})

describe('autosave coordinator', () => {
  it('persists and reloads the rotation snapshot produced by an editor command', async () => {
    vi.useFakeTimers()
    const project = fixtureProject()
    project.scenes[0].objects = [{
      id: 'sofa', assetId: 'cafe-sofa', name: 'Sofa', position: { x: 2, y: 2 },
      layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
    }]
    useEditorStore.getState().loadProject(project)
    const autosaveSnapshots: MapProject[] = []
    const coordinator = createAutosaveCoordinator(async (snapshot) => {
      autosaveSnapshots.push(snapshot)
    })
    const unsubscribe = useEditorStore.subscribe((state, previousState) => {
      if (state.project !== previousState.project) coordinator.schedule(state.project)
    })

    useEditorStore.getState().execute(
      updateObject('outdoor', 'sofa', { rotation: 0 }, { rotation: 90 }),
    )
    await vi.advanceTimersByTimeAsync(500)
    unsubscribe()

    const autosaveSnapshot = autosaveSnapshots[0]
    expect(autosaveSnapshot).toBeDefined()
    if (!autosaveSnapshot) throw new Error('Autosave did not capture a project')
    expect(autosaveSnapshot.scenes[0].objects[0].rotation).toBe(90)
    vi.useRealTimers()
    await saveProject(autosaveSnapshot)
    const loaded = await loadProject(project.projectId)
    expect(loaded?.scenes[0].objects[0].rotation).toBe(90)
  })

  it('flushes the latest debounced snapshot during controlled teardown', async () => {
    vi.useFakeTimers()
    const save = vi.fn(async () => undefined)
    const coordinator = createAutosaveCoordinator(save)
    coordinator.schedule(fixtureProject('Latest'))
    await coordinator.flush()
    expect(save).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Latest' }))
    expect(coordinator.hasUnsavedChanges()).toBe(false)
  })
  it('debounces committed projects for 500ms', async () => {
    vi.useFakeTimers()
    const save = vi.fn(async () => undefined)
    const coordinator = createAutosaveCoordinator(save)

    coordinator.schedule(fixtureProject('First'))
    await vi.advanceTimersByTimeAsync(400)
    coordinator.schedule(fixtureProject('Second'))
    await vi.advanceTimersByTimeAsync(499)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(save).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Second' }))
  })

  it('retains failed state and retries the same snapshot', async () => {
    vi.useFakeTimers()
    const save = vi.fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValueOnce(undefined)
    const states: string[] = []
    const coordinator = createAutosaveCoordinator(save, (state) => states.push(state.status))
    const project = fixtureProject()

    coordinator.schedule(project)
    await vi.advanceTimersByTimeAsync(500)
    expect(coordinator.getState()).toMatchObject({ status: 'error', error: 'disk full' })

    await coordinator.retry()
    expect(save).toHaveBeenNthCalledWith(2, project)
    expect(coordinator.getState()).toEqual({ status: 'saved', error: null })
    expect(states).toContain('error')
  })

  it('serializes overlapping saves and ignores stale failure when a newer snapshot exists', async () => {
    vi.useFakeTimers()
    const first = deferred<void>()
    const second = deferred<void>()
    const save = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const coordinator = createAutosaveCoordinator(save)

    coordinator.schedule(fixtureProject('A'))
    await vi.advanceTimersByTimeAsync(500)
    coordinator.schedule(fixtureProject('B'))
    await vi.advanceTimersByTimeAsync(500)
    expect(save).toHaveBeenCalledTimes(1)

    first.reject(new Error('stale A failure'))
    await Promise.resolve()
    await Promise.resolve()
    expect(save).toHaveBeenNthCalledWith(2, expect.objectContaining({ name: 'B' }))
    expect(coordinator.getState()).toEqual({ status: 'saving', error: null })

    second.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(coordinator.getState()).toEqual({ status: 'saved', error: null })
  })

  it('waits the full debounce after scheduling B even when A finishes early', async () => {
    vi.useFakeTimers()
    const first = deferred<void>()
    const save = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(undefined)
    const coordinator = createAutosaveCoordinator(save)

    coordinator.schedule(fixtureProject('A'))
    await vi.advanceTimersByTimeAsync(500)
    coordinator.schedule(fixtureProject('B'))
    await vi.advanceTimersByTimeAsync(200)
    first.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(save).toHaveBeenCalledTimes(1)
    expect(coordinator.getState()).toEqual({ status: 'saving', error: null })
    await vi.advanceTimersByTimeAsync(299)
    expect(save).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenNthCalledWith(2, expect.objectContaining({ name: 'B' }))
  })

  it('retries the latest failed snapshot after an older save completes', async () => {
    vi.useFakeTimers()
    const first = deferred<void>()
    const second = deferred<void>()
    const retry = deferred<void>()
    const save = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(retry.promise)
    const coordinator = createAutosaveCoordinator(save)

    coordinator.schedule(fixtureProject('A'))
    await vi.advanceTimersByTimeAsync(500)
    coordinator.schedule(fixtureProject('B'))
    await vi.advanceTimersByTimeAsync(500)
    first.resolve()
    await Promise.resolve()
    await Promise.resolve()
    second.reject(new Error('B failed'))
    await Promise.resolve()
    await Promise.resolve()
    expect(coordinator.getState()).toEqual({ status: 'error', error: 'B failed' })

    const retryPromise = coordinator.retry()
    expect(save).toHaveBeenNthCalledWith(3, expect.objectContaining({ name: 'B' }))
    retry.resolve()
    await retryPromise
    expect(coordinator.getState()).toEqual({ status: 'saved', error: null })
  })
})
