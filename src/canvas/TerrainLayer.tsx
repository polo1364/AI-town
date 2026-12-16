import { memo, useEffect, useMemo, useState } from 'react'
import { Layer, Rect, Shape, Text } from 'react-konva'

import { getAsset } from '../assets/manifest'
import type { MapScene } from '../domain/mapProject'
import { useAssetImageState } from './assetImage'
import { terrainContours } from './terrainContours'

interface TerrainLayerProps {
  scene: MapScene
  gridSize: number
  animateWater?: boolean
  backgroundColor?: string
}

// 河岸由整格資料組成，額外鬆弛讓階梯變成連續曲線；道路與室內維持原本的方正輪廓。
const WATER_RELAX_PASSES = 12
// 沙灘、森林地面這類「自然地形」也一樣鬆弛成柔和的曲線；它們先畫，道路再壓在上面，路口才會方正乾淨。
const SOFT_RELAX_PASSES: Record<string, number> = { 'town-sand': 10, 'town-forest-floor': 6 }
// 紋理以格數決定重複週期，擴建時既有街區的鋪面比例不變。
const PATTERN_CELLS: Record<string, number> = {
  'town-grass': 5, 'town-path': 4, 'town-water': 5, 'town-room-floor': 3,
}

const SmoothTerrainRegion = memo(function SmoothTerrainRegion({ assetId, gridSize, keys, bounds }: { assetId: string; gridSize: number; keys: readonly string[]; bounds?: { width: number; height: number } }) {
  const asset = getAsset(assetId)
  const patternSize = gridSize * (PATTERN_CELLS[assetId] ?? 1.5)
  // 載入中先不畫（底色會露出來）；確定載入失敗才畫成暗紅色並標出素材名稱。
  const { image, failed } = useAssetImageState(asset.src)
  const relax = assetId === 'town-water' ? WATER_RELAX_PASSES : SOFT_RELAX_PASSES[assetId] ?? 0
  const contours = useMemo(() => terrainContours(keys, gridSize, 2, { relax, bounds }), [gridSize, keys, relax, bounds])
  return <>
    {/* 同一種地形的所有輪廓畫成一個圖形、用奇偶規則填色：被路圍起來的草地（輪廓裡的洞）才不會被填成路。 */}
    {contours.length > 0 && <Shape listening={false} fillRule="evenodd"
      fill={image ? undefined : failed ? '#7f1d1d' : 'transparent'}
      fillPatternImage={image ?? undefined}
      fillPatternScale={image ? { x: patternSize / image.width, y: patternSize / image.height } : undefined}
      stroke={assetId === 'town-water' ? '#947038' : assetId === 'town-path' ? '#cc984e' : undefined}
      strokeWidth={gridSize * (assetId === 'town-water' ? 0.18 : 0.06)}
      sceneFunc={(context, shape) => {
        context.beginPath()
        for (const points of contours) {
          context.moveTo(points[0].x, points[0].y)
          for (let point = 0; point < points.length; point += 1) {
            const current = points[point]
            const next = points[(point + 1) % points.length]
            context.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
          }
          context.closePath()
        }
        context.fillStrokeShape(shape)
      }} />}
    {(failed || asset.kind === 'placeholder') && keys.map((key) => {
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
    {scene.tileLayers.map((tileLayer) => <AnimatedTileLayer key={tileLayer.id} gridSize={gridSize} tiles={tileLayer.tiles} bounds={bounds} />)}
  </Layer>
}

/** 有流水的地形圖層：水面另外畫；水格底下先鋪「離它最近的岸邊地形」，湖岸平滑內縮後露出來的是沙灘、河岸是草地。 */
function AnimatedTileLayer({ gridSize, tiles, bounds }: { gridSize: number; tiles: Record<string, string>; bounds: { width: number; height: number } }) {
  const { water, underlay } = useMemo(() => {
    const waterTiles = Object.entries(tiles).filter(([, assetId]) => assetId === 'town-water')
    return { water: waterTiles, underlay: { ...tiles, ...shoreUnderlay(tiles) } }
  }, [tiles])
  return <>
    <SmoothTerrainTileLayer gridSize={gridSize} tiles={underlay} bounds={bounds} />
    {water.length > 0 && <WaterOverlay gridSize={gridSize} tiles={water} bounds={bounds} />}
  </>
}

/** 每個水格換成離它最近的非水地形（由岸邊往水裡一圈圈擴散）。 */
function shoreUnderlay(tiles: Record<string, string>) {
  const result: Record<string, string> = {}
  let frontier = Object.entries(tiles).filter(([, assetId]) => assetId !== 'town-water')
  const filled = (key: string) => tiles[key] !== 'town-water' || key in result
  while (frontier.length) {
    const next: Array<[string, string]> = []
    for (const [key, assetId] of frontier) {
      const [x, y] = key.split(',').map(Number)
      for (const neighbor of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]) {
        if (!(neighbor in tiles) || filled(neighbor)) continue
        result[neighbor] = assetId
        next.push([neighbor, assetId])
      }
    }
    frontier = next
  }
  for (const [key, assetId] of Object.entries(tiles)) if (assetId === 'town-water' && !(key in result)) result[key] = 'town-grass'
  return result
}

function SmoothTerrainTileLayer({ gridSize, tiles, bounds }: { gridSize: number; tiles: Record<string, string>; bounds: { width: number; height: number } }) {
  const groups = useMemo(() => {
    const result = new Map<string, string[]>()
    for (const [key, assetId] of Object.entries(tiles)) {
      const keys = result.get(assetId)
      if (keys) keys.push(key)
      else result.set(assetId, [key])
    }
    const entries = [...result]
    // 有草地時：草地鋪滿整張圖當底，自然地形（柔和邊緣）疊在上面，道路等方正地形最後壓上去。
    if (!result.has('town-grass')) return entries
    const soft = entries.filter(([assetId]) => assetId in SOFT_RELAX_PASSES)
    const hard = entries.filter(([assetId]) => assetId !== 'town-grass' && !(assetId in SOFT_RELAX_PASSES))
    return [['town-grass', Object.keys(tiles)] as [string, string[]], ...soft, ...hard]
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
  // 水面的波光：零星幾道短短的亮紋，只畫在不靠岸的水格裡，順著水流慢慢往下漂、淡入淡出。
  // （以前是沿著河心畫一條白色虛線，看起來像馬路的分隔線，而且不跟著河道彎。）
  const ripples = useMemo(() => {
    const water = new Set(keys)
    const noise = (x: number, y: number, salt: number) => { const n = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453; return n - Math.floor(n) }
    return points
      .filter(([x, y]) => water.has(`${x - 1},${y}`) && water.has(`${x + 1},${y}`) && water.has(`${x},${y + 1}`) && noise(x, y, 0) < 0.11)
      .map(([x, y]) => ({ x: (x + 0.2 + noise(x, y, 1) * 0.3) * gridSize, y: y * gridSize, width: (0.3 + noise(x, y, 2) * 0.25) * gridSize, phase: noise(x, y, 3) }))
  }, [keys, points, gridSize])
  if (!points.length) return null
  return <>
    <SmoothTerrainRegion assetId="town-water" gridSize={gridSize} keys={keys} bounds={bounds} />
      <Shape listening={false} sceneFunc={(context) => {
        context.setAttr('strokeStyle', '#e9f3db')
        context.setAttr('lineWidth', 1.2)
        context.setAttr('lineCap', 'round')
        for (const ripple of ripples) {
          const drift = (flow / 64 + ripple.phase) % 1
          context.setAttr('globalAlpha', Math.sin(drift * Math.PI) * 0.55)
          context.beginPath()
          context.moveTo(ripple.x, ripple.y + drift * gridSize)
          context.lineTo(ripple.x + ripple.width, ripple.y + drift * gridSize)
          context.stroke()
        }
        context.setAttr('globalAlpha', 1)
      }} />
  </>
}
