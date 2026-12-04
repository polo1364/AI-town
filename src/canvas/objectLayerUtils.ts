import type { HalfGridPoint } from '../domain/mapProject'

const pixelsToHalfGrid = (value: number, gridSize: number) => Math.round(value / (gridSize / 2))

export const groupOriginToObjectPosition = (
  origin: HalfGridPoint,
  boundsOffset: HalfGridPoint,
  gridSize: number,
): HalfGridPoint => ({
  x: pixelsToHalfGrid(origin.x, gridSize) - boundsOffset.x,
  y: pixelsToHalfGrid(origin.y, gridSize) - boundsOffset.y,
})
