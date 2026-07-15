import { describe, expect, it } from 'vitest'

import { createSessionIdAllocator } from './sessionIds'
import { mapProjectSchema } from '../domain/mapProjectSchema'
import { addObject, deleteObject } from './commands'
import { useEditorStore } from './editorStore'

describe('session ID allocator', () => {
  it('does not reuse a reserved ID after a non-tail item is deleted', () => {
    const ids = createSessionIdAllocator(['house-1', 'house-2', 'house-3'])
    const first = ids.next('house')
    expect(first).toBe('house-4')

    // Deleting house-2 from project state must not release it in this session.
    ids.reserve(['house-1', 'house-3'])
    const second = ids.next('house')
    expect(second).toBe('house-5')
    expect(new Set(['house-1', 'house-3', first, second]).size).toBe(4)
  })

  it('keeps IDs unique through non-tail delete, add, undo, and redo', () => {
    const object = (id: string) => ({
      id, assetId: 'house', name: id, position: { x: 2, y: 2 }, layerId: 'objects',
      visible: true, locked: false, collision: [], interaction: null, rotation: 0 as const,
    })
    const project = {
      schemaVersion: 1 as const, projectId: 'ids', name: 'IDs', gridSize: 24 as const, assetPackIds: ['house'],
      scenes: [
        { id: 'outdoor', name: 'Outdoor', kind: 'outdoor' as const, width: 20, height: 15, tileLayers: [], objects: ['house-1', 'house-2', 'house-3'].map(object), spawnPoints: [], portals: [] },
        { id: 'indoor', name: 'Indoor', kind: 'indoor' as const, width: 20, height: 15, tileLayers: [], objects: [], spawnPoints: [], portals: [] },
      ],
    }
    const ids = createSessionIdAllocator(project.scenes[0].objects.map(({ id }) => id))
    useEditorStore.getState().loadProject(project)
    useEditorStore.getState().execute(deleteObject('outdoor', object('house-2'), 1))
    const added = object(ids.next('house'))
    useEditorStore.getState().execute(addObject('outdoor', added))
    expect(added.id).toBe('house-4')
    useEditorStore.getState().undo()
    useEditorStore.getState().redo()
    const current = useEditorStore.getState().project
    const objectIds = current.scenes.flatMap((scene) => scene.objects.map(({ id }) => id))
    expect(new Set(objectIds).size).toBe(objectIds.length)
    expect(() => mapProjectSchema.parse(current)).not.toThrow()
  })
})
