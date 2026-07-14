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

  it('rejects unknown keys', () => {
    const project = { ...createEmptyProject('Demo'), unexpected: true }

    expect(mapProjectSchema.safeParse(project).success).toBe(false)
  })

  it('requires exactly one outdoor and one indoor scene', () => {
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
})
