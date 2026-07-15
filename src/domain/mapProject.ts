export type SceneKind = 'outdoor' | 'indoor'

export type HalfGridPoint = { x: number; y: number }

export type CardinalRotation = 0 | 90 | 180 | 270

export type CollisionRect = {
  x: number
  y: number
  width: number
  height: number
}

export interface MapObject {
  id: string
  assetId: string
  name: string
  position: HalfGridPoint
  layerId: string
  visible: boolean
  locked: boolean
  collision: CollisionRect[]
  interaction: null | {
    action: string
    standAt: HalfGridPoint
    facing: 'up' | 'down' | 'left' | 'right'
  }
  rotation: CardinalRotation
}

export interface MapScene {
  id: string
  name: string
  kind: SceneKind
  width: number
  height: number
  tileLayers: { id: string; name: string; tiles: Record<string, string> }[]
  objects: MapObject[]
  spawnPoints: { id: string; position: HalfGridPoint }[]
  portals: {
    id: string
    position: HalfGridPoint
    targetSceneId: string
    targetSpawnId: string
  }[]
}

export interface MapProject {
  schemaVersion: 1
  projectId: string
  name: string
  gridSize: 24
  assetPackIds: string[]
  scenes: MapScene[]
}

function createScene(id: string, name: string, kind: SceneKind): MapScene {
  return {
    id,
    name,
    kind,
    width: 20,
    height: 15,
    tileLayers: [{ id: 'terrain', name: 'Terrain', tiles: {} }],
    objects: [],
    spawnPoints: [],
    portals: [],
  }
}

export function createEmptyProject(name: string): MapProject {
  return {
    schemaVersion: 1,
    projectId: crypto.randomUUID(),
    name,
    gridSize: 24,
    assetPackIds: [],
    scenes: [
      createScene('outdoor', 'Outdoor', 'outdoor'),
      createScene('indoor', 'Indoor', 'indoor'),
    ],
  }
}
