/// <reference types="node" />
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import baseline from './__fixtures__/pre-workshop.json'
import { assets } from './manifest'
import { createCafeProject } from '../domain/cafeProject'
import type { MapProject } from '../domain/mapProject'
import { mapProjectSchema } from '../domain/mapProjectSchema'
import { batchCommands, moveObject, paintTiles, updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import { exportProject, importProject } from '../persistence/projectFiles'
import { buildWalkGrid, findPath } from '../preview/navigation'

function navigationFingerprint(project: MapProject): string {
  const navigation = project.scenes.map((scene) => {
    const grid = buildWalkGrid(scene, assets)
    return {
      grid,
      paths: scene.spawnPoints.flatMap((spawn) => scene.objects
        .filter((object) => object.interaction)
        .map((object) => ({
          spawn: spawn.id,
          object: object.id,
          result: findPath(grid, spawn.position, object.interaction!.standAt),
        }))),
    }
  })
  return createHash('sha256').update(JSON.stringify(navigation)).digest('hex')
}

describe('pre-workshop project compatibility', () => {
  it('preserves every saved asset ID, geometry, collision and supported direction', () => {
    const legacyIds = new Set(baseline.assets.map(({ id }) => id))
    expect(assets.filter(({ id }) => legacyIds.has(id)).map(({ id, category, sizeInHalfGrid, anchor, defaultCollision, directionalSources }) => ({
      id, category, sizeInHalfGrid, anchor, defaultCollision,
      rotations: directionalSources ? Object.keys(directionalSources) : [],
    }))).toEqual(baseline.assets)
  })

  it('keeps the original default scene layout and complete navigation result', () => {
    const project = createCafeProject('workshop-compatibility')
    expect(project).toEqual(baseline.project)
    expect(navigationFingerprint(project)).toBe(baseline.initialNavigationHash)
  })

  it('round trips an actual old project without changing its data', async () => {
    const project = await importProject(JSON.stringify(baseline.project))
    expect(JSON.parse(exportProject(project))).toEqual(baseline.project)
  })

  it('matches old edit results, navigation, undo and redo for the same commands', () => {
    const project = mapProjectSchema.parse(baseline.project)
    const chair = project.scenes[1].objects.find(({ assetId }) => assetId === 'cafe-chair')!
    const sequence = batchCommands('Compatibility sequence', [
      moveObject('cafe-interior', chair.id, chair.position, { x: 22, y: 30 }),
      updateObject('cafe-interior', chair.id, { rotation: 0 }, { rotation: 90 }),
      paintTiles('town-square', 'terrain', { '0,0': undefined, '1,0': undefined }, { '0,0': 'grass', '1,0': 'road' }),
    ])
    useEditorStore.getState().loadProject(project)
    useEditorStore.getState().execute(sequence)
    expect(useEditorStore.getState().project).toEqual(baseline.after)
    expect(navigationFingerprint(useEditorStore.getState().project)).toBe(baseline.afterNavigationHash)
    expect(useEditorStore.getState().past).toHaveLength(1)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().project).toEqual(baseline.project)
    useEditorStore.getState().redo()
    expect(useEditorStore.getState().project).toEqual(baseline.after)
  })
})
