import type Konva from 'konva'
import { Group, Image as KonvaImage, Layer, Rect, Text } from 'react-konva'

import { getAsset, getAssetSource } from '../assets/manifest'
import type { HalfGridPoint, MapObject } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'
import { useAssetImage } from './assetImage'

interface ObjectLayerProps {
  objects: readonly MapObject[]
  gridSize: number
  onDragStart(object: MapObject): void
  onDragMove(objectId: string, position: HalfGridPoint): void
  onDragEnd(object: MapObject, position: HalfGridPoint): void
  onSelect(objectId: string): void
}

const pixelsToHalfGrid = (value: number, gridSize: number) => Math.round(value / (gridSize / 2))

export const groupOriginToObjectPosition = (
  origin: HalfGridPoint,
  boundsOffset: HalfGridPoint,
  gridSize: number,
): HalfGridPoint => ({
  x: pixelsToHalfGrid(origin.x, gridSize) - boundsOffset.x,
  y: pixelsToHalfGrid(origin.y, gridSize) - boundsOffset.y,
})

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
  const width = bounds.width * halfGrid
  const height = bounds.height * halfGrid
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
      {image ? <KonvaImage image={image} width={width} height={height} /> : (
          <Rect width={width} height={height} fill="#7f1d1d" stroke="#fca5a5" />
      )}
      {(!image || asset.kind === 'placeholder') && (
          <Text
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
  return (
    <Layer imageSmoothingEnabled={false} name="objects">
      {props.objects.filter(({ visible }) => visible).map((object) => (
        <EditorObject {...props} key={object.id} object={object} />
      ))}
    </Layer>
  )
}
