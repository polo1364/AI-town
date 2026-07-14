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
