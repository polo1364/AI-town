import { describe, expect, it } from 'vitest'
import { assets, getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { terrainContours } from '../canvas/terrainContours'
import { buildWalkGrid, findPath } from '../preview/navigation'
import { mapProjectSchema } from './mapProjectSchema'
import { validateProject } from '../validation/projectValidation'
import { apartmentFloors, apartmentUnits, COUNTER_TOP, createTownProject, HOUSE_SIZE, leisureSpots, ON_COUNTER, SHOP_SIZE, OLD_TOWN_HEIGHT, TOWN_GATE_SPAWN, TOWN_HEIGHT, townBuildings } from './townProject'

describe('independent morning town', () => {
  it('向東擴建後，鋪面和可走路線都能延伸到新的地圖邊界', () => {
    const project = createTownProject('east-extension')
    const town = project.scenes[0]
    const gate = town.spawnPoints.find(({ id }) => id === TOWN_GATE_SPAWN)!.position
    const roadY = Math.floor(gate.y / 2)
    const tiles = town.tileLayers[0].tiles
    const oldWidth = town.width
    town.width += 4
    for (let x = oldWidth; x < town.width; x++) {
      for (let y = 0; y < town.height; y++) tiles[`${x},${y}`] = y === roadY ? 'town-path' : 'town-grass'
    }
    expect(validateProject(project, assets)).toEqual([])
    const road = Object.keys(tiles).filter((key) => tiles[key] === 'town-path')
    const outlines = terrainContours(road, project.gridSize, 2, { bounds: town })
    expect(outlines.flat().some(({ x }) => x === town.width * project.gridSize)).toBe(true)
    expect(findPath(buildWalkGrid(town, assets), gate, { x: town.width * 2 - 1, y: gate.y }).path).not.toBeNull()
  })

  it('室內不會站在牆上，也不會站在吧台、床尾、椅背或櫃子的畫面上', () => {
    for (const room of createTownProject('test-town').scenes.filter(({ kind }) => kind === 'indoor')) {
      const grid = buildWalkGrid(room, assets)
      const wall = Object.entries(room.tileLayers[0].tiles).filter(([, tile]) => tile === 'town-room-wall').map(([cell]) => cell.split(',').map(Number))
      for (const [x, y] of wall) expect(grid.walkable[y * 2][x * 2], `${room.id} 牆 ${x},${y}`).toBe(false)
      const onArt: string[] = []
      for (let y = 0; y < grid.height; y += 1) for (let x = 0; x < grid.width; x += 1) {
        if (!grid.walkable[y][x]) continue
        // 腳底的位置（像素）。
        const footX = x * 12 + 6
        const footY = y * 12 + 12
        for (const piece of room.objects.filter(({ collision, assetId }) => collision.length > 0 && !ON_COUNTER.has(assetId))) {
          const art = objectVisualBounds(getAsset(piece.assetId), piece.rotation)
          const left = (piece.position.x + art.x) * 12
          // 櫃台的檯面：店員可以站在櫃台後面（下半身被櫃台擋住）。
          const top = (piece.position.y + art.y + (COUNTER_TOP[piece.assetId] ?? 0)) * 12
          if (footX > left + 4 && footX < left + art.width * 12 - 4 && footY > top + 4 && footY <= (piece.position.y + art.y + art.height) * 12) onArt.push(`${x},${y} ${piece.id}`)
        }
      }
      expect(onArt, room.id).toEqual([])
    }
  })

  it('keeps residents out of the river and the lake except on the bridges and the pier', () => {
    const outside = createTownProject('test-town').scenes[0]
    const grid = buildWalkGrid(outside, assets)
    const tiles = outside.tileLayers[0].tiles
    // 一格地形是 2×2 個半格；只要有一個半格能走，就代表居民會走進水裡。
    const wet = Object.entries(tiles).filter(([, tile]) => tile === 'town-water').map(([cell]) => cell.split(',').map(Number))
      .filter(([x, y]) => [0, 1].some((dy) => [0, 1].some((dx) => grid.walkable[y * 2 + dy]?.[x * 2 + dx])))
    // 能走的水只有：溪流木橋（第 17～19 列）、鏡湖北邊的木橋（第 41～43 列）和釣魚棧橋（第 48～52 列）。
    const onCrossing = ([x, y]: number[]) => (y >= 17 && y <= 19) || (y >= 41 && y <= 43) || (x >= 38 && x <= 40 && y >= 48 && y <= 52)
    expect(wet.filter((cell) => !onCrossing(cell))).toEqual([])
    // 溪流木橋只有橋面（第 36、37 半格列，都落在第 18 列）能走：4 格寬 × 1 列。
    expect(wet.filter(([, y]) => y <= 38).length, 'the upper stream is blocked except under the bridge').toBe(4)
  })

  it('has furnished interiors (shops, homes, police and fire stations) and valid two-way doors', () => {
    const project = createTownProject('test-town')
    expect(project.scenes).toHaveLength(1 + (townBuildings.length - 2) * 2 + apartmentFloors.length + apartmentUnits.length)
    expect(apartmentFloors).toHaveLength(20)
    expect(apartmentUnits).toHaveLength(36)
    expect(validateProject(project, assets)).toEqual([])
    const outside = project.scenes[0]
    const outsideGrid = buildWalkGrid(outside, assets)
    expect(findPath(outsideGrid, { x: 80, y: 36 }, { x: 100, y: 36 }).path).not.toBeNull()
    expect(outside.objects.filter(({ id }) => id.startsWith('bridge-rail-'))).toHaveLength(0)
    expect(outside.objects.find(({ assetId }) => assetId === 'town-bridge')).toMatchObject({ position: { x: 84, y: 33 } })
    for (const building of townBuildings) {
      const room = project.scenes.find(({ id }) => id === building.sceneId)!
      const residential = building.sceneId.startsWith('home-')
      const apartment = building.sceneId === 'apartment-lobby' || building.sceneId === 'apartment-b-lobby'
      const size = residential ? HOUSE_SIZE : SHOP_SIZE[building.sceneId] ?? { width: 14, height: apartment ? 9 : 11 }
      expect(room).toMatchObject({ ...size, width: size.width + (apartment ? 0 : 3) })
      expect(room.objects.length).toBeGreaterThanOrEqual(7)
      expect(room.portals.find(({ id }) => id.endsWith('-exit'))?.targetSceneId).toBe(outside.id)
      expect(findPath(outsideGrid, outside.spawnPoints[0].position, building.door).path, `${building.sceneId} exterior route`).not.toBeNull()
      const grid = buildWalkGrid(room, assets)
      expect(findPath(grid, room.spawnPoints[0].position, room.portals[0].position).path).not.toBeNull()
      if (!apartment) {
        const up = room.portals.find(({ id }) => id.endsWith('-stairs-up'))!
        const upper = project.scenes.find(({ id }) => id === up.targetSceneId)!
        const down = upper.portals[0]
        expect(upper.objects.length).toBeGreaterThanOrEqual(7)
        expect(down.targetSceneId).toBe(room.id)
        const entry = upper.spawnPoints.find(({ id }) => id === up.targetSpawnId)!
        const landing = room.spawnPoints.find(({ id }) => id === down.targetSpawnId)!
        expect(findPath(grid, room.spawnPoints[0].position, up.position).path, room.id).not.toBeNull()
        expect(findPath(buildWalkGrid(upper, assets), entry.position, down.position).path, upper.id).not.toBeNull()
        expect(findPath(grid, landing.position, room.portals[0].position).path, room.id).not.toBeNull()
      }
      for (const piece of room.objects.filter(({ interaction }) => interaction)) {
        expect(
          findPath(grid, room.spawnPoints[0].position, piece.interaction!.standAt).path,
          `${room.id} destination for ${piece.id}`,
        ).not.toBeNull()
      }
    }
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')!
    const rugIndex = cafe.objects.findIndex(({ assetId }) => assetId === 'town-round-rug')
    const tableIndex = cafe.objects.findIndex(({ id }) => id === 'cafe-interior-table-a')
    expect(rugIndex).toBeGreaterThanOrEqual(0)
    expect(rugIndex).toBeLessThan(tableIndex)
    expect(assets.find(({ id }) => id === 'town-round-rug')?.visualSizeByRotation?.[0]).toEqual({ width: 85, height: 85 })
    // 店家、小屋和大廳每間都不一樣；大樓同一層的兩戶左右相反。
    const layout = ({ objects }: (typeof project.scenes)[number]) => objects.map(({ assetId, position }) => `${assetId}:${position.x},${position.y}`).join('|')
    const shops = project.scenes.slice(1).filter(({ id }) => !apartmentFloors.some(({ sceneId, level }) => level > 1 && sceneId === id) && !apartmentUnits.some(({ sceneId }) => sceneId === id))
    expect(new Set(shops.map(layout)).size).toBe(shops.length)
    for (const unit of apartmentUnits.filter(({ side }) => side === 'a')) {
      const other = project.scenes.find(({ id }) => id === unit.sceneId.replace(/-a$/, '-b'))!
      expect(layout(project.scenes.find(({ id }) => id === unit.sceneId)!)).not.toBe(layout(other))
    }
  })

  it('builds a new district across the river with two ten-floor elevator towers and a town gate', () => {
    const project = createTownProject('test-town')
    const outside = project.scenes[0]
    const grid = buildWalkGrid(outside, assets)
    const gate = outside.spawnPoints.find(({ id }) => id === TOWN_GATE_SPAWN)!
    expect(grid.walkable[gate.position.y][gate.position.x]).toBe(true)
    // 從小鎮入口走得到每一棟房子與溪邊釣魚處。
    for (const building of townBuildings) {
      expect(findPath(grid, gate.position, building.door).path, `${building.sceneId} from the gate`).not.toBeNull()
    }
    const fishing = outside.objects.find(({ id }) => id === 'river-fishing-spot')!
    expect(findPath(grid, gate.position, fishing.interaction!.standAt).path).not.toBeNull()
    const scene = (id: string) => project.scenes.find((candidate) => candidate.id === id)!
    for (const floor of apartmentFloors) {
      const room = scene(floor.sceneId)
      expect(room.name).toBe(floor.name)
      // 每層的電梯可以直接到其他每一層。
      const elevatorTargets = room.portals.filter(({ id }) => id.includes('-elevator')).map(({ targetSceneId }) => targetSceneId).sort()
      expect(elevatorTargets).toEqual(apartmentFloors.filter(({ level, tower }) => tower === floor.tower && level !== floor.level).map(({ sceneId }) => sceneId).sort())
      // 走廊上有兩戶的大門，門後就是那一戶，出來回到同一扇門前。
      const doors = room.portals.filter(({ id }) => id.includes('-door-'))
      expect(doors.map(({ targetSceneId }) => targetSceneId)).toEqual(apartmentUnits.filter(({ floorSceneId }) => floorSceneId === floor.sceneId).map(({ sceneId }) => sceneId))
      const roomGrid = buildWalkGrid(room, assets)
      for (const spawn of room.spawnPoints) {
        for (const portal of room.portals) expect(findPath(roomGrid, spawn.position, portal.position).path, `${room.id} ${spawn.id} → ${portal.id}`).not.toBeNull()
        for (const piece of room.objects.filter(({ interaction }) => interaction)) {
          expect(findPath(roomGrid, spawn.position, piece.interaction!.standAt).path, `${room.id} ${spawn.id} → ${piece.id}`).not.toBeNull()
        }
      }
      for (const portal of room.portals) {
        expect(scene(portal.targetSceneId).spawnPoints.some(({ id }) => id === portal.targetSpawnId), `${portal.id} lands somewhere`).toBe(true)
      }
    }
    for (const tower of ['a', 'b'] as const) {
      expect(apartmentUnits.filter((unit) => unit.tower === tower).map(({ number }) => number))
        .toEqual(Array.from({ length: 9 }, (_, index) => [`${index + 2}01`, `${index + 2}02`]).flat())
    }
    for (const unit of apartmentUnits) {
      const room = scene(unit.sceneId)
      expect(room.objects.filter(({ assetId }) => assetId === 'town-bed')).toHaveLength(1)
      expect(room.portals).toEqual([expect.objectContaining({ targetSceneId: unit.floorSceneId, targetSpawnId: `${unit.sceneId}-outside` })])
      const roomGrid = buildWalkGrid(room, assets)
      for (const piece of room.objects.filter(({ interaction }) => interaction)) {
        expect(findPath(roomGrid, room.spawnPoints[0].position, piece.interaction!.standAt).path, `${room.id} → ${piece.id}`).not.toBeNull()
      }
    }
  })

  it('extends south with a pine hill, a lake and a market street that residents can reach', () => {
    const project = createTownProject('test-town')
    const outside = project.scenes[0]
    expect(outside.height).toBe(TOWN_HEIGHT)
    const grid = buildWalkGrid(outside, assets)
    const gate = outside.spawnPoints.find(({ id }) => id === TOWN_GATE_SPAWN)!
    const south = outside.objects.filter(({ interaction, position }) => interaction && position.y >= OLD_TOWN_HEIGHT * 2)
    expect(south.length).toBeGreaterThanOrEqual(8)
    for (const piece of south) {
      expect(findPath(grid, gate.position, piece.interaction!.standAt).path, `${piece.id} from the gate`).not.toBeNull()
    }
    // 每一種休閒活動，南邊都有地方可以做。
    for (const spot of leisureSpots) {
      expect(south.some(({ interaction }) => spot.words.some((word) => interaction!.action.includes(word))), spot.id).toBe(true)
    }
    // 湖水走不進去，只有棧橋與南橋上可以站。
    const lakeCenter = { x: 46 * 2, y: 55 * 2 }
    expect(grid.walkable[lakeCenter.y][lakeCenter.x]).toBe(false)
    expect(outside.tileLayers[0].tiles['46,55']).toBe('town-water')
  })

  it('keeps every room within the version 1 map format, with nothing lost when written out as JSON', () => {
    const project = createTownProject('test-town')
    expect(mapProjectSchema.parse(JSON.parse(JSON.stringify(project)))).toEqual(project)
  })
})
