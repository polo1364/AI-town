type Point = { x: number; y: number }

export interface ContourOptions {
  /** Laplacian relaxation passes on the cell-step outline; turns staircase banks into gradual curves. */
  relax?: number
  /** Scene size in cells. Outline points on the scene border stay pinned so regions still reach the edge. */
  bounds?: { width: number; height: number }
}

/** Return smoothed closed outlines for the union of the selected grid cells. */
export function terrainContours(keys: readonly string[], gridSize: number, iterations = 2, options: ContourOptions = {}): Point[][] {
  const cells = new Set(keys)
  const edges: Array<[Point, Point]> = []
  for (const key of cells) {
    const [x, y] = key.split(',').map(Number)
    if (!cells.has(`${x},${y - 1}`)) edges.push([{ x, y }, { x: x + 1, y }])
    if (!cells.has(`${x + 1},${y}`)) edges.push([{ x: x + 1, y }, { x: x + 1, y: y + 1 }])
    if (!cells.has(`${x},${y + 1}`)) edges.push([{ x: x + 1, y: y + 1 }, { x, y: y + 1 }])
    if (!cells.has(`${x - 1},${y}`)) edges.push([{ x, y: y + 1 }, { x, y }])
  }
  const pointKey = ({ x, y }: Point) => `${x},${y}`
  const starts = new Map<string, number[]>()
  edges.forEach(([from], index) => starts.set(pointKey(from), [...(starts.get(pointKey(from)) ?? []), index]))
  const used = new Set<number>()
  const loops: Point[][] = []
  for (let first = 0; first < edges.length; first += 1) {
    if (used.has(first)) continue
    const loop = [edges[first][0]]
    let edgeIndex = first
    while (!used.has(edgeIndex)) {
      used.add(edgeIndex)
      const end = edges[edgeIndex][1]
      if (pointKey(end) === pointKey(loop[0])) break
      loop.push(end)
      edgeIndex = (starts.get(pointKey(end)) ?? []).find((candidate) => !used.has(candidate)) ?? -1
      if (edgeIndex < 0) break
    }
    if (loop.length < 3) continue
    let cellPoints = loop
    const { relax = 0, bounds } = options
    if (relax > 0) {
      const pinned = loop.map(({ x, y }) => Boolean(bounds) && (x <= 0 || y <= 0 || x >= bounds!.width || y >= bounds!.height))
      for (let pass = 0; pass < relax; pass += 1) {
        cellPoints = cellPoints.map((point, index) => {
          if (pinned[index]) return point
          const previous = cellPoints[(index - 1 + cellPoints.length) % cellPoints.length]
          const next = cellPoints[(index + 1) % cellPoints.length]
          return { x: previous.x * 0.25 + point.x * 0.5 + next.x * 0.25, y: previous.y * 0.25 + point.y * 0.5 + next.y * 0.25 }
        })
      }
    }
    let points = cellPoints.map(({ x, y }) => ({ x: x * gridSize, y: y * gridSize }))
    for (let pass = 0; pass < iterations; pass += 1) {
      points = points.flatMap((point, index) => {
        const next = points[(index + 1) % points.length]
        return [
          { x: point.x * 0.75 + next.x * 0.25, y: point.y * 0.75 + next.y * 0.25 },
          { x: point.x * 0.25 + next.x * 0.75, y: point.y * 0.25 + next.y * 0.75 },
        ]
      })
    }
    loops.push(points)
  }
  return loops
}
