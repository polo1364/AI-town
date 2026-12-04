import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createEmptyProject, type MapProject } from '../domain/mapProject'
import { createTownProject } from '../domain/townProject'
import { useEditorStore } from '../editor/editorStore'
import { assets } from '../assets/manifest'
import { buildWalkGrid, findPath } from '../preview/navigation'
import { validateProject } from '../validation/projectValidation'

vi.mock('../persistence/projectRepository', () => ({ saveProject: vi.fn(async () => undefined) }))
vi.mock('../canvas/EditorCanvas', () => ({ EditorCanvas: () => <div>Canvas</div> }))

import App from './App'

afterEach(cleanup)

function addHouse(project: MapProject) {
  useEditorStore.getState().loadProject(project)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '選取素材 town-cafe' }))
  fireEvent.click(screen.getByRole('button', { name: '放置選取素材' }))
}

describe('placing two-way town house portals', () => {
  it('adds an anchored house and a generic indoor return, and undoes the complete pair', () => {
    const original = createTownProject('portal-town')
    addHouse(original)
    const changed = useEditorStore.getState().project
    expect(validateProject(changed)).toEqual([])
    expect(changed.scenes[0].objects.at(-1)?.assetId).toBe('town-cafe')
    expect(changed.scenes[1].objects.at(-1)?.assetId).toBe('portal')
    expect(useEditorStore.getState().past).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    expect(useEditorStore.getState().project).toEqual(original)
    fireEvent.click(screen.getByRole('button', { name: '重做' }))
    expect(useEditorStore.getState().project).toEqual(changed)
  })

  it('creates usable spawn points after reserving the new house collision', () => {
    const original = createEmptyProject('No spawns')
    addHouse(original)
    const changed = useEditorStore.getState().project
    expect(validateProject(changed)).toEqual([])
    for (const scene of changed.scenes) {
      const grid = buildWalkGrid(scene, assets)
      expect(findPath(grid, scene.spawnPoints[0].position, scene.portals[0].position).path).not.toBeNull()
    }
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    expect(useEditorStore.getState().project).toEqual(original)
  })

  it('does not partially commit when the target has no room for a return portal', () => {
    const original = createTownProject('full-target')
    const target = original.scenes[1]
    target.objects.push({
      id: 'full-room', assetId: 'table', name: 'Full room', position: { x: 0, y: 0 },
      layerId: 'objects', visible: true, locked: false, rotation: 0, interaction: null,
      collision: [{ x: 0, y: 0, width: target.width * 2, height: target.height * 2 }],
    })
    addHouse(original)
    expect(useEditorStore.getState().project).toBe(original)
    expect(useEditorStore.getState().past).toHaveLength(0)
    expect(screen.getByRole('alert')).toHaveTextContent('空間')
  })

  it('does not partially commit when the return portal leaves no room for a usable spawn', () => {
    const original = createEmptyProject('No spawn space')
    original.scenes[1].width = 1
    original.scenes[1].height = 1
    addHouse(original)
    expect(useEditorStore.getState().project).toBe(original)
    expect(useEditorStore.getState().past).toHaveLength(0)
    expect(screen.getByRole('alert')).toHaveTextContent('空間')
  })
})
