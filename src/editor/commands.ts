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
    return { ...scene, objects }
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

export function moveObject(
  sceneId: string,
  objectId: string,
  from: HalfGridPoint,
  to: HalfGridPoint,
): EditorCommand {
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
    apply: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene,
      objects: [...scene.objects, object],
    })),
    revert: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene,
      objects: scene.objects.filter(({ id }) => id !== object.id),
    })),
  }
}

export function deleteObject(
  sceneId: string,
  object: MapObject,
  objectIndex: number,
): EditorCommand {
  return {
    label: 'Delete object',
    apply: (project) => updateScene(project, sceneId, (scene) => ({
      ...scene,
      objects: scene.objects.filter(({ id }) => id !== object.id),
    })),
    revert: (project) => updateScene(project, sceneId, (scene) => {
      const objects = [...scene.objects]
      objects.splice(objectIndex, 0, object)
      return { ...scene, objects }
    }),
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
