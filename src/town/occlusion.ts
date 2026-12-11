import { ON_COUNTER } from '../domain/townProject'
import type { MapObject } from '../domain/mapProject'
import type { PixelRect } from './ambientMotion'
import { POSE_CELL_SIZE, POSE_PIVOT } from './actionPoses'

/**
 * 居民一律畫在物件上面的那一層。站在樹、房子、攤位後面時，要把擋在前面的物件在他身上補畫回來。
 * 「擋路的物件」才算：地毯、橋、棧橋這些本來就要踩上去的東西沒有碰撞，不會蓋住人。
 */
export interface Occluder { id: string; rect: PixelRect; base: number }

export function occludersOf(objects: readonly MapObject[], visualOf: (object: MapObject) => PixelRect): Occluder[] {
  return objects.filter((object) => object.visible && (object.collision.length > 0 || ON_COUNTER.has(object.assetId)) && object.assetId !== 'portal').map((object) => {
    const rect = visualOf(object)
    return { id: object.id, rect, base: rect.y + rect.height }
  })
}

/** 居民身體的範圍（像素）：腳在 (footX, footY)，身高 height。 */
export const residentBox = (footX: number, footY: number, height: number): PixelRect => {
  const width = height * 2 / 3
  return { x: footX - width / 2, y: footY - height, width, height }
}

/**
 * 正面坐著的人（沙發、長椅、扶手椅）：對位點在臀部 (hipX, hipY)，小腿垂到座位前面的地上。
 * 回傳身體的範圍和腳底的位置，用來找擋在腳前面的茶几。
 */
export const seatedBox = (hipX: number, hipY: number, height: number) => {
  const footY = hipY + height * (1 - POSE_PIVOT.sit.y / POSE_CELL_SIZE.height)
  return { box: residentBox(hipX, footY, height), footY }
}

/** 擋在這個人前面的物件：物件的底比他的腳還靠前（畫面更下面），而且圖和他的身體重疊。 */
export function frontOccluders(occluders: readonly Occluder[], box: PixelRect, footY: number): Occluder[] {
  return occluders.filter(({ rect, base }) => base > footY + 0.5
    && rect.x < box.x + box.width && rect.x + rect.width > box.x
    && rect.y < box.y + box.height && rect.y + rect.height > box.y)
}
