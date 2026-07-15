import { Image as KonvaImage, Layer, Rect, Text } from 'react-konva'

import { getAsset } from '../assets/manifest'
import type { MapScene } from '../domain/mapProject'
import { useAssetImage } from './assetImage'

interface TerrainLayerProps {
  scene: MapScene
  gridSize: number
}

function TerrainTile({ assetId, tileKey, gridSize }: {
  assetId: string
  tileKey: string
  gridSize: number
}) {
  const [x, y] = tileKey.split(',').map(Number)
  const asset = getAsset(assetId)
  const image = useAssetImage(asset.src)
  const position = { x: x * gridSize, y: y * gridSize }
  return (
    <>
      {image ? (
        <KonvaImage {...position} width={gridSize} height={gridSize} image={image} listening={false} />
      ) : (
        <Rect {...position} width={gridSize} height={gridSize} fill="#7f1d1d" listening={false} />
      )}
      {(!image || asset.kind === 'placeholder') && (
        <Text
          {...position}
          align="center"
          ellipsis
          fill="#fee2e2"
          fontSize={7}
          height={gridSize}
          listening={false}
          padding={2}
          text={assetId}
          verticalAlign="middle"
          width={gridSize}
          wrap="none"
        />
      )}
    </>
  )
}

export function TerrainLayer({ scene, gridSize }: TerrainLayerProps) {
  return (
    <Layer imageSmoothingEnabled={false} name="terrain" listening={false}>
      {scene.tileLayers.flatMap((layer) => Object.entries(layer.tiles).map(([key, assetId]) => (
        <TerrainTile assetId={assetId} gridSize={gridSize} key={`${layer.id}:${key}`} tileKey={key} />
      )))}
    </Layer>
  )
}
