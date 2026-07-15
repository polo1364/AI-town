import type { CardinalRotation, CollisionRect, HalfGridPoint } from '../domain/mapProject'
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
import cafeBookshelf0Src from './cafe/directions/cafe-bookshelf-0.png'
import cafeBookshelf90Src from './cafe/directions/cafe-bookshelf-90.png'
import cafeBookshelf180Src from './cafe/directions/cafe-bookshelf-180.png'
import cafeBookshelf270Src from './cafe/directions/cafe-bookshelf-270.png'
import cafeCabinet0Src from './cafe/directions/cafe-cabinet-0.png'
import cafeCabinet90Src from './cafe/directions/cafe-cabinet-90.png'
import cafeCabinet180Src from './cafe/directions/cafe-cabinet-180.png'
import cafeCabinet270Src from './cafe/directions/cafe-cabinet-270.png'
import cafeChair0Src from './cafe/directions/cafe-chair-0.png'
import cafeChair90Src from './cafe/directions/cafe-chair-90.png'
import cafeChair180Src from './cafe/directions/cafe-chair-180.png'
import cafeChair270Src from './cafe/directions/cafe-chair-270.png'
import cafeCounter0Src from './cafe/directions/cafe-counter-0.png'
import cafeCounter90Src from './cafe/directions/cafe-counter-90.png'
import cafeCounter180Src from './cafe/directions/cafe-counter-180.png'
import cafeCounter270Src from './cafe/directions/cafe-counter-270.png'
import cafeDisplayCase0Src from './cafe/directions/cafe-display-case-0.png'
import cafeDisplayCase90Src from './cafe/directions/cafe-display-case-90.png'
import cafeDisplayCase180Src from './cafe/directions/cafe-display-case-180.png'
import cafeDisplayCase270Src from './cafe/directions/cafe-display-case-270.png'
import cafeMachine0Src from './cafe/directions/cafe-machine-0.png'
import cafeMachine90Src from './cafe/directions/cafe-machine-90.png'
import cafeMachine180Src from './cafe/directions/cafe-machine-180.png'
import cafeMachine270Src from './cafe/directions/cafe-machine-270.png'
import cafeSofa0Src from './cafe/directions/cafe-sofa-0.png'
import cafeSofa90Src from './cafe/directions/cafe-sofa-90.png'
import cafeSofa180Src from './cafe/directions/cafe-sofa-180.png'
import cafeSofa270Src from './cafe/directions/cafe-sofa-270.png'
import cafeSquareTable0Src from './cafe/directions/cafe-square-table-0.png'
import cafeSquareTable90Src from './cafe/directions/cafe-square-table-90.png'
import cafeSquareTable180Src from './cafe/directions/cafe-square-table-180.png'
import cafeSquareTable270Src from './cafe/directions/cafe-square-table-270.png'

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
  directionalSources?: Partial<Record<CardinalRotation, string>>
}

const asset = (
  id: string,
  name: string,
  category: AssetCategory,
  src: string,
  width = 2,
  height = 2,
  defaultCollision: CollisionRect[] = [],
  directionalSources?: Partial<Record<CardinalRotation, string>>,
): AssetDefinition => ({
  id,
  name,
  category,
  src,
  sizeInHalfGrid: { width, height },
  anchor: { x: 0, y: 0 },
  defaultCollision,
  kind: 'asset',
  directionalSources,
})

const directions = (
  zero: string,
  ninety: string,
  oneEighty: string,
  twoSeventy: string,
): Record<CardinalRotation, string> => ({ 0: zero, 90: ninety, 180: oneEighty, 270: twoSeventy })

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
  asset('cafe-counter', 'L 型咖啡櫃台', 'furniture', cafeCounterSrc, 16, 8, solid(16, 8), directions(cafeCounter0Src, cafeCounter90Src, cafeCounter180Src, cafeCounter270Src)),
  asset('cafe-display-case', '甜點展示櫃', 'furniture', cafeDisplayCaseSrc, 10, 8, solid(10, 8), directions(cafeDisplayCase0Src, cafeDisplayCase90Src, cafeDisplayCase180Src, cafeDisplayCase270Src)),
  asset('cafe-machine', '咖啡機工作站', 'furniture', cafeMachineSrc, 8, 8, solid(8, 8), directions(cafeMachine0Src, cafeMachine90Src, cafeMachine180Src, cafeMachine270Src)),
  asset('cafe-round-table', '雙人圓桌', 'furniture', cafeRoundTableSrc, 8, 8, solid(8, 8)),
  asset('cafe-square-table', '方形咖啡桌', 'furniture', cafeSquareTableSrc, 8, 8, solid(8, 8), directions(cafeSquareTable0Src, cafeSquareTable90Src, cafeSquareTable180Src, cafeSquareTable270Src)),
  asset('cafe-chair', '綠絨單椅', 'furniture', cafeChairSrc, 5, 7, solid(5, 7), directions(cafeChair0Src, cafeChair90Src, cafeChair180Src, cafeChair270Src)),
  asset('cafe-sofa', '綠絨雙人沙發', 'furniture', cafeSofaSrc, 12, 8, solid(12, 8), directions(cafeSofa0Src, cafeSofa90Src, cafeSofa180Src, cafeSofa270Src)),
  asset('cafe-bookshelf', '胡桃木書櫃', 'furniture', cafeBookshelfSrc, 7, 13, solid(7, 13), directions(cafeBookshelf0Src, cafeBookshelf90Src, cafeBookshelf180Src, cafeBookshelf270Src)),
  asset('cafe-cabinet', '收納矮櫃', 'furniture', cafeCabinetSrc, 10, 7, solid(10, 7), directions(cafeCabinet0Src, cafeCabinet90Src, cafeCabinet180Src, cafeCabinet270Src)),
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

export const getAssetSource = (assetDefinition: AssetDefinition, rotation: CardinalRotation): string =>
  assetDefinition.directionalSources?.[rotation] ?? assetDefinition.src
