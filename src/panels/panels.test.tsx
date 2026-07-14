import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import App from '../app/App'
import type { MapProject } from '../domain/mapProject'
import { useEditorStore } from '../editor/editorStore'

function fixtureProject(): MapProject {
  return {
    schemaVersion: 1,
    projectId: 'project',
    name: 'Fixture',
    gridSize: 24,
    assetPackIds: ['furniture'],
    scenes: [
      {
        id: 'outdoor',
        name: 'Outdoor',
        kind: 'outdoor',
        width: 20,
        height: 15,
        tileLayers: [],
        objects: [{
          id: 'table',
          assetId: 'table-asset',
          name: 'Table',
          position: { x: 2, y: 2 },
          layerId: 'objects',
          visible: true,
          locked: false,
          collision: [],
          interaction: null,
        }],
        spawnPoints: [],
        portals: [],
      },
      {
        id: 'indoor',
        name: 'Indoor',
        kind: 'indoor',
        width: 20,
        height: 15,
        tileLayers: [],
        objects: [],
        spawnPoints: [],
        portals: [],
      },
    ],
  }
}

beforeEach(() => {
  useEditorStore.getState().loadProject(fixtureProject())
})

afterEach(cleanup)

describe('responsive editor panels', () => {
  it('renders the three accessible desktop regions', () => {
    render(<App />)

    expect(screen.getByRole('complementary', { name: '素材庫' })).not.toBeNull()
    expect(screen.getByRole('main', { name: '地圖畫布' })).not.toBeNull()
    expect(screen.getByRole('complementary', { name: '圖層與屬性' })).not.toBeNull()
  })

  it('selects assets and dispatches reversible object edits', () => {
    render(<App />)

    const asset = screen.getByRole('button', { name: '選取素材 table-asset' })
    fireEvent.click(asset)
    expect(asset.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('button', { name: '隱藏 Table' }))
    fireEvent.click(screen.getByRole('button', { name: '鎖定 Table' }))

    const nameInput = screen.getByRole('textbox', { name: '名稱' })
    fireEvent.change(nameInput, { target: { value: 'Dining table' } })
    fireEvent.keyDown(nameInput, { key: 'Enter' })
    fireEvent.blur(nameInput)

    const state = useEditorStore.getState()
    expect(state.project.scenes[0].objects[0]).toMatchObject({
      name: 'Dining table',
      visible: false,
      locked: true,
    })
    expect(state.past).toHaveLength(3)
  })

  it('exposes mobile panel toggles as modal drawers', () => {
    render(<App />)

    const assetsToggle = screen.getByRole('button', { name: '開啟素材庫' })
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(assetsToggle)
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('dialog', { name: '素材庫' })).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '關閉素材庫' }))
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('false')
  })
})
