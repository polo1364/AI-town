import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-konva', () => ({
  Shape: () => null,
  Stage: ({ children, onMouseDown, onMouseMove, onMouseUp, onWheel, scaleX = 1, x = 0, y = 0 }: {
    children: ReactNode
    onMouseDown(event: unknown): void
    onMouseMove(event: unknown): void
    onMouseUp(event: unknown): void
    onWheel(event: unknown): void
    scaleX?: number
    x?: number
    y?: number
  }) => {
    const eventFor = (clientX: number, clientY: number, deltaY = 0) => {
      const stage = {
        getPointerPosition: () => ({ x: clientX, y: clientY }),
        getStage: () => stage,
        scaleX: () => scaleX,
        scaleY: () => scaleX,
        x: () => x,
        y: () => y,
      }
      return { evt: { deltaY, preventDefault() {} }, target: stage }
    }
    return (
      <div
        data-scale={String(scaleX)}
        data-testid="stage"
        onMouseDown={(event) => onMouseDown(eventFor(event.clientX, event.clientY))}
        onMouseMove={(event) => onMouseMove(eventFor(event.clientX, event.clientY))}
        onMouseUp={(event) => onMouseUp(eventFor(event.clientX, event.clientY))}
        onWheel={(event) => onWheel(eventFor(event.clientX, event.clientY, event.deltaY))}
      >{children}</div>
    )
  },
  Layer: ({ children, imageSmoothingEnabled, name }: { children: ReactNode; imageSmoothingEnabled?: boolean; name?: string }) => (
    <div data-image-smoothing={String(imageSmoothingEnabled)} data-testid={`layer-${name}`}>{children}</div>
  ),
  Group: ({
    children,
    draggable,
    id,
    onClick,
    onDragEnd,
    onDragStart,
  }: {
    children: ReactNode
    draggable: boolean
    id: string
    onClick(): void
    onDragEnd(event: unknown): void
    onDragStart(event: unknown): void
  }) => (
    <button
      data-draggable={String(draggable)}
      data-testid={`object-${id}`}
      onClick={onClick}
      onMouseDown={() => onDragStart({ target: { x: () => 24, y: () => 24 } })}
      onMouseUp={() => onDragEnd({ target: { x: () => 48, y: () => 24 } })}
      type="button"
    >{children}</button>
  ),
  Image: () => <span />,
  Line: () => <span />,
  Rect: ({ dash, height, width, x, y }: { dash?: number[]; height?: number; width?: number; x?: number; y?: number }) => (
    <span
      data-height={height}
      data-testid={dash ? 'selection-rect' : undefined}
      data-width={width}
      data-x={x}
      data-y={y}
    />
  ),
  Text: ({ text }: { text: string }) => <span data-testid="konva-text">{text}</span>,
}))

vi.mock('./assetImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./assetImage')>()
  const useAssetImage = vi.fn((): HTMLImageElement | null => null)
  // 測試裡「沒有圖」一律代表載入失敗。
  return { ...actual, useAssetImage, useAssetImageState: (src: string) => { const image = (useAssetImage as (src: string) => HTMLImageElement | null)(src); return { image, failed: !image } } }
})

afterEach(cleanup)

import { getAsset } from '../assets/manifest'
import App from '../app/App'
import type { MapProject } from '../domain/mapProject'
import { useEditorStore } from '../editor/editorStore'
import { loadAssetImage, loadSharedAssetImage, useAssetImage } from './assetImage'
import {
  brushTileKeys,
  eraseTerrain,
  floodFillTerrain,
  paintTerrain,
  rectangleTileKeys,
  snapToHalfGrid,
} from './terrainTools'
import { EditorCanvas } from './EditorCanvas'
import { groupOriginToObjectPosition } from './objectLayerUtils'

describe('canvas coordinates and assets', () => {
  it('snaps pixels to integer half-grid coordinates', () => {
    expect(snapToHalfGrid(31, 24)).toBe(3)
    expect(snapToHalfGrid(-7, 24)).toBe(-1)
  })

  it('removes transformed bounds offsets when converting a dragged group origin', () => {
    expect(groupOriginToObjectPosition({ x: 24, y: 36 }, { x: -2, y: -1 }, 24)).toEqual({ x: 4, y: 4 })
  })

  it('returns a safe placeholder for an unknown asset', () => {
    expect(getAsset('missing').kind).toBe('placeholder')
  })

  it('falls back when an asset image cannot load', async () => {
    const image = { onload: null, onerror: null, src: '' } as unknown as HTMLImageElement
    const loading = loadAssetImage('/missing.svg', () => image)
    image.onerror?.(new Event('error'))
    await expect(loading).resolves.toBeNull()
  })

  it('shares concurrent loads for the same asset source', async () => {
    const image = { onload: null, onerror: null, src: '' } as unknown as HTMLImageElement
    const createImage = vi.fn(() => image)
    const firstLoad = loadSharedAssetImage('/shared.png', createImage)
    const secondLoad = loadSharedAssetImage('/shared.png', createImage)
    expect(firstLoad).toBe(secondLoad)
    expect(createImage).toHaveBeenCalledTimes(1)
    image.onload?.(new Event('load'))
    await expect(firstLoad).resolves.toBe(image)
  })
})

describe('terrain tools', () => {
  it('collects each brushed tile once', () => {
    expect(brushTileKeys([
      { x: 1, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
    ])).toEqual(['1,2', '2,2'])
  })

  it('fills an inclusive rectangle regardless of drag direction', () => {
    expect(rectangleTileKeys({ x: 2, y: 1 }, { x: 1, y: 0 })).toEqual([
      '1,0', '2,0', '1,1', '2,1',
    ])
  })

  it('builds reversible paint and erase patches', () => {
    const tiles = { '0,0': 'grass', '1,0': 'road' }

    expect(paintTerrain(tiles, ['0,0', '2,0'], 'road')).toEqual({
      before: { '0,0': 'grass', '2,0': undefined },
      after: { '0,0': 'road', '2,0': 'road' },
    })
    expect(eraseTerrain(tiles, ['0,0', '2,0'])).toEqual({
      before: { '0,0': 'grass' },
      after: { '0,0': undefined },
    })
  })

  it('flood fills only the connected matching region inside scene bounds', () => {
    const tiles = {
      '0,0': 'grass', '1,0': 'grass', '2,0': 'road',
      '0,1': 'grass', '1,1': 'road', '2,1': 'grass',
    }

    expect(floodFillTerrain(tiles, { x: 0, y: 0 }, 'sand', 3, 2)).toEqual({
      before: { '0,0': 'grass', '1,0': 'grass', '0,1': 'grass' },
      after: { '0,0': 'sand', '1,0': 'sand', '0,1': 'sand' },
    })
  })
})

function fixtureProject(locked = false): MapProject {
  return {
    schemaVersion: 1,
    projectId: 'project',
    name: 'Canvas fixture',
    gridSize: 24,
    assetPackIds: ['table'],
    scenes: [
      {
        id: 'outdoor', name: 'Outdoor', kind: 'outdoor', width: 20, height: 15,
        tileLayers: [{ id: 'ground', name: 'Ground', tiles: { '0,0': 'grass' } }],
        objects: [{
          id: 'table', assetId: 'table', name: 'Table', position: { x: 2, y: 2 },
          layerId: 'objects', visible: true, locked, collision: [], interaction: null, rotation: 0,
        }],
        spawnPoints: [], portals: [],
      },
      {
        id: 'indoor', name: 'Indoor', kind: 'indoor', width: 20, height: 15,
        tileLayers: [], objects: [], spawnPoints: [], portals: [],
      },
    ],
  }
}

function missingAssetProject(): MapProject {
  const project = fixtureProject()
  project.scenes[0].tileLayers[0].tiles = { '0,0': 'missing-terrain' }
  project.scenes[0].objects[0].assetId = 'missing-object'
  return project
}

describe('canvas interaction', () => {
  beforeEach(() => {
    vi.mocked(useAssetImage).mockReturnValue(null)
    useEditorStore.getState().loadProject(fixtureProject())
  })

  it('keeps mobile tools modal keyboard focus inside controls and closes on Escape', () => {
    const close = vi.fn()
    render(<EditorCanvas activeAssetId="grass" toolsOpen onToolsClose={close} />)
    const dialog = screen.getByRole('dialog', { name: '繪圖工具與路徑' })
    const closeButton = screen.getByRole('button', { name: '關閉工具' })
    expect(closeButton).toHaveFocus()
    const lastControl = screen.getByRole('combobox', { name: 'Preview interaction' })
    lastControl.focus()
    fireEvent.keyDown(lastControl, { key: 'Tab' })
    expect(closeButton).toHaveFocus()
    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true })
    expect(lastControl).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(close).toHaveBeenCalledOnce()
    expect(useEditorStore.getState().past).toHaveLength(0)
  })

  it('selects a mobile drawing tool without adding a project command', () => {
    const close = vi.fn()
    render(<EditorCanvas activeAssetId="grass" toolsOpen onToolsClose={close} />)
    fireEvent.click(screen.getByRole('button', { name: 'brush' }))
    expect(screen.getByRole('button', { name: 'brush' })).toHaveAttribute('aria-pressed', 'true')
    expect(close).toHaveBeenCalledOnce()
    expect(useEditorStore.getState().past).toHaveLength(0)
  })

  it('renders dedicated terrain, object, selection, and diagnostic layers', () => {
    render(<EditorCanvas activeAssetId="grass" />)

    expect(screen.getByTestId('layer-terrain')).toBeTruthy()
    expect(screen.getByTestId('layer-objects')).toBeTruthy()
    expect(screen.getByTestId('layer-selection-diagnostics')).toBeTruthy()
    expect(screen.getByTestId('layer-terrain').getAttribute('data-image-smoothing')).toBe('true')
    expect(screen.getByTestId('layer-objects').getAttribute('data-image-smoothing')).toBe('false')
  })

  it('fits selection to the proportional sprite while preserving the rotated footprint alignment', () => {
    const project = fixtureProject()
    project.scenes[0].objects[0].assetId = 'cafe-sofa'
    project.scenes[0].objects[0].position = { x: 20, y: 20 }
    project.scenes[0].objects[0].rotation = 90
    useEditorStore.getState().loadProject(project)
    useEditorStore.getState().selectObject('table')

    render(<EditorCanvas activeAssetId="grass" />)

    const selection = screen.getByTestId('selection-rect')
    expect(selection.getAttribute('data-width')).toBe(String(getAsset('cafe-sofa').visualSizeByRotation?.[90]?.width))
    expect(selection.getAttribute('data-height')).toBe(String(8 * 12))
    expect(Number(selection.getAttribute('data-x')) + Number(selection.getAttribute('data-width')) / 2).toBe(16 * 12)
    expect(Number(selection.getAttribute('data-y')) + Number(selection.getAttribute('data-height'))).toBe(32 * 12)
  })

  it('labels known terrain and object assets when their images fail', () => {
    render(<EditorCanvas activeAssetId="grass" />)

    expect(screen.getByTestId('layer-terrain').textContent).toContain('grass')
    expect(screen.getByTestId('layer-objects').textContent).toContain('table')
  })

  it('labels unknown terrain and object asset IDs', () => {
    useEditorStore.getState().loadProject(missingAssetProject())
    render(<EditorCanvas activeAssetId="grass" />)

    expect(screen.getByTestId('layer-terrain').textContent).toContain('missing-terrain')
    expect(screen.getByTestId('layer-objects').textContent).toContain('missing-object')
  })

  it('keeps unknown asset labels after the placeholder image loads', () => {
    vi.mocked(useAssetImage).mockReturnValue({} as HTMLImageElement)
    useEditorStore.getState().loadProject(missingAssetProject())
    render(<EditorCanvas activeAssetId="grass" />)

    expect(screen.getByTestId('layer-terrain').textContent).toContain('missing-terrain')
    expect(screen.getByTestId('layer-objects').textContent).toContain('missing-object')
  })

  it('commits a drag end as one snapped command', () => {
    render(<EditorCanvas activeAssetId="grass" />)
    const object = screen.getByTestId('object-table')

    fireEvent.mouseDown(object)
    fireEvent.mouseUp(object)

    expect(useEditorStore.getState().project.scenes[0].objects[0].position).toEqual({ x: 4, y: 2 })
    expect(useEditorStore.getState().past).toHaveLength(1)
  })

  it('does not make locked objects draggable', () => {
    useEditorStore.getState().loadProject(fixtureProject(true))
    render(<EditorCanvas activeAssetId="grass" />)

    expect(screen.getByTestId('object-table').getAttribute('data-draggable')).toBe('false')
  })

  it('commits a brush stroke as one terrain command', () => {
    render(<EditorCanvas activeAssetId="grass" />)
    fireEvent.click(screen.getByRole('button', { name: 'brush' }))
    const stage = screen.getByTestId('stage')

    fireEvent.mouseDown(stage, { clientX: 24, clientY: 24 })
    fireEvent.mouseMove(stage, { clientX: 48, clientY: 24 })
    fireEvent.mouseUp(stage, { clientX: 48, clientY: 24 })

    expect(useEditorStore.getState().project.scenes[0].tileLayers[0].tiles).toMatchObject({
      '1,1': 'grass',
      '2,1': 'grass',
    })
    expect(useEditorStore.getState().past).toHaveLength(1)
  })

  it('zooms the stage around the pointer', () => {
    render(<EditorCanvas activeAssetId="grass" />)
    const stage = screen.getByTestId('stage')

    fireEvent.wheel(stage, { clientX: 120, clientY: 120, deltaY: -1 })

    expect(screen.getByTestId('stage').getAttribute('data-scale')).toBe('1.1')
  })

  it('replaces the application canvas placeholder with the editor canvas', () => {
    render(<App />)

    expect(screen.getByRole('toolbar', { name: 'Terrain tools' })).toBeTruthy()
    expect(document.querySelector('.canvas-placeholder')).toBeNull()
  })
})
