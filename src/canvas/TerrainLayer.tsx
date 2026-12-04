import { Fragment, memo, useEffect, useMemo, useState } from 'react'
import { Layer, Rect, Shape, Text } from 'react-konva'

import { getAsset } from '../assets/manifest'
import type { MapScene } from '../domain/mapProject'
import { useAssetImage } from './assetImage'
import { terrainContours } from './terrainContours'

interface TerrainLayerProps {
  scene: MapScene
  gridSize: number
  animateWater?: boolean
  backgroundColor?: string
}

// 河岸由整格資料組成，額外鬆弛讓階梯變成連續曲線；道路與室內維持原本的方正輪廓。
const WATER_RELAX_PASSES = 12

const SmoothTerrainRegion = memo(function SmoothTerrainRegion({ assetId, gridSize, keys, bounds }: { assetId: string; gridSize: number; keys: readonly string[]; bounds?: { width: number; height: number } }) {
  const asset = getAsset(assetId)
  const image = useAssetImage(asset.src)
  const relax = assetId === 'town-water' ? WATER_RELAX_PASSES : 0
  const contours = useMemo(() => terrainContours(keys, gridSize, 2, { relax, bounds }), [gridSize, keys, relax, bounds])
  return <>
    {contours.map((points, index) => <Shape key={`${assetId}:${index}`} listening={false}
      fill={image ? undefined : '#7f1d1d'}
      fillPatternImage={image ?? undefined}
      fillPatternScale={image ? { x: gridSize * 1.5 / image.width, y: gridSize * 1.5 / image.height } : undefined}
      sceneFunc={(context, shape) => {
        context.beginPath()
        context.moveTo(points[0].x, points[0].y)
        for (let point = 0; point < points.length; point += 1) {
          const current = points[point]
          const next = points[(point + 1) % points.length]
          context.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
        }
        context.closePath()
        context.fillStrokeShape(shape)
      }} />)}
    {(!image || asset.kind === 'placeholder') && keys.map((key) => {
      const [x, y] = key.split(',').map(Number)
      return <Text key={`${assetId}:${key}:label`} x={x * gridSize} y={y * gridSize} align="center" ellipsis fill="#fee2e2" fontSize={7} height={gridSize} listening={false} padding={2} text={assetId} verticalAlign="middle" width={gridSize} wrap="none" />
    })}
  </>
})

export function TerrainLayer({ scene, gridSize, animateWater = false, backgroundColor }: TerrainLayerProps) {
  const bounds = useMemo(() => ({ width: scene.width, height: scene.height }), [scene.width, scene.height])
  if (!animateWater) return <Layer imageSmoothingEnabled name="terrain" listening={false}>
    {backgroundColor && <Rect x={0} y={0} width={scene.width * gridSize} height={scene.height * gridSize} fill={backgroundColor} listening={false} shadowColor="#485b2e" shadowBlur={16} shadowOffsetY={6} shadowOpacity={0.18} />}
    {scene.tileLayers.map((layer) => <SmoothTerrainTileLayer key={layer.id} gridSize={gridSize} tiles={layer.tiles} bounds={bounds} />)}
  </Layer>
  return <Layer imageSmoothingEnabled name="terrain" listening={false}>
    {backgroundColor && <Rect x={0} y={0} width={scene.width * gridSize} height={scene.height * gridSize} fill={backgroundColor} listening={false} shadowColor="#485b2e" shadowBlur={16} shadowOffsetY={6} shadowOpacity={0.18} />}
    {scene.tileLayers.map((tileLayer) => {
      const entries = Object.entries(tileLayer.tiles)
      const water = entries.filter(([, assetId]) => assetId === 'town-water')
      const staticTiles = entries.filter(([, assetId]) => assetId !== 'town-water')
      return <Fragment key={tileLayer.id}>
        {/* 河岸平滑後水面會比原本的格子內縮，水格底下先鋪草地，避免露出底色。 */}
        {staticTiles.length > 0 && <SmoothTerrainTileLayer gridSize={gridSize} tiles={{ ...Object.fromEntries(water.map(([key]) => [key, 'town-grass'])), ...Object.fromEntries(staticTiles) }} bounds={bounds} />}
        {water.length > 0 && <WaterOverlay gridSize={gridSize} tiles={water} bounds={bounds} />}
      </Fragment>
    })}
  </Layer>
}

function SmoothTerrainTileLayer({ gridSize, tiles, bounds }: { gridSize: number; tiles: Record<string, string>; bounds: { width: number; height: number } }) {
  const groups = useMemo(() => {
    const result = new Map<string, string[]>()
    for (const [key, assetId] of Object.entries(tiles)) result.set(assetId, [...(result.get(assetId) ?? []), key])
    return [...result]
  }, [tiles])
  return <>{groups.map(([assetId, keys]) => <SmoothTerrainRegion key={assetId} assetId={assetId} gridSize={gridSize} keys={keys} bounds={bounds} />)}</>
}

function WaterOverlay({ gridSize, tiles, bounds }: {
  gridSize: number
  tiles: Array<[string, string]>
  bounds: { width: number; height: number }
}) {
  const keys = useMemo(() => tiles.map(([key]) => key), [tiles])
  const [flow, setFlow] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setFlow((current) => (current + 2) % 64), 600)
    return () => window.clearInterval(timer)
  }, [])
  const points = useMemo(() => keys.map((key) => {
    const [x, y] = key.split(',').map(Number)
    return [x, y] as [number, number]
  }), [keys])
  if (!points.length) return null
  const centerX = points.reduce((sum, [x]) => sum + x, 0) / points.length * gridSize
  const minY = Math.min(...points.map(([, y]) => y)) * gridSize
  const maxY = (Math.max(...points.map(([, y]) => y)) + 1) * gridSize
  return <>
    <SmoothTerrainRegion assetId="town-water" gridSize={gridSize} keys={keys} bounds={bounds} />
      <Shape listening={false} sceneFunc={(context) => {
        context.beginPath()
        context.moveTo(centerX, minY)
        context.bezierCurveTo(centerX - gridSize * 1.5, minY + (maxY - minY) / 3, centerX + gridSize * 1.5, minY + 2 * (maxY - minY) / 3, centerX, maxY)
        context.setAttr('strokeStyle', '#e9f3db')
        context.setAttr('lineWidth', 1.5)
        context.setAttr('lineCap', 'round')
        context.setLineDash([18, 64])
        context.setAttr('lineDashOffset', -flow)
        context.stroke()
      }} />
  </>
}
