import type { AssetDefinition } from '../assets/manifest'
import type { HalfGridPoint, MapProject, MapScene } from '../domain/mapProject'
import { buildWalkGrid, findPath } from '../preview/navigation'

export type ValidationSeverity = 'error' | 'warning'

export interface ValidationIssue {
  severity: ValidationSeverity
  code: string
  message: string
  sceneId: string
  objectId?: string
}

const inScene = (scene: MapScene, point: HalfGridPoint) => (
  point.x >= 0 && point.y >= 0 && point.x < scene.width * 2 && point.y < scene.height * 2
)

export function validateProject(
  project: MapProject,
  manifest: readonly AssetDefinition[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const assets = new Map(manifest.map((asset) => [asset.id, asset]))
  const scenes = new Map(project.scenes.map((scene) => [scene.id, scene]))
  const seenIds = new Set<string>()
  const addDuplicate = (id: string, sceneId: string, objectId?: string) => {
    if (seenIds.has(id)) issues.push({ severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate ID: ${id}`, sceneId, objectId })
    else seenIds.add(id)
  }

  for (const scene of project.scenes) {
    addDuplicate(scene.id, scene.id)
    for (const object of scene.objects) addDuplicate(object.id, scene.id, object.id)
    for (const spawn of scene.spawnPoints) addDuplicate(spawn.id, scene.id)
    for (const portal of scene.portals) addDuplicate(portal.id, scene.id)
  }

  for (const scene of project.scenes) {
    const grid = buildWalkGrid(scene, manifest)
    for (const object of scene.objects) {
      const asset = assets.get(object.assetId)
      if (!asset) issues.push({ severity: 'warning', code: 'ASSET_MISSING', message: `Asset not found: ${object.assetId}`, sceneId: scene.id, objectId: object.id })
      const width = asset?.sizeInHalfGrid.width ?? 1
      const height = asset?.sizeInHalfGrid.height ?? 1
      const origin = { x: object.position.x - (asset?.anchor.x ?? 0), y: object.position.y - (asset?.anchor.y ?? 0) }
      if (origin.x < 0 || origin.y < 0 || origin.x + width > grid.width || origin.y + height > grid.height) {
        issues.push({ severity: 'error', code: 'OBJECT_OFF_MAP', message: `Object is outside scene bounds: ${object.name}`, sceneId: scene.id, objectId: object.id })
      }
      if (object.interaction) {
        const reachable = scene.spawnPoints.some((spawn) => findPath(grid, spawn.position, object.interaction!.standAt).path !== null)
        if (!reachable) issues.push({ severity: 'warning', code: 'INTERACTION_UNREACHABLE', message: `Interaction cannot be reached: ${object.name}`, sceneId: scene.id, objectId: object.id })
      }
    }
    for (const spawn of scene.spawnPoints) {
      if (inScene(scene, spawn.position) && !grid.walkable[spawn.position.y][spawn.position.x]) {
        issues.push({ severity: 'error', code: 'SPAWN_ON_COLLISION', message: `Spawn is on a collision: ${spawn.id}`, sceneId: scene.id })
      }
    }
    for (const portal of scene.portals) {
      const target = scenes.get(portal.targetSceneId)
      if (!target || !target.spawnPoints.some((spawn) => spawn.id === portal.targetSpawnId)) {
        issues.push({ severity: 'error', code: 'PORTAL_TARGET_MISSING', message: `Portal target is missing: ${portal.id}`, sceneId: scene.id })
      }
    }
    if (scene.kind === 'indoor' && !scene.portals.some((portal) => {
      const target = scenes.get(portal.targetSceneId)
      return target?.kind === 'outdoor' && target.spawnPoints.some((spawn) => spawn.id === portal.targetSpawnId)
    })) {
      issues.push({ severity: 'error', code: 'INDOOR_RETURN_PORTAL_MISSING', message: 'Indoor scene needs a portal back outdoors', sceneId: scene.id })
    }
  }
  return issues
}
