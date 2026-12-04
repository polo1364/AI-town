import type { AssetDefinition } from '../assets/manifest'
import type { CardinalRotation, CollisionRect } from '../domain/mapProject'
import { rotatedBounds } from '../domain/rotation'

/** Display geometry is independent of the unchanged logical footprint and drag anchor. */
export function objectVisualBounds(asset: AssetDefinition, rotation: CardinalRotation): CollisionRect {
  const footprint = rotatedBounds(asset.sizeInHalfGrid.width, asset.sizeInHalfGrid.height, asset.anchor, rotation)
  const visual = asset.visualSizeByRotation?.[rotation]
  if (!visual) return footprint
  const width = visual.width / 12
  const height = visual.height / 12
  if (asset.visualAlignment === 'top-left') return { ...footprint, width, height }
  return {
    x: footprint.x + (footprint.width - width) / 2,
    y: footprint.y + footprint.height - height,
    width,
    height,
  }
}
