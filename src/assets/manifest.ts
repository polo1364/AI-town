import type { CollisionRect, HalfGridPoint } from '../domain/mapProject'
import grassSrc from './placeholders/grass.svg'
import houseSrc from './placeholders/house.svg'
import interactionSrc from './placeholders/interaction.svg'
import placeholderSrc from './placeholders/placeholder.svg'
import portalSrc from './placeholders/portal.svg'
import roadSrc from './placeholders/road.svg'
import spawnSrc from './placeholders/spawn.svg'
import tableSrc from './placeholders/table.svg'
import cafeBookshelfSrc from './cafe/cafe-bookshelf.png'
import cafeCabinetSrc from './cafe/cafe-cabinet.png'
import cafeChairSrc from './cafe/cafe-chair.png'
import cafeCounterSrc from './cafe/cafe-counter.png'
import cafeDisplayCaseSrc from './cafe/cafe-display-case.png'
import cafeMachineSrc from './cafe/cafe-machine.png'
import cafePendantLightSrc from './cafe/cafe-pendant-light.png'
import cafePlantSrc from './cafe/cafe-plant.png'
import cafeRoomShellSrc from './cafe/cafe-room-shell.png'
import cafeRoundTableSrc from './cafe/cafe-round-table.png'
import cafeRugSrc from './cafe/cafe-rug.png'
import cafeSmallPlantSrc from './cafe/cafe-small-plant.png'
import cafeSofaSrc from './cafe/cafe-sofa.png'
import cafeSquareTableSrc from './cafe/cafe-square-table.png'
import cafeWallLightSrc from './cafe/cafe-wall-light.png'
import warmWallSrc from './cafe/warm-wall.png'
import woodFloorSrc from './cafe/wood-floor.png'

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
  defaultCollision: CollisionRect[] = [],
): AssetDefinition => ({
  id,
  name,
  category,
  src,
  sizeInHalfGrid: { width, height },
  anchor: { x: 0, y: 0 },
  defaultCollision,
  kind: 'asset',
})

const solid = (width: number, height: number): CollisionRect[] => [{
  x: 0,
  y: Math.max(0, height - 2),
  width,
  height: Math.min(2, height),
}]

export const cafeAssets: readonly AssetDefinition[] = [
  asset('wood-floor', '胡桃木地板', 'terrain', woodFloorSrc),
  asset('warm-wall', '奶油木牆', 'terrain', warmWallSrc),
  asset('cafe-room-shell', '咖啡館室內', 'building', cafeRoomShellSrc, 64, 43),
  asset('cafe-counter', 'L 型咖啡櫃台', 'furniture', cafeCounterSrc, 16, 8, solid(16, 8)),
  asset('cafe-display-case', '甜點展示櫃', 'furniture', cafeDisplayCaseSrc, 10, 8, solid(10, 8)),
  asset('cafe-machine', '咖啡機工作站', 'furniture', cafeMachineSrc, 8, 8, solid(8, 8)),
  asset('cafe-round-table', '雙人圓桌', 'furniture', cafeRoundTableSrc, 8, 8, solid(8, 8)),
  asset('cafe-square-table', '方形咖啡桌', 'furniture', cafeSquareTableSrc, 8, 8, solid(8, 8)),
  asset('cafe-chair', '綠絨單椅', 'furniture', cafeChairSrc, 5, 7, solid(5, 7)),
  asset('cafe-sofa', '綠絨雙人沙發', 'furniture', cafeSofaSrc, 12, 8, solid(12, 8)),
  asset('cafe-bookshelf', '胡桃木書櫃', 'furniture', cafeBookshelfSrc, 7, 13, solid(7, 13)),
  asset('cafe-cabinet', '收納矮櫃', 'furniture', cafeCabinetSrc, 10, 7, solid(10, 7)),
  asset('cafe-pendant-light', '黃銅吊燈', 'decor', cafePendantLightSrc, 3, 5),
  asset('cafe-wall-light', '黃銅壁燈', 'decor', cafeWallLightSrc, 3, 4),
  asset('cafe-plant', '大型觀葉盆栽', 'decor', cafePlantSrc, 5, 7, solid(5, 7)),
  asset('cafe-small-plant', '桌上小盆栽', 'decor', cafeSmallPlantSrc, 3, 3),
  asset('cafe-rug', '綠色入口地毯', 'decor', cafeRugSrc, 10, 5),
]

export const assets: readonly AssetDefinition[] = [
  ...cafeAssets,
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
