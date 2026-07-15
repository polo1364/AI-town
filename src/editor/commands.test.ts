import { describe, expect, it } from 'vitest'

import type { MapObject, MapProject } from '../domain/mapProject'
import {
  addPortalPair,
  addSpawnPoint,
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
    rotation: 0,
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
  it('adds and reverts a spawn point', () => {
    const before = fixtureProject()
    const command = addSpawnPoint('outdoor', { id: 'start', position: { x: 2, y: 2 } })
    const after = command.apply(before)
    expect(after.scenes[0].spawnPoints).toHaveLength(1)
    expect(command.revert(after)).toEqual(before)
  })

  it('adds and reverts a linked portal', () => {
    const before = fixtureProject()
    const portalObject = { ...fixtureObject('door'), assetId: 'portal', position: { x: 4, y: 4 } }
    const command = addPortalPair('outdoor', portalObject, {
      id: 'door', position: { x: 4, y: 4 }, targetSceneId: 'indoor', targetSpawnId: 'entry',
    })
    const after = command.apply(before)
    expect(after.scenes[0].portals[0]?.targetSceneId).toBe('indoor')
    expect(after.scenes[0].objects[0]).toEqual(portalObject)
    expect(command.revert(after)).toEqual(before)
  })

  it('moves and deletes a paired portal atomically with its render object', () => {
    const before = fixtureProject()
    const portalObject = fixtureObject('door')
    portalObject.assetId = 'portal'
    before.scenes[0].objects.push(portalObject)
    before.scenes[0].portals.push({ id: 'door', position: { x: 2, y: 2 }, targetSceneId: 'indoor', targetSpawnId: 'spawn' })
    const moved = moveObject('outdoor', 'door', { x: 2, y: 2 }, { x: 6, y: 4 }).apply(before)
    expect(moved.scenes[0].portals[0].position).toEqual({ x: 6, y: 4 })
    const deleted = deleteObject('outdoor', portalObject, 0).apply(moved)
    expect(deleted.scenes[0].portals).toHaveLength(0)
    expect(deleteObject('outdoor', portalObject, 0).apply(moved).scenes[0].portals).toHaveLength(0)
    const deletion = deleteObject('outdoor', { ...portalObject, position: { x: 6, y: 4 } }, 0)
    expect(deletion.revert(deletion.apply(moved))).toEqual(moved)
  })
  it('records a drag as one reversible immutable command', () => {
    const before = fixtureProject()
    const command = moveObject('indoor', 'table', { x: 8, y: 10 }, { x: 12, y: 10 })
    const after = command.apply(before)

    expect(findObject(after, 'table').position).toEqual({ x: 12, y: 10 })
    expect(before).toEqual(fixtureProject())
    expect(command.revert(after)).toEqual(before)
  })

  it('rejects fractional move coordinates at the command boundary', () => {
    expect(() => moveObject(
      'indoor',
      'table',
      { x: 8, y: 10 },
      { x: 12.5, y: 10 },
    )).toThrow('Move coordinates must be integers')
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

  it('rejects adding a duplicate object id and reverting an absent add', () => {
    const project = fixtureProject()
    const command = addObject('indoor', fixtureObject('table'))

    const withoutTable = deleteObject('indoor', fixtureObject('table'), 0).apply(project)

    expect(() => command.apply(project)).toThrow('Object already exists: table')
    expect(() => command.revert(withoutTable)).toThrow('Object not found: table')
  })

  it('rejects deleting an absent object and restoring a duplicate id', () => {
    const project = fixtureProject()
    const chair = fixtureObject('chair')
    const absentCommand = deleteObject('indoor', chair, 0)
    const duplicateCommand = deleteObject('indoor', fixtureObject('table'), 0)

    expect(() => absentCommand.apply(project)).toThrow('Object not found: chair')
    expect(() => duplicateCommand.revert(project)).toThrow('Object already exists: table')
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
