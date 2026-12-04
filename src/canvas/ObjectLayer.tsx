import type Konva from 'konva'
import { Group, Image as KonvaImage, Layer, Rect, Text } from 'react-konva'

import { getAsset, getAssetSource } from '../assets/manifest'
import type { HalfGridPoint, MapObject } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
import { useAssetImage } from './assetImage'
import { objectVisualBounds } from './objectVisualBounds'
import { groupOriginToObjectPosition } from './objectLayerUtils'

interface ObjectLayerProps {
  objects: readonly MapObject[]
  rendering?: 'smooth' | 'pixel'
  gridSize: number
  onDragStart(object: MapObject): void
  onDragMove(objectId: string, position: HalfGridPoint): void
  onDragEnd(object: MapObject, position: HalfGridPoint): void
  onSelect(objectId: string): void
}

function EditorObject({ object, gridSize, onDragStart, onDragMove, onDragEnd, onSelect }: {
  object: MapObject
  gridSize: number
  onDragStart(object: MapObject): void
  onDragMove(objectId: string, position: HalfGridPoint): void
  onDragEnd(object: MapObject, position: HalfGridPoint): void
  onSelect(objectId: string): void
}) {
  const asset = getAsset(object.assetId)
  const image = useAssetImage(getAssetSource(asset, object.rotation))
  const halfGrid = gridSize / 2
  const bounds = rotatedBounds(
    asset.sizeInHalfGrid.width,
    asset.sizeInHalfGrid.height,
    asset.anchor,
    object.rotation,
  )
  const visual = objectVisualBounds(asset, object.rotation)
  const width = visual.width * halfGrid
  const height = visual.height * halfGrid
  const imagePosition = { x: (visual.x - bounds.x) * halfGrid, y: (visual.y - bounds.y) * halfGrid }
  const snappedPosition = (event: Konva.KonvaEventObject<DragEvent>): HalfGridPoint =>
    groupOriginToObjectPosition({ x: event.target.x(), y: event.target.y() }, bounds, gridSize)

  return (
    <Group
      draggable={!object.locked}
      id={object.id}
      onClick={() => onSelect(object.id)}
      onDragStart={() => onDragStart(object)}
      onDragMove={(event) => onDragMove(object.id, snappedPosition(event))}
      onDragEnd={(event) => onDragEnd(object, snappedPosition(event))}
      x={(object.position.x + bounds.x) * halfGrid}
      y={(object.position.y + bounds.y) * halfGrid}
    >
      {image ? <KonvaImage {...imagePosition} image={image} width={width} height={height} /> : (
          <Rect {...imagePosition} width={width} height={height} fill="#7f1d1d" stroke="#fca5a5" />
      )}
      {(!image || asset.kind === 'placeholder') && (
          <Text
            {...imagePosition}
            align="center"
            ellipsis
            fill="#fee2e2"
            fontSize={10}
            height={height}
            padding={3}
            text={object.assetId}
            verticalAlign="middle"
            width={width}
            wrap="none"
          />
      )}
    </Group>
  )
}

export function ObjectLayer(props: ObjectLayerProps) {
  const rendering = props.rendering ?? 'pixel'
  return (
    <Layer imageSmoothingEnabled={rendering === 'smooth'} name={rendering === 'pixel' ? 'objects' : 'objects-smooth'}>
      {props.objects.filter(({ visible, assetId }) => visible && getAsset(assetId).rendering === rendering).map((object) => (
        <EditorObject {...props} key={object.id} object={object} />
      ))}
    </Layer>
  )
}
