import { getAsset } from '../assets/manifest'
import type { HalfGridPoint, MapObject, MapProject } from './mapProject'

type Interaction = NonNullable<MapObject['interaction']>

function cafeObject(
  id: string,
  assetId: string,
  name: string,
  position: HalfGridPoint,
  options: { locked?: boolean; interaction?: Interaction } = {},
): MapObject {
  return {
    id,
    assetId,
    name,
    position,
    layerId: assetId === 'cafe-room-shell' ? 'architecture' : 'objects',
    visible: true,
    locked: options.locked ?? false,
    collision: getAsset(assetId).defaultCollision.map((rect) => ({ ...rect })),
    interaction: options.interaction ?? null,
    rotation: 0,
  }
}

const interact = (
  action: string,
  standAt: HalfGridPoint,
  facing: Interaction['facing'],
): Interaction => ({ action, standAt, facing })

export function createCafeProject(projectId: string = crypto.randomUUID()): MapProject {
  return {
    schemaVersion: 1,
    projectId,
    name: 'AI 小鎮・暖陽咖啡館',
    gridSize: 24,
    assetPackIds: ['original-cafe-v1'],
    scenes: [
      {
        id: 'town-square',
        name: '小鎮廣場',
        kind: 'outdoor',
        width: 20,
        height: 15,
        tileLayers: [{ id: 'terrain', name: '地面', tiles: {} }],
        objects: [cafeObject('town-cafe-door', 'portal', '咖啡館入口', { x: 4, y: 6 })],
        spawnPoints: [{ id: 'town-spawn', position: { x: 4, y: 4 } }],
        portals: [{
          id: 'town-cafe-door',
          position: { x: 4, y: 6 },
          targetSceneId: 'cafe-interior',
          targetSpawnId: 'cafe-entrance',
        }],
      },
      {
        id: 'cafe-interior',
        name: '咖啡館室內',
        kind: 'indoor',
        width: 32,
        height: 24,
        tileLayers: [{ id: 'terrain', name: '地面', tiles: {} }],
        objects: [
          cafeObject('cafe-shell', 'cafe-room-shell', '咖啡館建築', { x: 0, y: 0 }, { locked: true }),
          cafeObject('main-counter', 'cafe-counter', 'L 型咖啡櫃台', { x: 4, y: 8 }, {
            interaction: interact('order_coffee', { x: 20, y: 14 }, 'left'),
          }),
          cafeObject('pastry-case', 'cafe-display-case', '今日甜點櫃', { x: 5, y: 22 }, {
            interaction: interact('browse_pastries', { x: 13, y: 28 }, 'up'),
          }),
          cafeObject('espresso-station', 'cafe-machine', '咖啡機工作站', { x: 18, y: 9 }),
          cafeObject('west-bookshelf', 'cafe-bookshelf', '閱讀書櫃', { x: 52, y: 8 }, {
            interaction: interact('browse_books', { x: 50, y: 18 }, 'right'),
          }),
          cafeObject('storage-cabinet', 'cafe-cabinet', '備品收納櫃', { x: 43, y: 8 }),
          cafeObject('green-sofa', 'cafe-sofa', '綠絨雙人沙發', { x: 8, y: 34 }),
          cafeObject('window-sofa', 'cafe-sofa', '窗邊雙人沙發', { x: 42, y: 34 }),
          cafeObject('round-table-a', 'cafe-round-table', '雙人圓桌 A', { x: 26, y: 20 }, {
            interaction: interact('sit_and_drink', { x: 29, y: 27 }, 'up'),
          }),
          cafeObject('round-table-b', 'cafe-round-table', '雙人圓桌 B', { x: 39, y: 22 }, {
            interaction: interact('sit_and_drink', { x: 42, y: 29 }, 'up'),
          }),
          cafeObject('square-table', 'cafe-square-table', '花瓶方桌', { x: 25, y: 34 }, {
            interaction: interact('sit_and_read', { x: 28, y: 41 }, 'up'),
          }),
          cafeObject('chair-a', 'cafe-chair', '綠絨椅 A', { x: 22, y: 25 }),
          cafeObject('chair-b', 'cafe-chair', '綠絨椅 B', { x: 33, y: 25 }),
          cafeObject('chair-c', 'cafe-chair', '綠絨椅 C', { x: 36, y: 32 }),
          cafeObject('chair-d', 'cafe-chair', '綠絨椅 D', { x: 33, y: 39 }),
          cafeObject('large-plant-a', 'cafe-plant', '入口大型盆栽', { x: 3, y: 36 }),
          cafeObject('large-plant-b', 'cafe-plant', '書櫃旁盆栽', { x: 56, y: 34 }),
          cafeObject('small-plant', 'cafe-small-plant', '桌上小盆栽', { x: 45, y: 10 }),
          cafeObject('entrance-rug', 'cafe-rug', '入口綠毯', { x: 27, y: 42 }, { locked: true }),
          cafeObject('pendant-a', 'cafe-pendant-light', '黃銅吊燈 A', { x: 25, y: 8 }),
          cafeObject('pendant-b', 'cafe-pendant-light', '黃銅吊燈 B', { x: 36, y: 8 }),
          cafeObject('wall-light-a', 'cafe-wall-light', '壁燈 A', { x: 3, y: 16 }),
          cafeObject('wall-light-b', 'cafe-wall-light', '壁燈 B', { x: 58, y: 16 }),
          cafeObject('cafe-exit', 'portal', '咖啡館出口', { x: 31, y: 44 }),
        ],
        spawnPoints: [{ id: 'cafe-entrance', position: { x: 32, y: 43 } }],
        portals: [{
          id: 'cafe-exit',
          position: { x: 31, y: 44 },
          targetSceneId: 'town-square',
          targetSpawnId: 'town-spawn',
        }],
      },
    ],
  }
}
