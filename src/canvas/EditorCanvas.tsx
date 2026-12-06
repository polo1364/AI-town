import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Layer, Line, Rect, Stage, Text } from 'react-konva'

import { assets, getAsset, getAssetSource } from '../assets/manifest'
import type { HalfGridPoint } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
import { paintTiles } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import { buildWalkGrid, findPath } from '../preview/navigation'
import { PreviewOverlay } from '../preview/PreviewOverlay'
import { ObjectLayer } from './ObjectLayer'
import { TerrainLayer } from './TerrainLayer'
import { objectVisualBounds } from './objectVisualBounds'
import {
  brushTileKeys,
  eraseTerrain,
  floodFillTerrain,
  paintTerrain,
  rectangleTileKeys,
} from './terrainTools'

export type TerrainTool = 'pan' | 'brush' | 'rectangle' | 'erase' | 'fill'

// 自動適配與滾輪縮放共用同一個下限；不然大地圖適配到 0.35 後，第一次「縮小」反而會跳成放大。
const MIN_VIEW_SCALE = 0.35

const toolLabels: Record<TerrainTool, string> = {
  pan: '移動畫布',
  brush: '筆刷',
  rectangle: '矩形',
  erase: '橡皮擦',
  fill: '填滿',
}

interface EditorCanvasProps {
  activeAssetId: string | null
  toolsOpen?: boolean
  onToolsClose?: () => void
}

export function EditorCanvas({ activeAssetId, toolsOpen = false, onToolsClose }: EditorCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const toolsRef = useRef<HTMLElement>(null)
  const strokeRef = useRef<{ start: HalfGridPoint; points: HalfGridPoint[] } | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [tool, setTool] = useState<TerrainTool>('pan')
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const [previewSpawnId, setPreviewSpawnId] = useState('')
  const [previewObjectId, setPreviewObjectId] = useState('')
  const project = useEditorStore((state) => state.project)
  const activeSceneId = useEditorStore((state) => state.activeSceneId)
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId)
  const selectObject = useEditorStore((state) => state.selectObject)
  const execute = useEditorStore((state) => state.execute)
  const previewObjectMove = useEditorStore((state) => state.previewObjectMove)
  const commitObjectMove = useEditorStore((state) => state.commitObjectMove)
  const cancelObjectMove = useEditorStore((state) => state.cancelObjectMove)
  const scene = project.scenes.find(({ id }) => id === activeSceneId)
  const gridSize = project.gridSize
  const sceneId = scene?.id
  const sceneWidth = scene?.width ?? 0
  const sceneHeight = scene?.height ?? 0
  const terrainAssetId = activeAssetId && getAsset(activeAssetId).category === 'terrain'
    ? activeAssetId
    : 'grass'

  useEffect(() => {
    if (toolsOpen) toolsRef.current?.querySelector<HTMLElement>('button')?.focus()
  }, [toolsOpen])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const updateSize = () => setSize({
      width: Math.max(1, container.clientWidth),
      height: Math.max(1, container.clientHeight),
    })
    updateSize()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize)
      return () => window.removeEventListener('resize', updateSize)
    }
    const observer = new ResizeObserver(updateSize)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!sceneId || size.width < 100 || size.height < 100) return
    const mapWidth = sceneWidth * gridSize
    const mapHeight = sceneHeight * gridSize
    const canvasStyle = containerRef.current ? getComputedStyle(containerRef.current) : null
    const topInset = Number.parseFloat(canvasStyle?.getPropertyValue('--canvas-inset-top') ?? '') || 12
    const bottomInset = Number.parseFloat(canvasStyle?.getPropertyValue('--canvas-inset-bottom') ?? '') || 12
    const availableHeight = size.height - topInset - bottomInset
    const scale = Math.min(1, Math.max(MIN_VIEW_SCALE, Math.min(
      (size.width - 24) / mapWidth,
      availableHeight / mapHeight,
    )))
    setView({
      scale,
      x: Math.round((size.width - mapWidth * scale) / 2),
      y: topInset + Math.round((availableHeight - mapHeight * scale) / 2),
    })
  }, [gridSize, sceneHeight, sceneId, sceneWidth, size.height, size.width])

  const selectedObject = scene?.objects.find(({ id }) => id === selectedObjectId)
  const selectedAsset = selectedObject ? getAsset(selectedObject.assetId) : null
  const selectedBounds = selectedObject && selectedAsset
    ? rotatedBounds(
        selectedAsset.sizeInHalfGrid.width,
        selectedAsset.sizeInHalfGrid.height,
        selectedAsset.anchor,
        selectedObject.rotation,
      )
    : null
  const selectedVisual = selectedObject && selectedAsset
    ? objectVisualBounds(selectedAsset, selectedObject.rotation)
    : null
  const interactions = scene?.objects.filter((object) => object.interaction) ?? []
  const pathPreview = useMemo(() => {
    const spawn = scene?.spawnPoints.find(({ id }) => id === previewSpawnId)
    const target = scene?.objects.find(({ id }) => id === previewObjectId)?.interaction
    if (!scene || !spawn || !target) return { path: null, visited: [] }
    return findPath(buildWalkGrid(scene, assets), spawn.position, target.standAt)
  }, [previewObjectId, previewSpawnId, scene])
  const gridLines = useMemo(() => {
    if (!scene) return []
    const lines = []
    for (let x = 0; x <= scene.width; x += 1) {
      lines.push(<Line key={`x:${x}`} opacity={0.13} points={[x * gridSize, 0, x * gridSize, scene.height * gridSize]} stroke="#bcb292" strokeWidth={1} />)
    }
    for (let y = 0; y <= scene.height; y += 1) {
      lines.push(<Line key={`y:${y}`} opacity={0.13} points={[0, y * gridSize, scene.width * gridSize, y * gridSize]} stroke="#bcb292" strokeWidth={1} />)
    }
    return lines
  }, [gridSize, scene])

  if (!scene) return <p className="canvas-status">找不到目前場景。</p>

  const drawingTools = (
    <div aria-label="Terrain tools" className="canvas-tools" role="toolbar">
      {(['pan', 'brush', 'rectangle', 'erase', 'fill'] as const).map((candidate) => (
        <button
          aria-label={candidate}
          aria-pressed={tool === candidate}
          key={candidate}
          onClick={() => {
            setTool(candidate)
            if (toolsOpen) onToolsClose?.()
          }}
          title={toolLabels[candidate]}
          type="button"
        ><span aria-hidden="true" className="tool-glyph">{{ pan: '✥', brush: '✎', rectangle: '▧', erase: '◇', fill: '▨' }[candidate]}</span>{toolLabels[candidate]}</button>
      ))}
    </div>
  )
  const previewControls = (
    <div className="canvas-preview-panel">
      <div className="canvas-preview-title"><span aria-hidden="true">⌁</span> 路徑預覽</div>
      <label className="preview-select">出生點
        <select aria-label="Preview spawn" onChange={(event) => setPreviewSpawnId(event.target.value)} value={previewSpawnId}>
          <option value="">選擇起點</option>
          {scene.spawnPoints.map((spawn) => <option key={spawn.id} value={spawn.id}>{spawn.id}</option>)}
        </select>
      </label>
      <label className="preview-select">互動物件
        <select aria-label="Preview interaction" onChange={(event) => setPreviewObjectId(event.target.value)} value={previewObjectId}>
          <option value="">選擇目的地</option>
          {interactions.map((object) => <option key={object.id} value={object.id}>{object.name}</option>)}
        </select>
      </label>
      {previewSpawnId && previewObjectId && <p className="preview-result" role="status">{pathPreview.path ? `可抵達 · ${pathPreview.path.length} 個路徑節點` : '此路徑無法抵達'}</p>}
    </div>
  )
  const toolsDialog = toolsOpen && createPortal(
    <div className="drawer-backdrop" onMouseDown={onToolsClose}>
      <section
        aria-label="繪圖工具與路徑"
        aria-modal="true"
        className="drawer canvas-tools-drawer"
        id="tools-drawer"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            onToolsClose?.()
          }
          if (event.key !== 'Tab') return
          const controls = Array.from(toolsRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)') ?? [])
          const first = controls[0]
          const last = controls.at(-1)
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last?.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first?.focus()
          }
        }}
        onMouseDown={(event) => event.stopPropagation()}
        ref={toolsRef}
        role="dialog"
      >
        <button aria-label="關閉工具" className="drawer-close" onClick={onToolsClose} type="button">×</button>
        <p className="panel-eyebrow">WORKSHOP TOOLS</p>
        <h2>繪圖工具</h2>
        {drawingTools}
        {previewControls}
      </section>
    </div>, document.body,
  )

  const pointerTile = (stage: Konva.Stage): HalfGridPoint | null => {
    const pointer = stage.getPointerPosition()
    if (!pointer) return null
    const point = {
      x: Math.floor((pointer.x - stage.x()) / stage.scaleX() / gridSize),
      y: Math.floor((pointer.y - stage.y()) / stage.scaleY() / gridSize),
    }
    return point.x >= 0 && point.y >= 0 && point.x < scene.width && point.y < scene.height
      ? point
      : null
  }

  const finishTerrainStroke = (end: HalfGridPoint) => {
    const stroke = strokeRef.current
    strokeRef.current = null
    const layer = scene.tileLayers[0]
    if (!stroke || !layer || tool === 'pan') return
    let patch
    if (tool === 'fill') {
      patch = floodFillTerrain(layer.tiles, stroke.start, terrainAssetId, scene.width, scene.height)
    } else {
      const keys = tool === 'rectangle'
        ? rectangleTileKeys(stroke.start, end)
        : brushTileKeys([...stroke.points, end])
      patch = tool === 'erase'
        ? eraseTerrain(layer.tiles, keys)
        : paintTerrain(layer.tiles, keys, terrainAssetId)
    }
    if (Object.keys(patch.after).length > 0) {
      execute(paintTiles(scene.id, layer.id, patch.before, patch.after))
    }
  }

  return (
    <div
      className="editor-canvas"
      data-object-count={scene.objects.length}
      data-view-transform={`${view.x},${view.y},${view.scale}`}
      data-path-length={pathPreview.path?.length ?? 0}
      data-path-status={pathPreview.path ? 'found' : 'none'}
      data-selected-asset-source={selectedObject && selectedAsset
        ? getAssetSource(selectedAsset, selectedObject.rotation)
        : undefined}
      data-selected-bounds={selectedBounds
        ? `${selectedBounds.width}x${selectedBounds.height}`
        : undefined}
      data-selected-visual-bounds={selectedVisual
        ? `${selectedVisual.width * gridSize / 2}x${selectedVisual.height * gridSize / 2}`
        : undefined}
      ref={containerRef}
    >
      {toolsDialog}
      {!toolsOpen && <>
        <div className="canvas-commandbar"><span className="tool-title">建造工具</span>{drawingTools}</div>
        {previewControls}
      </>}
      <div className="canvas-readout"><span>{scene.width} × {scene.height} 格</span><span>{Math.round(view.scale * 100)}%</span><span>{toolLabels[tool]}</span></div>
      <Stage
        draggable={tool === 'pan'}
        height={size.height}
        onDragEnd={(event) => {
          if (event.target === event.target.getStage()) {
            setView((current) => ({ ...current, x: event.target.x(), y: event.target.y() }))
          }
        }}
        onMouseDown={(event) => {
          if (tool === 'pan' || event.target !== event.target.getStage()) return
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) strokeRef.current = { start: point, points: [point] }
        }}
        onMouseMove={(event) => {
          if (!strokeRef.current || tool === 'rectangle' || tool === 'fill') return
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) strokeRef.current.points.push(point)
        }}
        onMouseUp={(event) => {
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) finishTerrainStroke(point)
          else strokeRef.current = null
        }}
        onTouchEnd={(event) => {
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) finishTerrainStroke(point)
          else strokeRef.current = null
        }}
        onTouchMove={(event) => {
          if (!strokeRef.current || tool === 'rectangle' || tool === 'fill') return
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) strokeRef.current.points.push(point)
        }}
        onTouchStart={(event) => {
          if (tool === 'pan' || event.target !== event.target.getStage()) return
          const stage = event.target.getStage()
          if (!stage) return
          const point = pointerTile(stage)
          if (point) strokeRef.current = { start: point, points: [point] }
        }}
        onWheel={(event) => {
          event.evt.preventDefault()
          const stage = event.target.getStage()
          if (!stage) return
          const pointer = stage.getPointerPosition()
          if (!pointer) return
          const nextScale = Math.min(3, Math.max(MIN_VIEW_SCALE, view.scale * (event.evt.deltaY > 0 ? 0.9 : 1.1)))
          const world = { x: (pointer.x - view.x) / view.scale, y: (pointer.y - view.y) / view.scale }
          setView({
            scale: nextScale,
            x: pointer.x - world.x * nextScale,
            y: pointer.y - world.y * nextScale,
          })
        }}
        scaleX={view.scale}
        scaleY={view.scale}
        width={size.width}
        x={view.x}
        y={view.y}
      >
        <TerrainLayer gridSize={gridSize} scene={scene} />
        <ObjectLayer
          rendering="smooth"
          gridSize={gridSize}
          objects={scene.objects}
          onDragEnd={(object, position) => {
            previewObjectMove(object.id, position)
            if (position.x === object.position.x && position.y === object.position.y) cancelObjectMove()
            else commitObjectMove(scene.id, object.id, object.position, position)
          }}
          onDragMove={previewObjectMove}
          onDragStart={(object) => previewObjectMove(object.id, object.position)}
          onSelect={selectObject}
        />
        <ObjectLayer
          rendering="pixel"
          gridSize={gridSize}
          objects={scene.objects}
          onDragEnd={(object, position) => {
            previewObjectMove(object.id, position)
            if (position.x === object.position.x && position.y === object.position.y) cancelObjectMove()
            else commitObjectMove(scene.id, object.id, object.position, position)
          }}
          onDragMove={previewObjectMove}
          onDragStart={(object) => previewObjectMove(object.id, object.position)}
          onSelect={selectObject}
        />
        <PreviewOverlay gridSize={gridSize} path={pathPreview.path} visited={pathPreview.visited} />
        <Layer name="selection-diagnostics" listening={false}>
          {selectedObject && selectedVisual && (
            <Rect
              dash={[5, 3]}
              height={selectedVisual.height * gridSize / 2}
              stroke="#cc8658"
              strokeWidth={2}
              width={selectedVisual.width * gridSize / 2}
              x={(selectedObject.position.x + selectedVisual.x) * gridSize / 2}
              y={(selectedObject.position.y + selectedVisual.y) * gridSize / 2}
            />
          )}
          {gridLines}
          <Text fill="#94a3b8" fontSize={12} text={`${scene.width} × ${scene.height}`} x={8} y={8} />
        </Layer>
      </Stage>
    </div>
  )
}
