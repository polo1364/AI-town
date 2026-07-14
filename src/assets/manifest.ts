import type { CollisionRect, HalfGridPoint } from '../domain/mapProject'
import grassSrc from './placeholders/grass.svg'
import houseSrc from './placeholders/house.svg'
import interactionSrc from './placeholders/interaction.svg'
import placeholderSrc from './placeholders/placeholder.svg'
import portalSrc from './placeholders/portal.svg'
import roadSrc from './placeholders/road.svg'
import spawnSrc from './placeholders/spawn.svg'
import tableSrc from './placeholders/table.svg'

export type AssetCategory =
  | 'terrain'
  | 'building'
  | 'furniture'
  | 'decor'
  | 'portal'
  | 'interaction'
  | 'spawn'

export interface AssetDefinition {
  id: string
  name: string
  category: AssetCategory
  src: string
  sizeInHalfGrid: { width: number; height: number }
  anchor: HalfGridPoint
  defaultCollision: CollisionRect[]
  kind: 'asset' | 'placeholder'
}

const asset = (
  id: string,
  name: string,
  category: AssetCategory,
  src: string,
  width = 2,
  height = 2,
): AssetDefinition => ({
  id,
  name,
  category,
  src,
  sizeInHalfGrid: { width, height },
  anchor: { x: 0, y: 0 },
  defaultCollision: [],
  kind: 'asset',
})

export const assets: readonly AssetDefinition[] = [
  asset('grass', 'Grass', 'terrain', grassSrc),
  asset('road', 'Road', 'terrain', roadSrc),
  asset('house', 'House', 'building', houseSrc, 6, 6),
  asset('table', 'Table', 'furniture', tableSrc, 4, 2),
  asset('portal', 'Portal', 'portal', portalSrc),
  asset('interaction', 'Interaction', 'interaction', interactionSrc),
  asset('spawn', 'Spawn', 'spawn', spawnSrc),
]

const assetsById = new Map(assets.map((definition) => [definition.id, definition]))

export function getAsset(assetId: string): AssetDefinition {
  return assetsById.get(assetId) ?? {
    ...asset('placeholder', 'Missing asset', 'decor', placeholderSrc),
    id: assetId,
    kind: 'placeholder',
  }
}
