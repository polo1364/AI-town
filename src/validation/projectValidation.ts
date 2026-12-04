import { assets as builtInAssets, type AssetDefinition } from '../assets/manifest'
import type { HalfGridPoint, MapProject, MapScene } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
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
  manifest: readonly AssetDefinition[] = builtInAssets,
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const assets = new Map(manifest.map((asset) => [asset.id, asset]))
  const scenes = new Map(project.scenes.map((scene) => [scene.id, scene]))
  const sceneIds = new Set<string>()
  for (const scene of project.scenes) {
    if (sceneIds.has(scene.id)) issues.push({ severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate scene ID: ${scene.id}`, sceneId: scene.id })
    else sceneIds.add(scene.id)

    const objectIds = new Set<string>()
    for (const object of scene.objects) {
      if (objectIds.has(object.id)) issues.push({ severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate object ID: ${object.id}`, sceneId: scene.id, objectId: object.id })
      else objectIds.add(object.id)
    }
    const spawnIds = new Set<string>()
    for (const spawn of scene.spawnPoints) {
      if (spawnIds.has(spawn.id)) issues.push({ severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate spawn ID: ${spawn.id}`, sceneId: scene.id })
      else spawnIds.add(spawn.id)
    }
    const portalIds = new Set<string>()
    for (const portal of scene.portals) {
      if (portalIds.has(portal.id)) issues.push({ severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate portal ID: ${portal.id}`, sceneId: scene.id })
      else portalIds.add(portal.id)
    }
  }

  for (const scene of project.scenes) {
    const grid = buildWalkGrid(scene, manifest)
    for (const object of scene.objects) {
      const asset = assets.get(object.assetId)
      if (!asset) issues.push({ severity: 'warning', code: 'ASSET_MISSING', message: `Asset not found: ${object.assetId}`, sceneId: scene.id, objectId: object.id })
      const width = asset?.sizeInHalfGrid.width ?? 1
      const height = asset?.sizeInHalfGrid.height ?? 1
      const bounds = rotatedBounds(width, height, asset?.anchor ?? { x: 0, y: 0 }, object.rotation)
      if (
        object.position.x + bounds.x < 0
        || object.position.y + bounds.y < 0
        || object.position.x + bounds.x + bounds.width > grid.width
        || object.position.y + bounds.y + bounds.height > grid.height
      ) {
        issues.push({ severity: 'error', code: 'OBJECT_OFF_MAP', message: `Object is outside scene bounds: ${object.name}`, sceneId: scene.id, objectId: object.id })
      }
      if (object.interaction) {
        const reachable = scene.spawnPoints.some((spawn) => findPath(grid, spawn.position, object.interaction!.standAt).path !== null)
        if (!reachable) issues.push({ severity: 'warning', code: 'INTERACTION_UNREACHABLE', message: `Interaction cannot be reached: ${object.name}`, sceneId: scene.id, objectId: object.id })
      }
    }
    for (const spawn of scene.spawnPoints) {
      if (!inScene(scene, spawn.position)) {
        issues.push({ severity: 'error', code: 'SPAWN_OFF_MAP', message: `Spawn is outside scene bounds: ${spawn.id}`, sceneId: scene.id })
      } else if (!grid.walkable[spawn.position.y][spawn.position.x]) {
        issues.push({ severity: 'error', code: 'SPAWN_ON_COLLISION', message: `Spawn is on a collision: ${spawn.id}`, sceneId: scene.id })
      }
    }
    for (const portal of scene.portals) {
      const pairedObject = scene.objects.find(({ id }) => id === portal.id)
      if (!pairedObject || !pairedObject.visible) {
        issues.push({ severity: 'error', code: 'PORTAL_OBJECT_MISSING', message: `Portal render object is missing or hidden: ${portal.id}`, sceneId: scene.id })
      } else {
        const pairedAsset = assets.get(pairedObject.assetId)
        if (pairedAsset?.category !== 'portal') {
          issues.push({ severity: 'error', code: 'PORTAL_OBJECT_ASSET_INVALID', message: `Paired object is not a portal asset: ${portal.id}`, sceneId: scene.id, objectId: pairedObject.id })
        }
        if (pairedObject.position.x !== portal.position.x || pairedObject.position.y !== portal.position.y) {
          issues.push({ severity: 'error', code: 'PORTAL_POSITION_MISMATCH', message: `Portal object and metadata positions differ: ${portal.id}`, sceneId: scene.id, objectId: pairedObject.id })
        }
      }
      if (!inScene(scene, portal.position)) {
        issues.push({ severity: 'error', code: 'PORTAL_OFF_MAP', message: `Portal is outside scene bounds: ${portal.id}`, sceneId: scene.id })
      }
      const target = scenes.get(portal.targetSceneId)
      if (!target || !target.spawnPoints.some((spawn) => spawn.id === portal.targetSpawnId)) {
        issues.push({ severity: 'error', code: 'PORTAL_TARGET_MISSING', message: `Portal target is missing: ${portal.id}`, sceneId: scene.id })
      }
    }
    for (const object of scene.objects) {
      if (assets.get(object.assetId)?.category === 'portal' && !scene.portals.some(({ id }) => id === object.id)) {
        issues.push({ severity: 'error', code: 'PORTAL_METADATA_MISSING', message: `Portal metadata is missing: ${object.id}`, sceneId: scene.id, objectId: object.id })
      }
    }
    if (scene.kind === 'indoor' && !reachesOutdoors(scene, scenes)) {
      issues.push({ severity: 'error', code: 'INDOOR_RETURN_PORTAL_MISSING', message: 'Indoor scene needs a portal back outdoors', sceneId: scene.id })
    }
  }
  return issues
}

/** 室內要能回到戶外：可以直接有門，也可以像公寓樓上那樣走樓梯經過其他室內場景。 */
function reachesOutdoors(start: MapScene, scenes: ReadonlyMap<string, MapScene>): boolean {
  const seen = new Set([start.id])
  const queue = [start]
  for (let index = 0; index < queue.length; index += 1) {
    for (const portal of queue[index].portals) {
      const target = scenes.get(portal.targetSceneId)
      if (!target || !target.spawnPoints.some((spawn) => spawn.id === portal.targetSpawnId)) continue
      if (target.kind === 'outdoor') return true
      if (!seen.has(target.id)) { seen.add(target.id); queue.push(target) }
    }
  }
  return false
}
