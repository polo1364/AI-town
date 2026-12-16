import Konva from 'konva'
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Group, Image as KonvaImage, Layer, Line, Rect, Shape, Stage, Text } from 'react-konva'
import { assets, getAsset, getAssetSource, hasTownSprite } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { TerrainLayer } from '../canvas/TerrainLayer'
import type { MapObject, MapScene } from '../domain/mapProject'
import { EAST_START, OLD_TOWN_HEIGHT } from '../domain/townProject'
import { rotatedBounds } from '../domain/rotation'
import type { BoardPost, ResidentState } from '../simulation/townSimulation'
import type { WeatherKind } from '../simulation/weather'
import type { Incident } from '../simulation/incidents'
import { buildWalkGrid } from '../preview/navigation'
import { AmbientLayer, type AmbientSnapshot } from './AmbientLayer'
import { AnimatedDoor } from './AnimatedDoor'
import { WeatherLayer } from './WeatherLayer'
import { SWAY_AMPLITUDE, swayingObjectIds } from './ambientMotion'
import { poseSpotsOf } from './actionPoses'
import { ResidentSprite } from './ResidentSprite'
import { ParkedVehicles } from './ParkedVehicles'
import { roadGridOf, type Vehicle } from '../simulation/vehicles'
import { paintTraffic, roadParking, type TrafficActor } from './roadTraffic'
import { liftBubble, stackBubbles } from './bubbleLayout'
import { OcclusionPatch } from './OcclusionPatch'
import { occludersOf } from './occlusion'
import { rowingSlots, type ResidentMotionClock, type ResidentPose } from './residentMotion'
import { skyColor, townTimePhase } from './timeOfDay'

const TownTerrain = memo(TerrainLayer)
const floorDecorationIds = new Set(['town-rug', 'town-round-rug'])
/** 圍籬圖左端那根柱子在圖上的位置（佔整張圖寬的比例），以及側邊圍籬每隔幾像素立一根。 */
const FENCE_POST = { x: 0.05, width: 0.14 }
const FENCE_POST_STEP = 15
// Measured transparent top padding in the native 192 x 168 building frames.
const buildingTopPadding: Readonly<Record<string, number>> = {
  'town-cafe': 47, 'town-market': 40, 'town-library': 22,
  'town-florist': 17, 'town-home-hill': 30, 'town-home-river': 45,
  'town-apartment': 0, 'town-apartment-a': 0, 'town-apartment-b': 0, 'town-home-pine': 4,
}

const doorArt: Readonly<Record<string, { open: string; mode: 'slide' | 'swing' }>> = {
  'town-elevator': { open: 'town-elevator-open', mode: 'slide' },
  'town-unit-door': { open: 'town-unit-door-open', mode: 'swing' },
}
const visualPixels = (object: MapObject) => {
  const visual = objectVisualBounds(getAsset(object.assetId), object.rotation)
  return { x: (object.position.x + visual.x) * 12, y: (object.position.y + visual.y) * 12, width: visual.width * 12, height: visual.height * 12 }
}

const TownObject = memo(function TownObject({ object, destination, scale, exit = false, exitY, exitLabel = '回到小鎮', open = false, sway: swayEnabled = false, onEnter, onActivate }: {
  object: MapObject; destination?: string; scale: number; exit?: boolean; exitY?: number; exitLabel?: string
  /** 畫在環境動畫層、會被風吹的樹和花。 */
  sway?: boolean
  /** 電梯門或住戶大門打開（有人正要進出）。 */
  open?: boolean
  onEnter(sceneId: string): void
  /** 點了不是進門、而是打開某個面板（例如布告欄）。 */
  onActivate?: () => void
}) {
  const asset = getAsset(object.assetId)
  const image = useAssetImage(getAssetSource(asset, object.rotation))
  const visual = objectVisualBounds(asset, object.rotation)
  const x = (object.position.x + visual.x) * 12
  const y = (object.position.y + visual.y) * 12
  const enter = () => onActivate ? onActivate() : destination && onEnter(destination)
  const hover = (event: Konva.KonvaEventObject<MouseEvent>, active: boolean) => {
    const container = event.target.getStage()?.container()
    if (container && (destination || onActivate)) container.style.cursor = active ? 'pointer' : 'grab'
  }
  // 出口標示跨在房間底邊上，像門口的地墊招牌，不會蓋到室內家具。
  if (exit && destination) return <Group
    x={object.position.x * 12} y={exitY ?? object.position.y * 12}
    onClick={enter} onTap={enter}
    onMouseEnter={(event) => hover(event, true)} onMouseLeave={(event) => hover(event, false)}
  >
    <Rect x={-36 / scale} y={-22 / scale} width={72 / scale} height={44 / scale} fill="transparent" />
    <Rect x={-36 / scale} y={-14 / scale} width={72 / scale} height={28 / scale} fill="#faf3dceF" stroke="#b3a378" strokeWidth={1 / scale} shadowColor="#624b30" shadowOpacity={0.16} shadowBlur={3 / scale} shadowOffsetY={2 / scale} shadowForStrokeEnabled={false} listening={false} />
    <Text x={-32 / scale} y={-9 / scale} width={18 / scale} text="↓" align="center" fontSize={18 / scale} fill="#9f7744" listening={false} />
    <Text x={-13 / scale} y={-5 / scale} width={48 / scale} text={exitLabel} align="center" fontFamily="Microsoft JhengHei" fontSize={11 / scale} fill="#796741" listening={false} />
  </Group>
  if (object.assetId === 'town-fence' && (object.rotation === 90 || object.rotation === 270)) {
    const footprint = rotatedBounds(asset.sizeInHalfGrid.width, asset.sizeInHalfGrid.height, asset.anchor, object.rotation)
    const baseVisual = objectVisualBounds(asset, 0)
    const centerX = (object.position.x + footprint.x + footprint.width / 2) * 12
    const centerY = (object.position.y + footprint.y + footprint.height / 2) * 12
    const width = baseVisual.width * 12
    const height = baseVisual.height * 12
    // 側邊的圍籬是從正面看過去的一排柱子：把圖轉 90 度會變成一把梯子，所以改成只取圖左端那根柱子，由遠到近排下來。
    const length = footprint.height * 12
    const postWidth = width * FENCE_POST.width
    return <Group name={`town-object-${object.id}`} x={centerX} y={centerY} onClick={enter} onTap={enter} onMouseEnter={(event) => hover(event, true)} onMouseLeave={(event) => hover(event, false)}>
      {image && Array.from({ length: Math.ceil(length / FENCE_POST_STEP) - 1 }, (_, index) => <KonvaImage key={index} image={image}
        crop={{ x: image.width * FENCE_POST.x, y: 0, width: image.width * FENCE_POST.width, height: image.height }}
        x={-postWidth / 2} y={-length / 2 + index * FENCE_POST_STEP} width={postWidth} height={height} />)}
    </Group>
  }
  const width = visual.width * 12
  const height = visual.height * 12
  const door = doorArt[object.assetId]
  const sway = swayEnabled ? SWAY_AMPLITUDE[object.assetId] : undefined
  return <Group name={`town-object-${object.id}`} onClick={enter} onTap={enter} onMouseEnter={(event) => hover(event, true)} onMouseLeave={(event) => hover(event, false)}>
    {door ? <AnimatedDoor closedSrc={getAssetSource(asset, 0)} openSrc={getAssetSource(getAsset(door.open), 0)} hasOpenArt={hasTownSprite(door.open) && hasTownSprite(object.assetId)}
      x={x} y={y} width={width} height={height} open={open} mode={door.mode} />
      // 樹和花叢以底部為軸被風吹斜，AmbientLayer 會持續更新 skewX。
      : image && (sway ? <KonvaImage name="ambient-sway" swayX={x + width / 2} swayAmplitude={sway} image={image} x={x + width / 2} y={y + height} offsetX={width / 2} offsetY={height} width={width} height={height} />
        : <KonvaImage image={image} x={x} y={y} width={width} height={height} />)}
  </Group>
})

/** 室內的牆框。points 是固定的陣列：每次模擬取樣都給新陣列的話，Konva 會把整個靜態圖層重畫一遍。 */
const RoomWalls = memo(function RoomWalls({ width, height, wainscot }: { width: number; height: number; wainscot: boolean }) {
  const lines = useMemo(() => ({
    outer: [0, height, 0, 0, width, 0, width, height],
    inner: [5, height, 5, 5, width - 5, 5, width - 5, height],
    railDark: [5, 72, width - 5, 72],
    railLight: [5, 69, width - 5, 69],
  }), [width, height])
  return <>
    <Line points={lines.outer} stroke="#ad8753" strokeWidth={10} listening={false} />
    <Line points={lines.inner} stroke="#e7cda0" strokeWidth={3} listening={false} />
    {wainscot && <>
      <Line points={lines.railDark} stroke="#ad8753" strokeWidth={5} listening={false} />
      <Line points={lines.railLight} stroke="#e7cda0" strokeWidth={2} listening={false} />
    </>}
  </>
})

/** 地圖上牌子的字：螢幕上約 10 像素，放大地圖時不會跟著變大。 */
const signFont = (scale: number) => Math.max(10, 10 / scale)
const landmarkLabels = new Set(['shore-stars', 'shore-garden', 'shore-camp', 'shore-bloom', 'shore-photo',
  'arts-sing-157', 'arts-screen', 'arts-snack-152', 'arts-flowers-159', 'arts-sprint-159'])

/** 建築的名牌：小小的圓角牌子，寬度剛好包住名字，貼在屋頂上方，不擋住旁邊的樹和路。 */
function BuildingLabel({ object, scale }: { object: MapObject; scale: number }) {
  const fontSize = signFont(scale)
  const padding = fontSize * 0.55
  const width = [...object.name].length * fontSize + padding * 2
  const height = fontSize * 1.5
  const visual = objectVisualBounds(getAsset(object.assetId), object.rotation)
  const center = landmarkLabels.has(object.id) ? visual.x + visual.width / 2 : 0
  const x = (object.position.x + center) * 12 - width / 2
  // 貼著地圖最上緣的大樓：牌子往下壓在屋頂上，不要超出地圖看不到。
  const y = Math.max(2 / scale, (object.position.y + visual.y) * 12 + (buildingTopPadding[object.assetId] ?? 0) - height - 1 / scale)
  // 名牌在每格重畫的環境動畫層上；陰影模糊很耗時，所以快取成一張小圖。
  const groupRef = useRef<Konva.Group>(null)
  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    group.cache({ pixelRatio: Math.min(4, scale * (window.devicePixelRatio || 1)) })
    return () => { group.clearCache() }
  }, [scale, object.name, x, y])
  return <Group ref={groupRef} listening={false}>
    <Rect x={x} y={y} width={width} height={height} cornerRadius={height / 2} fill="#fff8e4e6" stroke="#b19b6e" strokeWidth={0.6 / scale} />
    <Text x={x} y={y + (height - fontSize) / 2 + fontSize * 0.05} width={width} align="center" text={object.name} fill="#6b5838" fontSize={fontSize} fontStyle="bold" fontFamily="Microsoft JhengHei" />
  </Group>
}

/** 布告欄上方的小牌子，提醒可以點它貼公告。 */
function boardLabelBox(object: MapObject, scale: number, count: number) {
  const fontSize = signFont(scale) * 0.92
  const text = count ? `布告欄 · ${count} 張` : '布告欄 · 貼公告'
  // 中文字一個字寬，數字、空白和點大約半個字寬。
  const units = [...text].reduce((sum, char) => sum + (/[\u3000-\u9fff]/.test(char) ? 1 : 0.55), 0)
  const width = units * fontSize + fontSize * 1.1
  const height = fontSize * 1.5
  const visual = visualPixels(object)
  return { text, fontSize, width, height, x: visual.x + visual.width / 2 - width / 2, y: visual.y - height - 2 / scale }
}

function BoardLabel({ object, scale, count }: { object: MapObject; scale: number; count: number }) {
  const { text, fontSize, width, height, x, y } = boardLabelBox(object, scale, count)
  const groupRef = useRef<Konva.Group>(null)
  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    group.cache({ pixelRatio: Math.min(4, scale * (window.devicePixelRatio || 1)) })
    return () => { group.clearCache() }
  }, [scale, text, x, y])
  return <Group ref={groupRef} listening={false}>
    <Rect x={x} y={y} width={width} height={height} cornerRadius={height / 2} fill="#fff4d6ee" stroke="#c9a35f" strokeWidth={0.7 / scale} />
    <Text x={x} y={y + (height - fontSize) / 2 + fontSize * 0.05} width={width} align="center" text={text} fill="#7a5a2c" fontSize={fontSize} fontFamily="Microsoft JhengHei" />
  </Group>
}

export function TownCanvas({ scene, residents, board = [], weather, incidents, vehicles, bikes, brokenBikes, motionClock, selectedId, onSelectResident, onEnter, onOpenBoard, children }: {
  scene: MapScene; residents: readonly ResidentState[]; motionClock: ResidentMotionClock; selectedId: string | null
  /** 布告欄上的紙條。 */
  board?: readonly BoardPost[]
  /** 現在的天氣（沒開天氣就是 undefined，畫面跟以前一樣）。 */
  weather?: WeatherKind
  /** 還沒處理完的小鎮事件（畫面上冒火、閃警示標記）。 */
  incidents?: readonly Incident[]
  /** 警車、消防車停在哪；各租借站還有幾台腳踏車。 */
  vehicles?: readonly Vehicle[]
  bikes?: Readonly<Record<string, number>>
  brokenBikes?: Readonly<Record<string, number>>
  onSelectResident(id: string): void; onEnter(sceneId: string): void
  onOpenBoard?(): void
  /** 疊在地圖上的東西（影集的字幕、片頭片尾）。 */
  children?: ReactNode
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  // Keep fractional feet positions and gait phases across scene changes, so
  // re-rendering the sprites does not rewind a paused stride.
  const residentPoses = useRef(new Map<string, ResidentPose>())
  const ambientSnapshot = useRef<AmbientSnapshot>({ sunny: !weather || weather === 'sunny', residents, timeMinutes: motionClock.timeMinutes, running: motionClock.running, board })
  useEffect(() => { ambientSnapshot.current = { sunny: !weather || weather === 'sunny', residents, timeMinutes: motionClock.timeMinutes, running: motionClock.running, board, incidents } })
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const [eastStop, setEastStop] = useState<string | null>(null)
  const eastVenues = scene.objects.filter(o => o.visible && o.id.startsWith('arts-') && landmarkLabels.has(o.id))
  const visitEast = (venue: MapObject) => {
    const scale = Math.max(0.3, Math.min(1.35, size.width / 400, (size.height - 120) / 290))
    const centerX = (EAST_START + scene.width) * 12
    setEastStop(venue.id)
    setView({ scale, x: Math.max(size.width - scene.width * 24 * scale, size.width / 2 - centerX * scale),
      y: Math.min(0, Math.max(size.height - scene.height * 24 * scale, size.height / 2 + 50 - (venue.position.y + 3) * 12 * scale)) })
  }
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const resize = () => setSize({ width: container.clientWidth, height: container.clientHeight })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])
  const fit = useCallback((initial = false) => {
    setEastStop(null)
    // 室內房間縮小到真實尺寸後需放大填滿畫面；素材為 2 倍解析度，放到 2 倍仍清晰。
    const maxFitScale = scene.kind === 'indoor' ? 2 : 1.5
    // 地圖往南延伸後，一開始先看原本的小鎮；按「全景」才看整張地圖。
    const focusHeight = initial && scene.kind === 'outdoor' ? Math.min(scene.height, OLD_TOWN_HEIGHT) : scene.height
    const focusWidth = initial && scene.kind === 'outdoor' ? Math.min(scene.width, EAST_START) : scene.width
    const fitScale = Math.min((size.width - 24) / (focusWidth * 24), (size.height - 34) / (focusHeight * 24), maxFitScale)
    const phoneOutdoor = initial && scene.kind === 'outdoor' && window.innerWidth <= 600
    const scale = Math.max(0.15, fitScale) * (phoneOutdoor ? 1.05 : 1)
    // 整張地圖放得下就整張置中；放不下時先看北邊的小鎮，但上方最多只留樹梢的空間，不讓畫面上面空一大塊、下面被切掉。
    const fullHeight = scene.height * 24 * scale
    const y = fullHeight <= size.height ? (size.height - fullHeight) / 2 : Math.min((size.height - focusHeight * 24 * scale) / 2, 48 * scale + 8)
    setView({ scale, x: (size.width - focusWidth * 24 * scale) / 2, y })
  }, [scene.width, scene.height, scene.kind, size.width, size.height])
  // 換場景（或第一次量到畫面大小）時重新置中。scene.id 也要算：四間店面同為 14×11、兩間住家同為 13×9。
  // 之後視窗大小改變只把畫面中心留在原處，不會把使用者調好的縮放與位置重置。
  const fitted = useRef<{ key: string; width: number; height: number } | null>(null)
  useEffect(() => {
    if (size.width <= 1 || size.height <= 1) return
    const key = `${scene.id}:${scene.width}x${scene.height}:${scene.kind}`
    const previous = fitted.current
    fitted.current = { key, width: size.width, height: size.height }
    if (!previous || previous.key !== key) { fit(true); return }
    const dx = (size.width - previous.width) / 2
    const dy = (size.height - previous.height) / 2
    if (dx || dy) setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }))
  }, [fit, scene.id, scene.width, scene.height, scene.kind, size.width, size.height])
  const zoom = (factor: number) => setView((current) => {
    const scale = Math.min(3, Math.max(0.2, current.scale * factor))
    return { scale, x: size.width / 2 - (size.width / 2 - current.x) * scale / current.scale, y: size.height / 2 - (size.height / 2 - current.y) * scale / current.scale }
  })
  const walkGrid = useMemo(() => buildWalkGrid(scene, assets), [scene])
  const hasWallTiles = useMemo(() => scene.tileLayers.some(({ tiles }) => Object.values(tiles).includes('town-room-wall')), [scene.tileLayers])
  // 長椅、沙發、床、釣魚點：居民停在這些地方時會坐下、躺下或釣魚。
  const poseSpots = useMemo(() => poseSpotsOf(scene.objects, visualPixels), [scene.objects])
  const water = useMemo(() => new Set(scene.tileLayers.flatMap(layer =>
    Object.keys(layer.tiles).filter(key => layer.tiles[key] === 'town-water'))), [scene.tileLayers])
  const visibleResidents = residents.filter(({ sceneId }) => sceneId === scene.id)
  const boats = rowingSlots(visibleResidents)
  const fixtures = useMemo(() => scene.objects.filter(o => o.visible &&
    (o.id.startsWith('plaza-') || o.id.startsWith('lake-boat-rental'))).map(visualPixels), [scene.objects])
  const road = useMemo(() => roadGridOf(scene, walkGrid), [scene, walkGrid])
  const stations = useMemo(() => new Map(scene.objects.filter(o => o.visible && o.id.startsWith('bike-station-'))
    .map(o => [o.id.slice('bike-station-'.length), visualPixels(o)])), [scene.objects])
  const parking = useMemo(() => roadParking(road, stations, bikes, vehicles), [road, stations, bikes, vehicles])
  const traffic = useRef(new Map<string, TrafficActor>()).current
  const motionSnapshot = useRef({ residents: new Map<string, ResidentState>(), clock: motionClock, boats, traffic, parking })
  motionSnapshot.current = { residents: new Map(visibleResidents.map((resident) => [resident.id, resident])), clock: motionClock, boats, traffic, parking }
  useEffect(() => {
    const layer = stageRef.current?.findOne<Konva.Layer>('.town-residents')
    if (!layer || scene.kind !== 'outdoor') return
    const animation = new Konva.Animation(() =>
      paintTraffic(traffic, walkGrid, road, motionSnapshot.current.parking.boxes, fixtures), layer)
    animation.start()
    return () => { animation.stop() }
  }, [scene, traffic, walkGrid, road, fixtures, size.width > 0 && size.height > 0])
  const rented = new Set(boats.values())
  const objects = scene.objects.filter(({ visible, id }) => visible
    && !(id === 'lake-boat-rental' && rented.has(0)) && !(id === 'lake-boat-rental-2' && rented.has(1)))
  const timePhase = townTimePhase(motionClock.timeMinutes)
  const floorDecorations = objects.filter(({ assetId }) => floorDecorationIds.has(assetId))
  const sceneObjects = objects.filter(({ assetId }) => !floorDecorationIds.has(assetId))
  // 會擋住人的物件：居民走到它們後面時，補畫回居民身上。
  const occluders = useMemo(() => occludersOf(scene.objects.filter(({ assetId }) => !floorDecorationIds.has(assetId)), visualPixels), [scene.objects])
  const swaying = useMemo(() => swayingObjectIds(scene.objects.filter(({ visible, assetId }) => visible && !floorDecorationIds.has(assetId)), visualPixels), [scene.objects])
  const renderObject = (object: MapObject) => {
    const portal = scene.portals.find(({ id }) => id === object.id)
    const exit = scene.kind === 'indoor' && object.assetId === 'portal'
    return <TownObject key={object.id} object={object} destination={portal?.targetSceneId} exit={exit}
      exitLabel={portal && portal.targetSceneId !== 'town-square' && portal.targetSceneId.startsWith('apartment-') ? '回到走廊' : '回到小鎮'}
      sway={swaying.has(object.id)}
      open={object.assetId === 'town-elevator' ? elevatorOpen : object.assetId === 'town-unit-door' && nearDoor(object)} exitY={scene.height * 24} scale={exit ? view.scale : 1} onEnter={onEnter}
      onActivate={object.assetId === 'town-notice-board' ? onOpenBoard : undefined} />
  }
  // 有人在等最後一分鐘的電梯、或剛走出電梯時，電梯門是開的。
  const now = motionClock.timeMinutes
  const elevatorOpen = visibleResidents.some(({ elevatorAt, leftElevatorAt }) =>
    (elevatorAt !== undefined && elevatorAt - now <= 1) || (leftElevatorAt !== undefined && now - leftElevatorAt >= 0 && now - leftElevatorAt < 1))
  // 住戶大門平常關著：有人拿鑰匙開門、或屋主來應門讓人進出時才打開一下。
  const nearDoor = (door: MapObject) => residents.some(({ doorOpen }) => doorOpen && doorOpen.sceneId === scene.id && doorOpen.until > now
    && Math.abs(doorOpen.position.x - door.position.x) <= 2 && doorOpen.position.y - door.position.y >= -1 && doorOpen.position.y - door.position.y <= 3)
  return <div className={`town-canvas ${scene.kind}`} ref={containerRef} data-scene-id={scene.id} data-time-phase={timePhase} data-resident-count={visibleResidents.length} data-view-transform={`${view.x},${view.y},${view.scale}`}>
    {size.width > 0 && size.height > 0 && <Stage ref={stageRef} width={size.width} height={size.height} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale} draggable
      onDragEnd={(event) => { if (event.target === event.target.getStage()) setView((current) => ({ ...current, x: event.target.x(), y: event.target.y() })) }}
      onWheel={(event) => { event.evt.preventDefault(); zoom(event.evt.deltaY < 0 ? 1.12 : 1 / 1.12) }}>
      <TownTerrain scene={scene} gridSize={24} animateWater backgroundColor={scene.kind === 'outdoor' ? '#b4c984' : '#ead4a1'} />
      <Layer name="town-static-objects" imageSmoothingEnabled>
        {eastVenues.length > 0 && <Group listening={false}>
          {['#b55e43', '#c76c4a'].map((fill, lane) => <Rect key={lane} x={150 * 12} y={(138 + lane * 4) * 12}
            width={24 * 12} height={48} fill={fill} stroke="#ffe6be" strokeWidth={2} cornerRadius={6} />)}
          {[152, 172].map(x => <Rect key={x} x={x * 12} y={138 * 12} width={4} height={96} fill="#fff6d9" />)}
          <Rect x={158 * 12} y={113 * 12} width={8 * 12} height={15 * 12} cornerRadius={6} fill="#b84256" stroke="#ffd27a" strokeWidth={3} />
          <Rect x={159 * 12} y={113 * 12} width={6 * 12} height={15 * 12} fill="#d85b64" />
        </Group>}
        {floorDecorations.map((object) => <TownObject key={object.id} object={object} scale={1} onEnter={onEnter} />)}
        {scene.kind === 'indoor' && <RoomWalls width={scene.width * 24} height={scene.height * 24} wainscot={hasWallTiles} />}
        {sceneObjects.filter(({ id }) => !swaying.has(id)).map(renderObject)}
      </Layer>
      <AmbientLayer scene={scene} visualOf={visualPixels} snapshot={ambientSnapshot}
        overlay={scene.kind === 'outdoor' && <>
          {objects.filter((object) => landmarkLabels.has(object.id) || (object.assetId.startsWith('town-') && scene.portals.some(({ id }) => id === object.id))).map((object) => <BuildingLabel key={object.id} object={object} scale={view.scale} />)}
          {objects.filter(({ assetId }) => assetId === 'town-notice-board').map((object) => <BoardLabel key={object.id} object={object} scale={view.scale} count={board.length} />)}
        </>}>
        {sceneObjects.filter(({ id }) => swaying.has(id)).map(renderObject)}
      </AmbientLayer>
      <Layer name="town-residents" imageSmoothingEnabled>
        {scene.kind === 'outdoor' && <ParkedVehicles residents={residents} vehicles={parking.displayed} bikes={bikes} brokenBikes={brokenBikes} incidents={incidents} objects={objects} visualOf={visualPixels}
          onStation={(rect) => {
            const scale = Math.min(2, size.width / (rect.width + 32))
            setView({ scale, x: size.width / 2 - (rect.x + rect.width / 2) * scale, y: size.height / 2 - (rect.y + rect.height / 2) * scale })
          }} />}
        {/* 由後往前畫（腳越下面越前面），每個人後面補畫擋在他前面的物件；選中的居民畫在最上面，名牌和對話泡泡不會被別人擋住。 */}
        {[...visibleResidents].sort((left, right) => Number(left.id === selectedId) - Number(right.id === selectedId) || left.position.y - right.position.y || left.id.localeCompare(right.id)).map((resident) => <Fragment key={`${resident.id}:${scene.id}`}>
          <ResidentSprite resident={resident} grid={walkGrid} poseCache={residentPoses.current} motionSnapshot={motionSnapshot} indoor={scene.kind === 'indoor'} selected={selectedId === resident.id} scale={view.scale} onSelect={onSelectResident} spots={poseSpots} water={water} />
          <OcclusionPatch residentId={resident.id} occluders={occluders} height={scene.kind === 'indoor' ? 72 : 36} />
        </Fragment>)}
        {/* 對話泡泡層：在所有居民上面，泡泡不會被站在前面的人擋住（每位居民的泡泡由 ResidentSprite 放進來）。 */}
        <Group name="speech-overlay" listening={false}><BubbleLayout /></Group>
        {/* 布告欄名牌永遠點得到：有居民站在布告欄前看公告時，點板子會點到居民。 */}
        {scene.kind === 'outdoor' && onOpenBoard && objects.filter(({ assetId }) => assetId === 'town-notice-board').map((object) => {
          const label = boardLabelBox(object, view.scale, board.length)
          return <Rect key={`board-hotspot:${object.id}`} name="board-label-hotspot" x={label.x} y={label.y} width={label.width} height={label.height} fill="transparent"
            onClick={onOpenBoard} onTap={onOpenBoard}
            onMouseEnter={(event) => { const container = event.target.getStage()?.container(); if (container) container.style.cursor = 'pointer' }}
            onMouseLeave={(event) => { const container = event.target.getStage()?.container(); if (container) container.style.cursor = 'grab' }} />
        })}
      </Layer>
      {weather && <WeatherLayer scene={scene} visualOf={visualPixels} weather={weather} dark={timePhase === 'night'} />}
    </Stage>}
    <div className="town-sky" aria-hidden="true" style={{ backgroundColor: skyColor(motionClock.timeMinutes, scene.kind === 'indoor') }} />
    <div className="town-map-controls" aria-label="地圖縮放">
      <button onClick={() => zoom(1.3)} aria-label="放大地圖">＋</button><button onClick={() => zoom(1 / 1.3)} aria-label="縮小地圖">−</button>
      {scene.kind === 'outdoor' && objects.some(({ id }) => id === 'shore-camp') && <button onClick={() => {
        setEastStop(null)
        const scale = Math.min(Math.max(0.42, size.width / (EAST_START * 24)), size.height / (22 * 24))
        setView({ scale, x: (size.width - EAST_START * 24 * scale) / 2, y: size.height - scene.height * 24 * scale - 56 })
      }}>南岸</button>}
      {eastVenues.length > 0 && <button aria-expanded={!!eastStop} onClick={() => eastStop ? setEastStop(null) : visitEast(eastVenues[0])}>東區</button>}
      <button onClick={() => fit()}>全景</button>
    </div>
    {eastStop && <div className="town-map-controls east-venues" aria-label="東區娛樂商圈">
      {eastVenues.map(venue => <button key={venue.id} aria-pressed={eastStop === venue.id} onClick={() => visitEast(venue)}>{venue.name}</button>)}
    </div>}
    {scene.kind === 'outdoor' && <div className="town-map-hint">點房屋進入 · 點居民觀看<span>點租借站放大 · 拖曳移動地圖</span></div>}
    {children}
  </div>
}

/**
 * 泡泡層的第一個東西：每次畫泡泡之前，先把互相重疊的泡泡往上排開（泡泡本身排在它後面，所以同一格就畫在新位置）。
 */
function BubbleLayout() {
  return <Shape listening={false} name="bubble-layout" sceneFunc={(_context, shape) => {
    const overlay = shape.getParent()
    if (!overlay) return
    const bubbles = overlay.getChildren((node) => node.name() === 'resident-speech' && node.isVisible() && node.getAttr('bubbleWidth') !== undefined) as Konva.Group[]
    const slots = bubbles.map((bubble) => {
      const width = bubble.getAttr('bubbleWidth') as number
      const bottom = bubble.y() + (bubble.getAttr('bubbleBottom') as number)
      return { id: String(bubble._id), left: bubble.x() - width / 2, right: bubble.x() + width / 2, top: bottom - (bubble.getAttr('bubbleHeight') as number), bottom }
    })
    const lifts = stackBubbles(slots, 3 / Math.max(0.01, overlay.getAbsoluteScale().x))
    for (const bubble of bubbles) liftBubble(bubble, lifts.get(String(bubble._id)) ?? 0)
  }} />
}
