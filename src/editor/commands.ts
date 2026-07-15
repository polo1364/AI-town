import type {
  HalfGridPoint,
  MapObject,
  MapProject,
  MapScene,
} from '../domain/mapProject'

export interface EditorCommand {
  label: string
  apply(project: MapProject): MapProject
  revert(project: MapProject): MapProject
}

export function batchCommands(label: string, commands: readonly EditorCommand[]): EditorCommand {
  return {
    label,
    apply: (project) => commands.reduce((current, command) => command.apply(current), project),
    revert: (project) => [...commands].reverse().reduce((current, command) => command.revert(current), project),
  }
}

type TileValues = Record<string, string | undefined>

function updateScene(
  project: MapProject,
  sceneId: string,
  update: (scene: MapScene) => MapScene,
): MapProject {
  const sceneIndex = project.scenes.findIndex(({ id }) => id === sceneId)
  if (sceneIndex === -1) throw new Error(`Scene not found: ${sceneId}`)

  const scenes = [...project.scenes]
  scenes[sceneIndex] = update(scenes[sceneIndex])
  return { ...project, scenes }
}

function updateObjectById(
  project: MapProject,
  sceneId: string,
  objectId: string,
  changes: Partial<MapObject>,
): MapProject {
  return updateScene(project, sceneId, (scene) => {
    const objectIndex = scene.objects.findIndex(({ id }) => id === objectId)
    if (objectIndex === -1) throw new Error(`Object not found: ${objectId}`)

    const objects = [...scene.objects]
    objects[objectIndex] = { ...objects[objectIndex], ...changes }
    const portals = scene.portals.map((portal) => portal.id === objectId && changes.position
      ? { ...portal, position: { ...changes.position } }
      : portal)
    return { ...scene, objects, portals }
  })
}

function setTiles(
  project: MapProject,
  sceneId: string,
  layerId: string,
  values: TileValues,
): MapProject {
  return updateScene(project, sceneId, (scene) => {
    const layerIndex = scene.tileLayers.findIndex(({ id }) => id === layerId)
    if (layerIndex === -1) throw new Error(`Tile layer not found: ${layerId}`)

    const tileLayers = [...scene.tileLayers]
    const tiles = { ...tileLayers[layerIndex].tiles }
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete tiles[key]
      else tiles[key] = value
    }
    tileLayers[layerIndex] = { ...tileLayers[layerIndex], tiles }
    return { ...scene, tileLayers }
  })
}

function setLayerOrder(
  project: MapProject,
  sceneId: string,
  layerIds: readonly string[],
): MapProject {
  return updateScene(project, sceneId, (scene) => {
    if (
      layerIds.length !== scene.tileLayers.length ||
      new Set(layerIds).size !== layerIds.length
    ) {
      throw new Error('Layer order must contain every tile layer exactly once')
    }

    const layersById = new Map(scene.tileLayers.map((layer) => [layer.id, layer]))
    const tileLayers = layerIds.map((id) => {
      const layer = layersById.get(id)
      if (!layer) throw new Error(`Tile layer not found: ${id}`)
      return layer
    })
    return { ...scene, tileLayers }
  })
}

function insertObject(
  project: MapProject,
  sceneId: string,
  object: MapObject,
  objectIndex: number,
): MapProject {
  return updateScene(project, sceneId, (scene) => {
    if (scene.objects.some(({ id }) => id === object.id)) {
      throw new Error(`Object already exists: ${object.id}`)
    }
    if (objectIndex < 0 || objectIndex > scene.objects.length) {
      throw new Error(`Invalid object index: ${objectIndex}`)
    }

    const objects = [...scene.objects]
    objects.splice(objectIndex, 0, object)
    return { ...scene, objects }
  })
}

function removeObject(
  project: MapProject,
  sceneId: string,
  objectId: string,
  expectedIndex?: number,
): MapProject {
  return updateScene(project, sceneId, (scene) => {
    const objectIndex = scene.objects.findIndex(({ id }) => id === objectId)
    if (objectIndex === -1) throw new Error(`Object not found: ${objectId}`)
    if (expectedIndex !== undefined && objectIndex !== expectedIndex) {
      throw new Error(`Object index mismatch: ${objectId}`)
    }

    const objects = [...scene.objects]
    objects.splice(objectIndex, 1)
    return { ...scene, objects }
  })
}

export function moveObject(
  sceneId: string,
  objectId: string,
  from: HalfGridPoint,
  to: HalfGridPoint,
): EditorCommand {
  if (![from.x, from.y, to.x, to.y].every(Number.isInteger)) {
    throw new Error('Move coordinates must be integers')
  }

  return {
    label: 'Move object',
    apply: (project) => updateObjectById(project, sceneId, objectId, { position: { ...to } }),
    revert: (project) => updateObjectById(project, sceneId, objectId, { position: { ...from } }),
  }
}

export function paintTiles(
  sceneId: string,
  layerId: string,
  before: TileValues,
  after: TileValues,
): EditorCommand {
  return {
    label: 'Paint tiles',
    apply: (project) => setTiles(project, sceneId, layerId, after),
    revert: (project) => setTiles(project, sceneId, layerId, before),
  }
}

export function addObject(sceneId: string, object: MapObject): EditorCommand {
  return {
    label: 'Add object',
    apply: (project) => {
      const scene = project.scenes.find(({ id }) => id === sceneId)
      if (!scene) throw new Error(`Scene not found: ${sceneId}`)
      return insertObject(project, sceneId, object, scene.objects.length)
    },
    revert: (project) => removeObject(project, sceneId, object.id),
  }
}

type SpawnPoint = MapScene['spawnPoints'][number]
type Portal = MapScene['portals'][number]

export function addSpawnPoint(sceneId: string, spawn: SpawnPoint): EditorCommand {
  return {
    label: 'Add spawn point',
    apply: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene, spawnPoints: [...scene.spawnPoints, spawn],
    })),
    revert: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene, spawnPoints: scene.spawnPoints.filter(({ id }) => id !== spawn.id),
    })),
  }
}

export function addPortal(sceneId: string, portal: Portal): EditorCommand {
  return {
    label: 'Add portal',
    apply: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene, portals: [...scene.portals, portal],
    })),
    revert: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene, portals: scene.portals.filter(({ id }) => id !== portal.id),
    })),
  }
}

export function movePortal(sceneId: string, portalId: string, from: HalfGridPoint, to: HalfGridPoint): EditorCommand {
  const setPosition = (project: MapProject, position: HalfGridPoint) => updateScene(project, sceneId, (scene) => ({
    ...scene,
    portals: scene.portals.map((portal) => portal.id === portalId ? { ...portal, position: { ...position } } : portal),
  }))
  return { label: 'Move portal', apply: (project) => setPosition(project, to), revert: (project) => setPosition(project, from) }
}

export function deletePortal(sceneId: string, portal: Portal): EditorCommand {
  return {
    label: 'Delete portal',
    apply: (project) => updateScene(project, sceneId, (scene) => ({ ...scene, portals: scene.portals.filter(({ id }) => id !== portal.id) })),
    revert: (project) => updateScene(project, sceneId, (scene) => ({ ...scene, portals: [...scene.portals, portal] })),
  }
}

export function deleteObject(
  sceneId: string,
  object: MapObject,
  objectIndex: number,
): EditorCommand {
  let pairedPortal: Portal | undefined
  return {
    label: 'Delete object',
    apply: (project) => {
      const scene = project.scenes.find(({ id }) => id === sceneId)
      pairedPortal = scene?.portals.find(({ id }) => id === object.id)
      return updateScene(removeObject(project, sceneId, object.id, objectIndex), sceneId, (nextScene) => ({
        ...nextScene, portals: nextScene.portals.filter(({ id }) => id !== object.id),
      }))
    },
    revert: (project) => updateScene(insertObject(project, sceneId, object, objectIndex), sceneId, (scene) => ({
      ...scene,
      portals: pairedPortal && !scene.portals.some(({ id }) => id === pairedPortal!.id)
        ? [...scene.portals, pairedPortal]
        : scene.portals,
    })),
  }
}

export function updateObject(
  sceneId: string,
  objectId: string,
  before: Partial<MapObject>,
  after: Partial<MapObject>,
): EditorCommand {
  return {
    label: 'Update object',
    apply: (project) => updateObjectById(project, sceneId, objectId, after),
    revert: (project) => updateObjectById(project, sceneId, objectId, before),
  }
}

export function reorderLayers(
  sceneId: string,
  before: readonly string[],
  after: readonly string[],
): EditorCommand {
  return {
    label: 'Reorder layers',
    apply: (project) => setLayerOrder(project, sceneId, after),
    revert: (project) => setLayerOrder(project, sceneId, before),
  }
}
