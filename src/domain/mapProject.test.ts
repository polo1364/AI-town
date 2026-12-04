import { describe, expect, it } from 'vitest'

import { createEmptyProject } from './mapProject'
import { mapProjectSchema } from './mapProjectSchema'

describe('createEmptyProject', () => {
  it('creates one outdoor and one indoor scene', () => {
    const project = createEmptyProject('Demo')

    expect(project.gridSize).toBe(24)
    expect(project.scenes.map((scene) => scene.kind)).toEqual([
      'outdoor',
      'indoor',
    ])
    expect(mapProjectSchema.parse(project)).toEqual(project)
  })
})

describe('mapProjectSchema', () => {
  const validProject = createEmptyProject('Demo')
  validProject.scenes[0].objects.push({
    id: 'table-1',
    assetId: 'table',
    name: 'Table',
    position: { x: 0, y: 0 },
    layerId: 'objects',
    visible: true,
    locked: false,
    collision: [],
    interaction: null,
    rotation: 0,
  })

  it('normalizes missing legacy rotation to zero', () => {
    const legacy = structuredClone(validProject) as unknown as { scenes: { objects: Record<string, unknown>[] }[] }
    delete legacy.scenes[0].objects[0].rotation
    expect(mapProjectSchema.parse(legacy).scenes[0].objects[0].rotation).toBe(0)
  })

  it.each([0, 90, 180, 270] as const)('accepts cardinal rotation %i', (rotation) => {
    const value = structuredClone(validProject)
    value.scenes[0].objects[0].rotation = rotation
    expect(mapProjectSchema.safeParse(value).success).toBe(true)
  })

  it('rejects non-cardinal rotation', () => {
    const value = structuredClone(validProject) as unknown as { scenes: { objects: { rotation: number }[] }[] }
    value.scenes[0].objects[0].rotation = 45
    expect(mapProjectSchema.safeParse(value).success).toBe(false)
  })

  it('rejects fractional half-grid coordinates', () => {
    const project = createEmptyProject('Demo')
    project.scenes[0].spawnPoints.push({
      id: 'spawn-1',
      position: { x: 0.5, y: 1 },
    })

    expect(mapProjectSchema.safeParse(project).success).toBe(false)
  })

  it('rejects non-positive scene dimensions', () => {
    const project = createEmptyProject('Demo')
    project.scenes[0].width = 0

    expect(mapProjectSchema.safeParse(project).success).toBe(false)
  })

  it('rejects fractional scene dimensions and non-positive collision sizes', () => {
    const project = createEmptyProject('Demo')
    project.scenes[0].width = 1.5
    expect(mapProjectSchema.safeParse(project).success).toBe(false)
    project.scenes[0].width = 20
    project.scenes[0].objects.push({ id: 'bad', assetId: 'table', name: 'Bad', position: { x: 0, y: 0 }, layerId: 'objects', visible: true, locked: false, collision: [{ x: 0, y: 0, width: 0, height: 1 }], interaction: null, rotation: 0 })
    expect(mapProjectSchema.safeParse(project).success).toBe(false)
  })

  it('rejects unknown keys', () => {
    const project = { ...createEmptyProject('Demo'), unexpected: true }

    expect(mapProjectSchema.safeParse(project).success).toBe(false)
  })

  it('requires exactly one outdoor and at least one indoor scene', () => {
    const project = createEmptyProject('Demo')
    const duplicateKinds = project.scenes.map((scene) => ({
      ...scene,
      kind: 'outdoor' as const,
    }))

    expect(
      mapProjectSchema.safeParse({ ...project, scenes: [project.scenes[0]] })
        .success,
    ).toBe(false)
    expect(
      mapProjectSchema.safeParse({ ...project, scenes: duplicateKinds }).success,
    ).toBe(false)
  })

  it('accepts independent interiors while preserving the version 1 field format', () => {
    const project = createEmptyProject('Town')
    project.scenes.push({ ...project.scenes[1], id: 'second-home', name: 'Second home' })
    expect(mapProjectSchema.parse(project)).toEqual(project)
  })
})
