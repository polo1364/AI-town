import { describe, expect, it } from 'vitest'

import { assets } from '../assets/manifest'
import type { MapObject, MapProject } from '../domain/mapProject'
import { validateProject } from './projectValidation'

const object = (patch: Partial<MapObject> = {}): MapObject => ({
  id: 'object-1', assetId: 'table', name: 'Table', position: { x: 2, y: 2 },
  layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
  ...patch,
})

const project = (): MapProject => ({
  schemaVersion: 1, projectId: 'project', name: 'Project', gridSize: 24, assetPackIds: [],
  scenes: [
    { id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 4, height: 4, tileLayers: [], objects: [], spawnPoints: [{ id: 'outside', position: { x: 0, y: 0 } }], portals: [] },
    { id: 'indoor', name: 'Indoor', kind: 'indoor', width: 4, height: 4, tileLayers: [], objects: [], spawnPoints: [{ id: 'inside', position: { x: 0, y: 0 } }], portals: [{ id: 'return', position: { x: 0, y: 0 }, targetSceneId: 'outdoor', targetSpawnId: 'outside' }] },
  ],
})

const codes = (value: MapProject) => validateProject(value, assets).map(({ code }) => code)

describe('project validation', () => {
  it('uses the built-in asset manifest through the public one-argument contract', () => {
    expect(validateProject(project())).not.toContainEqual(expect.objectContaining({ code: 'ASSET_MISSING' }))
  })

  it('reports broken portal targets as actionable errors', () => {
    const value = project()
    value.scenes[0].portals.push({ id: 'broken', position: { x: 2, y: 2 }, targetSceneId: 'missing', targetSpawnId: 'nope' })
    expect(validateProject(value, assets)).toContainEqual(expect.objectContaining({
      severity: 'error', code: 'PORTAL_TARGET_MISSING', sceneId: 'outdoor',
    }))
  })

  it('does not count a broken outdoor target as an indoor return portal', () => {
    const value = project()
    value.scenes[1].portals[0].targetSpawnId = 'missing'
    expect(codes(value)).toContain('INDOOR_RETURN_PORTAL_MISSING')
  })

  it('allows IDs to be reused across scenes and entity kinds', () => {
    const value = project()
    for (const scene of value.scenes) {
      scene.objects.push(object({ id: 'shared' }))
      scene.spawnPoints[0].id = 'shared'
      if (scene.portals[0]) scene.portals[0].id = 'shared'
    }
    value.scenes[0].portals.push({ id: 'shared', position: { x: 1, y: 1 }, targetSceneId: 'indoor', targetSpawnId: 'shared' })
    expect(codes(value)).not.toContain('DUPLICATE_ID')
  })

  it.each([
    ['object', (value: MapProject) => value.scenes[0].objects.push(object(), object({ name: 'Duplicate' }))],
    ['spawn', (value: MapProject) => value.scenes[0].spawnPoints.push({ id: 'outside', position: { x: 1, y: 1 } })],
    ['portal', (value: MapProject) => {
      const portal = { id: 'door', position: { x: 1, y: 1 }, targetSceneId: 'indoor', targetSpawnId: 'inside' }
      value.scenes[0].portals.push(portal, { ...portal })
    }],
  ])('reports duplicate %s IDs within one scene', (_kind, mutate) => {
    const value = project()
    mutate(value)
    expect(codes(value)).toContain('DUPLICATE_ID')
    expect(validateProject(value, assets)).toEqual(validateProject(value, assets))
  })

  it('reports scene IDs duplicated project-wide', () => {
    const value = project()
    value.scenes[1].id = value.scenes[0].id
    expect(codes(value)).toContain('DUPLICATE_ID')
  })

  it('reports off-map spawn and portal positions', () => {
    const value = project()
    value.scenes[0].spawnPoints[0].position = { x: 8, y: 0 }
    value.scenes[1].portals[0].position = { x: -1, y: 0 }
    expect(codes(value)).toEqual(expect.arrayContaining(['SPAWN_OFF_MAP', 'PORTAL_OFF_MAP']))
  })

  it('uses rotated non-square asset bounds for off-map validation', () => {
    const value = project()
    value.scenes[0].objects.push(object({ position: { x: 5, y: 3 }, rotation: 90 }))

    expect(codes(value)).not.toContain('OBJECT_OFF_MAP')
  })

  it.each([
    ['PORTAL_OBJECT_MISSING', (value: MapProject) => value.scenes[1].objects = []],
    ['PORTAL_METADATA_MISSING', (value: MapProject) => {
      value.scenes[1].objects = [object({ id: 'orphan-door', assetId: 'portal' })]
    }],
    ['PORTAL_OBJECT_ASSET_INVALID', (value: MapProject) => {
      value.scenes[1].objects = [object({ id: 'return', assetId: 'table', position: { x: 0, y: 0 } })]
    }],
    ['PORTAL_POSITION_MISMATCH', (value: MapProject) => {
      value.scenes[1].objects = [object({ id: 'return', assetId: 'portal', position: { x: 2, y: 0 } })]
    }],
  ])('reports %s as an export-blocking portal pairing error', (code, mutate) => {
    const value = project()
    mutate(value)
    expect(validateProject(value, assets)).toContainEqual(expect.objectContaining({ code, severity: 'error' }))
  })

  it('accepts valid reciprocal portal object and metadata pairs', () => {
    const value = project()
    value.scenes[0].portals = [{ id: 'enter', position: { x: 2, y: 0 }, targetSceneId: 'indoor', targetSpawnId: 'inside' }]
    value.scenes[0].objects = [object({ id: 'enter', assetId: 'portal', position: { x: 2, y: 0 } })]
    value.scenes[1].objects = [object({ id: 'return', assetId: 'portal', position: { x: 0, y: 0 } })]
    expect(codes(value)).not.toEqual(expect.arrayContaining([
      'PORTAL_OBJECT_MISSING', 'PORTAL_METADATA_MISSING', 'PORTAL_OBJECT_ASSET_INVALID', 'PORTAL_POSITION_MISMATCH',
    ]))
  })

  it.each([
    ['spawn collision', (value: MapProject) => { value.scenes[0].objects.push(object({ position: { x: 0, y: 0 }, collision: [{ x: 0, y: 0, width: 1, height: 1 }] })) }, 'SPAWN_ON_COLLISION'],
    ['indoor missing return portal', (value: MapProject) => { value.scenes[1].portals = [] }, 'INDOOR_RETURN_PORTAL_MISSING'],
    ['off-map object', (value: MapProject) => { value.scenes[0].objects.push(object({ position: { x: 8, y: 0 } })) }, 'OBJECT_OFF_MAP'],
    ['missing asset', (value: MapProject) => { value.scenes[0].objects.push(object({ assetId: 'unknown' })) }, 'ASSET_MISSING'],
  ])('reports %s', (_name, mutate, code) => {
    const value = project(); mutate(value)
    expect(codes(value)).toContain(code)
  })

  it('warns when an interaction stand position cannot be reached from any spawn', () => {
    const value = project()
    value.scenes[0].objects.push(object({
      interaction: { action: 'use', standAt: { x: 2, y: 2 }, facing: 'up' },
      collision: [
        { x: -1, y: -1, width: 3, height: 1 }, { x: -1, y: 1, width: 3, height: 1 },
        { x: -1, y: 0, width: 1, height: 1 }, { x: 1, y: 0, width: 1, height: 1 },
      ],
    }))
    expect(validateProject(value, assets)).toContainEqual(expect.objectContaining({
      severity: 'warning', code: 'INTERACTION_UNREACHABLE', sceneId: 'outdoor', objectId: 'object-1',
    }))
  })
})
