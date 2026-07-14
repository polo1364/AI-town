import { beforeEach, describe, expect, it } from 'vitest'

import type { MapObject, MapProject } from '../domain/mapProject'
import { moveObject, updateObject } from './commands'
import { useEditorStore } from './editorStore'

const table: MapObject = {
  id: 'table', assetId: 'table', name: 'Table', position: { x: 2, y: 2 },
  layerId: 'objects', visible: true, locked: false, collision: [], interaction: null,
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
  it('keeps pointer moves transient and commits pointer-up as one command', () => {
    const store = useEditorStore.getState()
    store.previewObjectMove('table', { x: 4, y: 2 })
    store.previewObjectMove('table', { x: 6, y: 2 })

    expect(currentObject().position).toEqual({ x: 2, y: 2 })
    expect(useEditorStore.getState().previewPosition).toEqual({ x: 6, y: 2 })
    expect(useEditorStore.getState().past).toHaveLength(0)

    useEditorStore.getState().commitObjectMove(
      moveObject('indoor', 'table', { x: 2, y: 2 }, { x: 6, y: 2 }),
    )
    expect(currentObject().position).toEqual({ x: 6, y: 2 })
    expect(useEditorStore.getState().previewPosition).toBeNull()
    expect(useEditorStore.getState().past).toHaveLength(1)
  })
})
