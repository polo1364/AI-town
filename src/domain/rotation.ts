import type { CardinalRotation, CollisionRect, HalfGridPoint } from './mapProject'

export function rotatePoint({ x, y }: HalfGridPoint, rotation: CardinalRotation): HalfGridPoint {
  switch (rotation) {
    case 0: return { x, y }
    case 90: return { x: -y, y: x }
    case 180: return { x: -x, y: -y }
    case 270: return { x: y, y: -x }
  }
}

export function rotateCollisionRect(
  rect: CollisionRect,
  anchor: HalfGridPoint,
  rotation: CardinalRotation,
): CollisionRect {
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x, y: rect.y + rect.height },
    { x: rect.x + rect.width, y: rect.y + rect.height },
  ].map(({ x, y }) => rotatePoint({ x: x - anchor.x, y: y - anchor.y }, rotation))
  const xs = corners.map(({ x }) => x)
  const ys = corners.map(({ y }) => y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return {
    x: minX === 0 ? 0 : minX,
    y: minY === 0 ? 0 : minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

export function rotatedBounds(
  width: number,
  height: number,
  anchor: HalfGridPoint,
  rotation: CardinalRotation,
): CollisionRect {
  return rotateCollisionRect({ x: 0, y: 0, width, height }, anchor, rotation)
}
