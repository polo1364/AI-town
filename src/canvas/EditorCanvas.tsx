import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  brushTileKeys,
  eraseTerrain,
  floodFillTerrain,
  paintTerrain,
  rectangleTileKeys,
} from './terrainTools'

export type TerrainTool = 'pan' | 'brush' | 'rectangle' | 'erase' | 'fill'

const toolLabels: Record<TerrainTool, string> = {
  pan: '移動畫布',
  brush: '筆刷',
  rectangle: '矩形',
  erase: '橡皮擦',
  fill: '填滿',
}

interface EditorCanvasProps {
  activeAssetId: string | null
}

export function snapToHalfGrid(pixel: number, gridSize: number): number {
  return Math.round(pixel / (gridSize / 2))
}

export function EditorCanvas({ activeAssetId }: EditorCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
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
  const terrainAssetId = activeAssetId && getAsset(activeAssetId).category === 'terrain'
    ? activeAssetId
    : 'grass'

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
    if (!scene || size.width < 100 || size.height < 100) return
    const sceneWidth = scene.width * gridSize
    const sceneHeight = scene.height * gridSize
    const scale = Math.min(1, Math.max(0.35, Math.min(
      (size.width - 24) / sceneWidth,
      (size.height - 24) / sceneHeight,
    )))
    setView({
      scale,
      x: Math.round((size.width - sceneWidth * scale) / 2),
      y: Math.round((size.height - sceneHeight * scale) / 2),
    })
  }, [gridSize, scene?.id, scene?.height, scene?.width, size.height, size.width])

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
      lines.push(<Line key={`x:${x}`} opacity={0.28} points={[x * gridSize, 0, x * gridSize, scene.height * gridSize]} stroke="#8f8a78" strokeWidth={1} />)
    }
    for (let y = 0; y <= scene.height; y += 1) {
      lines.push(<Line key={`y:${y}`} opacity={0.28} points={[0, y * gridSize, scene.width * gridSize, y * gridSize]} stroke="#8f8a78" strokeWidth={1} />)
    }
    return lines
  }, [gridSize, scene])

  if (!scene) return <p className="canvas-status">Scene unavailable.</p>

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
      data-path-length={pathPreview.path?.length ?? 0}
      data-path-status={pathPreview.path ? 'found' : 'none'}
      data-selected-asset-source={selectedObject && selectedAsset
        ? getAssetSource(selectedAsset, selectedObject.rotation)
        : undefined}
      data-selected-bounds={selectedBounds
        ? `${selectedBounds.width}x${selectedBounds.height}`
        : undefined}
      ref={containerRef}
    >
      <div aria-label="Terrain tools" className="canvas-tools" role="toolbar">
        {(['pan', 'brush', 'rectangle', 'erase', 'fill'] as const).map((candidate) => (
          <button
            aria-label={candidate}
            aria-pressed={tool === candidate}
            key={candidate}
            onClick={() => setTool(candidate)}
            type="button"
          >{toolLabels[candidate]}</button>
        ))}
        <label className="preview-select">出生點
          <select aria-label="Preview spawn" onChange={(event) => setPreviewSpawnId(event.target.value)} value={previewSpawnId}>
            <option value="">None</option>
            {scene.spawnPoints.map((spawn) => <option key={spawn.id} value={spawn.id}>{spawn.id}</option>)}
          </select>
        </label>
        <label className="preview-select">互動
          <select aria-label="Preview interaction" onChange={(event) => setPreviewObjectId(event.target.value)} value={previewObjectId}>
            <option value="">None</option>
            {interactions.map((object) => <option key={object.id} value={object.id}>{object.name}</option>)}
          </select>
        </label>
      </div>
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
          const nextScale = Math.min(3, Math.max(0.5, view.scale * (event.evt.deltaY > 0 ? 0.9 : 1.1)))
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
        <Layer name="selection" listening={false}>
          {selectedObject && selectedBounds && (
            <Rect
              dash={[5, 3]}
              height={selectedBounds.height * gridSize / 2}
              stroke="#4ca996"
              strokeWidth={2}
              width={selectedBounds.width * gridSize / 2}
              x={(selectedObject.position.x + selectedBounds.x) * gridSize / 2}
              y={(selectedObject.position.y + selectedBounds.y) * gridSize / 2}
            />
          )}
        </Layer>
        <Layer name="diagnostics" listening={false}>
          {gridLines}
          <Text fill="#94a3b8" fontSize={12} text={`${scene.width} × ${scene.height}`} x={8} y={8} />
        </Layer>
      </Stage>
    </div>
  )
}
