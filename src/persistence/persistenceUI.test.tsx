import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MapProject } from '../domain/mapProject'
import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'

const { saveProject } = vi.hoisted(() => ({ saveProject: vi.fn(async () => undefined) }))

vi.mock('./projectRepository', () => ({ saveProject }))
vi.mock('../canvas/EditorCanvas', () => ({ EditorCanvas: () => <div>Canvas</div> }))
vi.mock('../panels/AssetLibrary', () => ({ AssetLibrary: () => <div>Assets</div> }))
vi.mock('../panels/LayerPanel', () => ({ LayerPanel: () => <div>Layers</div> }))
vi.mock('../panels/PropertyPanel', () => ({ PropertyPanel: () => <div>Properties</div> }))

import App from '../app/App'

function fixtureProject(name = 'Fixture'): MapProject {
  return {
    schemaVersion: 1, projectId: 'project-1', name, gridSize: 24, assetPackIds: [],
    scenes: [
      { id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 20, height: 15, tileLayers: [], objects: [{ id: 'table', assetId: 'table', name: 'Table', position: { x: 2, y: 2 }, layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0 }], spawnPoints: [], portals: [] },
      { id: 'indoor', name: 'Indoor', kind: 'indoor', width: 20, height: 15, tileLayers: [], objects: [], spawnPoints: [], portals: [] },
    ],
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  saveProject.mockReset().mockResolvedValue(undefined)
  useEditorStore.getState().loadProject(fixtureProject())
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('persistence UI', () => {
  it('shows truthful initial, pending, saved and failed save states', async () => {
    render(<App />)
    expect(screen.getByText('等待編輯')).toBeVisible()
    expect(screen.queryByText('已自動儲存')).not.toBeInTheDocument()
    act(() => useEditorStore.getState().loadProject(fixtureProject('First edit')))
    expect(screen.getByText('等待儲存…')).toBeVisible()
    await act(async () => vi.advanceTimersByTimeAsync(500))
    expect(screen.getByText('已自動儲存')).toBeVisible()

    saveProject.mockRejectedValueOnce(new Error('storage unavailable'))
    act(() => useEditorStore.getState().loadProject(fixtureProject('Second edit')))
    expect(screen.getByText('等待儲存…')).toBeVisible()
    expect(screen.queryByText('已自動儲存')).not.toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(500))
    expect(screen.getByText('儲存失敗')).toBeVisible()
    expect(screen.queryByText('已自動儲存')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '重試儲存' }))
    await act(async () => Promise.resolve())
    expect(screen.getByText('已自動儲存')).toBeVisible()
    expect(useEditorStore.getState().project.name).toBe('Second edit')
  })

  it('rejects an unsupported import before confirmation or replacing current edits', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    const file = new File(['{"schemaVersion":99}'], 'unsupported.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('匯入專案'), { target: { files: [file] } })
    await act(async () => vi.runAllTimersAsync())
    expect(confirm).not.toHaveBeenCalled()
    expect(useEditorStore.getState().project.name).toBe('Fixture')
    expect(screen.getByRole('alert')).toHaveTextContent('Unsupported map project')
    expect(saveProject).not.toHaveBeenCalled()
  })

  it('autosaves a committed command but not transient editor state', async () => {
    render(<App />)
    act(() => useEditorStore.getState().previewObjectMove('ghost', { x: 2, y: 2 }))
    await vi.advanceTimersByTimeAsync(500)
    expect(saveProject).not.toHaveBeenCalled()

    act(() => useEditorStore.getState().execute(
      updateObject('outdoor', 'table', { rotation: 0 }, { rotation: 90 }),
    ))
    await vi.advanceTimersByTimeAsync(499)
    expect(saveProject).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(saveProject).toHaveBeenCalledWith(expect.objectContaining({
      scenes: expect.arrayContaining([
        expect.objectContaining({
          id: 'outdoor',
          objects: expect.arrayContaining([expect.objectContaining({ id: 'table', rotation: 90 })]),
        }),
      ]),
    }))
  })

  it('asks for confirmation before replacing the active project', async () => {
    const replacement = fixtureProject('Imported')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    const file = new File([JSON.stringify(replacement)], 'map.json', { type: 'application/json' })

    fireEvent.change(screen.getByLabelText('匯入專案'), { target: { files: [file] } })
    await act(async () => vi.runAllTimersAsync())

    expect(confirm).toHaveBeenCalled()
    expect(useEditorStore.getState().project.name).toBe('Fixture')
  })

  it('preserves an imported cardinal rotation', async () => {
    const replacement = fixtureProject('Imported')
    replacement.scenes[0].objects[0].rotation = 90
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    const file = new File([JSON.stringify(replacement)], 'map.json', { type: 'application/json' })

    fireEvent.change(screen.getByLabelText('匯入專案'), { target: { files: [file] } })
    await act(async () => vi.runAllTimersAsync())

    expect(useEditorStore.getState().project.scenes[0].objects[0].rotation).toBe(90)
  })

  it('keeps failed editor state and exposes retry', async () => {
    saveProject.mockRejectedValueOnce(new Error('storage unavailable')).mockResolvedValueOnce(undefined)
    render(<App />)
    act(() => useEditorStore.getState().loadProject(fixtureProject('Changed')))
    await act(async () => vi.advanceTimersByTimeAsync(500))

    expect(useEditorStore.getState().project.name).toBe('Changed')
    expect(screen.getByText('storage unavailable')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '重試儲存' }))
    await act(async () => Promise.resolve())
    expect(saveProject).toHaveBeenCalledTimes(2)
  })
})
