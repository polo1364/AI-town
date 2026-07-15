import { beforeEach, describe, expect, it } from 'vitest'

import type { MapObject, MapProject } from '../domain/mapProject'
import { updateObject } from './commands'
import { exportProject } from '../persistence/projectFiles'
import { validateProject } from '../validation/projectValidation'
import { useEditorStore } from './editorStore'

const table: MapObject = {
  id: 'table', assetId: 'table', name: 'Table', position: { x: 2, y: 2 },
  layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
}

function fixtureProject(): MapProject {
  return {
    schemaVersion: 1, projectId: 'project', name: 'Fixture', gridSize: 24, assetPackIds: [],
    scenes: [
      { id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 20, height: 15, tileLayers: [], objects: [], spawnPoints: [], portals: [] },
      { id: 'indoor', name: 'Indoor', kind: 'indoor', width: 20, height: 15, tileLayers: [], objects: [table], spawnPoints: [], portals: [] },
    ],
  }
}

function currentObject() {
  return useEditorStore.getState().project.scenes[1].objects[0]
}

beforeEach(() => {
  useEditorStore.getState().loadProject(fixtureProject())
})

describe('editor history', () => {
  it('undoes and redoes a cardinal rotation update', () => {
    useEditorStore.getState().execute(
      updateObject('indoor', 'table', { rotation: 0 }, { rotation: 90 }),
    )
    expect(currentObject().rotation).toBe(90)
    useEditorStore.getState().undo()
    expect(currentObject().rotation).toBe(0)
    useEditorStore.getState().redo()
    expect(currentObject().rotation).toBe(90)
  })

  it('executes, undoes, and redoes a command', () => {
    const command = updateObject('indoor', 'table', { name: 'Table' }, { name: 'Desk' })
    useEditorStore.getState().execute(command)
    expect(currentObject().name).toBe('Desk')

    useEditorStore.getState().undo()
    expect(currentObject().name).toBe('Table')

    useEditorStore.getState().redo()
    expect(currentObject().name).toBe('Desk')
  })

  it('clears future commands after executing a new command', () => {
    useEditorStore.getState().execute(updateObject('indoor', 'table', { name: 'Table' }, { name: 'Desk' }))
    useEditorStore.getState().undo()
    useEditorStore.getState().execute(updateObject('indoor', 'table', { locked: false }, { locked: true }))

    expect(useEditorStore.getState().future).toEqual([])
  })

  it('retains only the latest 100 commands', () => {
    for (let index = 0; index < 101; index += 1) {
      useEditorStore.getState().execute(
        updateObject('indoor', 'table', { name: String(index) }, { name: String(index + 1) }),
      )
    }

    expect(useEditorStore.getState().past).toHaveLength(100)
    for (let index = 0; index < 100; index += 1) useEditorStore.getState().undo()
    expect(currentObject().name).toBe('1')
  })
})

describe('drag preview', () => {
  it('keeps a paired portal visible and saved at the same position through drag undo and redo', () => {
    const value = fixtureProject()
    value.scenes[0].spawnPoints = [{ id: 'out-spawn', position: { x: 2, y: 2 } }]
    value.scenes[1].spawnPoints = [{ id: 'in-spawn', position: { x: 2, y: 2 } }]
    value.scenes[1].objects = [{ ...table, id: 'door', assetId: 'portal' }]
    value.scenes[1].portals = [{ id: 'door', position: { x: 2, y: 2 }, targetSceneId: 'outdoor', targetSpawnId: 'out-spawn' }]
    value.scenes[0].objects = [{ ...table, id: 'return-door', assetId: 'portal', position: { x: 4, y: 2 } }]
    value.scenes[0].portals = [{ id: 'return-door', position: { x: 4, y: 2 }, targetSceneId: 'indoor', targetSpawnId: 'in-spawn' }]
    useEditorStore.getState().loadProject(value)
    useEditorStore.getState().setActiveScene('indoor')
    useEditorStore.getState().previewObjectMove('door', { x: 6, y: 4 })
    useEditorStore.getState().commitObjectMove('indoor', 'door', { x: 2, y: 2 }, { x: 6, y: 4 })
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().project.scenes[1].portals[0].position).toEqual({ x: 2, y: 2 })
    useEditorStore.getState().redo()
    const saved = JSON.parse(exportProject(useEditorStore.getState().project)) as MapProject
    expect(saved.scenes[1].objects[0].position).toEqual(saved.scenes[1].portals[0].position)
    expect(saved.scenes[0].portals[0].targetSpawnId).toBe('in-spawn')
    expect(validateProject(saved).filter(({ code }) => code === 'PORTAL_TARGET_MISSING')).toEqual([])
  })
  it('keeps pointer moves transient and commits pointer-up as one command', () => {
    const store = useEditorStore.getState()
    store.setActiveScene('indoor')
    store.previewObjectMove('table', { x: 4, y: 2 })
    store.previewObjectMove('table', { x: 6, y: 2 })

    expect(currentObject().position).toEqual({ x: 2, y: 2 })
    expect(useEditorStore.getState().previewPosition).toEqual({ x: 6, y: 2 })
    expect(useEditorStore.getState().past).toHaveLength(0)

    useEditorStore.getState().commitObjectMove(
      'indoor',
      'table',
      { x: 2, y: 2 },
      { x: 6, y: 2 },
    )
    expect(currentObject().position).toEqual({ x: 6, y: 2 })
    expect(useEditorStore.getState().previewPosition).toBeNull()
    expect(useEditorStore.getState().past).toHaveLength(1)
  })

  it('rejects pointer-up for an object other than the active preview', () => {
    useEditorStore.getState().setActiveScene('indoor')
    useEditorStore.getState().previewObjectMove('table', { x: 6, y: 2 })

    expect(() => useEditorStore.getState().commitObjectMove(
      'indoor',
      'chair',
      { x: 2, y: 2 },
      { x: 6, y: 2 },
    )).toThrow('No active preview for object: chair')
    expect(useEditorStore.getState().past).toHaveLength(0)
  })

  it('rejects pointer-up outside the active scene', () => {
    useEditorStore.getState().previewObjectMove('table', { x: 6, y: 2 })

    expect(() => useEditorStore.getState().commitObjectMove(
      'indoor',
      'table',
      { x: 2, y: 2 },
      { x: 6, y: 2 },
    )).toThrow('Scene is not active: indoor')
    expect(useEditorStore.getState().past).toHaveLength(0)
  })

  it('rejects pointer-up values that do not match the active preview', () => {
    useEditorStore.getState().setActiveScene('indoor')
    useEditorStore.getState().previewObjectMove('table', { x: 6, y: 2 })

    expect(() => useEditorStore.getState().commitObjectMove(
      'indoor',
      'table',
      { x: 2, y: 2 },
      { x: 8, y: 2 },
    )).toThrow('Move target does not match active preview')
    expect(useEditorStore.getState().past).toHaveLength(0)
  })

  it('rejects pointer-up when the supplied start is not the object position', () => {
    useEditorStore.getState().setActiveScene('indoor')
    useEditorStore.getState().previewObjectMove('table', { x: 6, y: 2 })

    expect(() => useEditorStore.getState().commitObjectMove(
      'indoor',
      'table',
      { x: 4, y: 2 },
      { x: 6, y: 2 },
    )).toThrow('Move start does not match object position')
    expect(useEditorStore.getState().past).toHaveLength(0)
  })
})
