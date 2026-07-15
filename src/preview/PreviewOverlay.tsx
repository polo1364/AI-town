import { Layer, Rect } from 'react-konva'

import type { HalfGridPoint } from '../domain/mapProject'

export function PreviewOverlay({ visited, path, gridSize }: {
  visited: readonly HalfGridPoint[]
  path: readonly HalfGridPoint[] | null
  gridSize: number
}) {
  const halfGrid = gridSize / 2
  const pathKeys = new Set(path?.map(({ x, y }) => `${x},${y}`) ?? [])
  return (
    <Layer listening={false} name="path-preview">
      {visited.map((point) => (
        <Rect
          fill={pathKeys.has(`${point.x},${point.y}`) ? 'rgba(34, 197, 94, .55)' : 'rgba(56, 189, 248, .2)'}
          height={halfGrid}
          key={`${point.x},${point.y}`}
          width={halfGrid}
          x={point.x * halfGrid}
          y={point.y * halfGrid}
        />
      ))}
    </Layer>
  )
}
