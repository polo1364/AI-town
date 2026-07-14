import { describe, expect, it } from 'vitest'

import type { MapObject, MapProject } from '../domain/mapProject'
import {
  addObject,
  deleteObject,
  moveObject,
  paintTiles,
  reorderLayers,
  updateObject,
} from './commands'

function fixtureObject(id: string): MapObject {
  return {
    id,
    assetId: 'furniture',
    name: id,
    position: { x: 8, y: 10 },
    layerId: 'objects',
    visible: true,
    locked: false,
    collision: [],
    interaction: null,
  }
}

function fixtureProject(): MapProject {
  return {
    schemaVersion: 1,
    projectId: 'project',
    name: 'Fixture',
    gridSize: 24,
    assetPackIds: [],
    scenes: [
      {
        id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 20, height: 15,
        tileLayers: [], objects: [], spawnPoints: [], portals: [],
      },
      {
        id: 'indoor', name: 'Indoor', kind: 'indoor', width: 20, height: 15,
        tileLayers: [
          { id: 'floor', name: 'Floor', tiles: { '0,0': 'grass' } },
          { id: 'detail', name: 'Detail', tiles: {} },
        ],
        objects: [fixtureObject('table')], spawnPoints: [], portals: [],
      },
    ],
  }
}

function findObject(project: MapProject, objectId: string) {
  return project.scenes.flatMap((scene) => scene.objects).find(({ id }) => id === objectId)!
}

describe('editor commands', () => {
  it('records a drag as one reversible immutable command', () => {
    const before = fixtureProject()
    const command = moveObject('indoor', 'table', { x: 8, y: 10 }, { x: 12, y: 10 })
    const after = command.apply(before)

    expect(findObject(after, 'table').position).toEqual({ x: 12, y: 10 })
    expect(before).toEqual(fixtureProject())
    expect(command.revert(after)).toEqual(before)
  })

  it('paints and erases a tile set reversibly', () => {
    const before = fixtureProject()
    const command = paintTiles(
      'indoor',
      'floor',
      { '0,0': 'grass', '1,0': undefined },
      { '0,0': undefined, '1,0': 'stone' },
    )

    const after = command.apply(before)
    expect(after.scenes[1].tileLayers[0].tiles).toEqual({ '1,0': 'stone' })
    expect(command.revert(after)).toEqual(before)
  })

  it('adds and deletes objects reversibly', () => {
    const before = fixtureProject()
    const chair = fixtureObject('chair')
    const added = addObject('indoor', chair).apply(before)
    expect(findObject(added, 'chair')).toEqual(chair)
    expect(addObject('indoor', chair).revert(added)).toEqual(before)

    const deleted = deleteObject('indoor', fixtureObject('table'), 0).apply(before)
    expect(deleted.scenes[1].objects).toEqual([])
    expect(deleteObject('indoor', fixtureObject('table'), 0).revert(deleted)).toEqual(before)
  })

  it('restores a deleted object at its original stacking position', () => {
    const before = fixtureProject()
    before.scenes[1].objects.push(fixtureObject('chair'))
    const command = deleteObject('indoor', fixtureObject('table'), 0)

    expect(command.revert(command.apply(before))).toEqual(before)
  })

  it('updates object properties reversibly', () => {
    const before = fixtureProject()
    const command = updateObject(
      'indoor',
      'table',
      { name: 'table', locked: false },
      { name: 'Dining table', locked: true },
    )

    const after = command.apply(before)
    expect(findObject(after, 'table')).toMatchObject({ name: 'Dining table', locked: true })
    expect(command.revert(after)).toEqual(before)
  })

  it('reorders tile layers reversibly', () => {
    const before = fixtureProject()
    const command = reorderLayers('indoor', ['floor', 'detail'], ['detail', 'floor'])

    const after = command.apply(before)
    expect(after.scenes[1].tileLayers.map(({ id }) => id)).toEqual(['detail', 'floor'])
    expect(command.revert(after)).toEqual(before)
  })
})
