import { describe, expect, it } from 'vitest'

import { createCafeProject } from './cafeProject'

describe('createCafeProject', () => {
  it('opens on a furnished indoor cafe', () => {
    const project = createCafeProject('cafe-test')
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')

    expect(project.projectId).toBe('cafe-test')
    expect(cafe?.kind).toBe('indoor')
    expect(cafe?.objects.length).toBeGreaterThanOrEqual(15)
    expect(cafe?.objects.some(({ assetId }) => assetId === 'cafe-room-shell')).toBe(true)
    expect(cafe?.objects.every(({ position }) => (
      Number.isInteger(position.x) && Number.isInteger(position.y)
    ))).toBe(true)
  })
})
