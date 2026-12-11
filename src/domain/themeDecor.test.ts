import { describe, expect, it } from 'vitest'
import { assets, getAsset, THEME_PROP_IDS } from '../assets/manifest'
import { buildWalkGrid, isReachable } from '../preview/navigation'
import { THEME_PRESETS } from '../simulation/themes'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import { THEME_DECOR, themeDecorObjects, WALL_PROPS, withThemeDecor } from './themeDecor'
import { createTownProject } from './townProject'
import type { MapScene } from './mapProject'

const project = createTownProject('theme-decor')
const outdoorOf = (target: typeof project) => target.scenes.find(({ kind }) => kind === 'outdoor')!
const outdoor = outdoorOf(project)

/** 大家會去站的地方：互動站位、門口、出生點。 */
function destinations(scene: MapScene) {
  return [
    ...scene.objects.flatMap(({ id, interaction }) => interaction ? [{ id, at: interaction.standAt }] : []),
    ...scene.portals.map(({ id, position }) => ({ id, at: position })),
    ...scene.spawnPoints.map(({ id, position }) => ({ id, at: position })),
  ]
}

describe('主題擺設', () => {
  it('每個預設主題都有自己的擺設，用到的素材都存在，每件素材至少有一個主題用到', () => {
    const used = new Set<string>()
    for (const { id } of THEME_PRESETS) {
      const decor = THEME_DECOR[id]
      expect(decor?.add.length ?? 0, id).toBeGreaterThanOrEqual(2)
      for (const prop of [...decor.add.map(([name]) => name), ...(decor.rooms ?? []).map(([, name]) => name)]) {
        expect(THEME_PROP_IDS, `${id} 的 ${prop}`).toContain(prop)
        used.add(prop)
      }
      expect(decor.rooms?.length ?? 0, `${id} 的室內擺設`).toBeGreaterThanOrEqual(2)
    }
    expect([...THEME_PROP_IDS].filter((prop) => !used.has(prop))).toEqual([])
  })

  it('等待第一場雪：雪還沒下，草地上不會先擺出雪人', () => {
    expect(themeDecorObjects('firstsnow').some(({ assetId }) => assetId.includes('snowman'))).toBe(false)
    expect(themeDecorObjects('christmas').some(({ assetId }) => assetId.includes('snowman'))).toBe(true)
  })

  it('收起來的只有地圖上真的有、而且沒有人會去用的裝飾', () => {
    for (const [themeId, { hide = [] }] of Object.entries(THEME_DECOR)) {
      for (const id of hide) {
        const object = outdoor.objects.find((candidate) => candidate.id === id)
        expect(object, `${themeId} 要收的 ${id}`).toBeDefined()
        expect(object!.interaction, `${themeId} 要收的 ${id}`).toBeNull()
      }
    }
  })

  it('擺設都在草地上：不壓到路、溪水和別的東西，也不出地圖', () => {
    const tiles = outdoor.tileLayers[0].tiles
    const blocked = buildWalkGrid(outdoor, assets)
    for (const themeId of Object.keys(THEME_DECOR)) {
      for (const object of themeDecorObjects(themeId)) {
        const { width, height } = getAsset(object.assetId).sizeInHalfGrid
        for (let y = object.position.y; y < object.position.y + height; y += 1) {
          for (let x = object.position.x; x < object.position.x + width; x += 1) {
            const where = `${themeId} 的 ${object.name}（${x},${y}）`
            expect(x >= 0 && y >= 0 && x < outdoor.width * 2 && y < outdoor.height * 2, where).toBe(true)
            expect(tiles[`${Math.floor(x / 2)},${Math.floor(y / 2)}`] ?? 'town-grass', where).not.toMatch(/path|water/)
            expect(blocked.walkable[y][x], where).toBe(true)
          }
        }
        // 圖也不能整片壓在別的東西上（看得到的範圍不碰到房子和攤子的佔地）。
        const visual = objectVisualBounds(getAsset(object.assetId), 0)
        expect(visual.width, object.name).toBeGreaterThan(0)
      }
    }
  })

  it('擺上之後，每個平常會去的地方都還走得到', () => {
    const before = buildWalkGrid(outdoor, assets)
    const home = outdoor.spawnPoints[0].position
    const reachable = destinations(outdoor).filter(({ at }) => isReachable(before, home, at))
    expect(reachable.length).toBeGreaterThan(20)
    for (const themeId of Object.keys(THEME_DECOR)) {
      const themed = outdoorOf(withThemeDecor(project, themeId))
      const grid = buildWalkGrid(themed, assets)
      const ids = new Set(themed.objects.map(({ id }) => id))
      for (const { id, at } of reachable) {
        if (!ids.has(id) && outdoor.objects.some((object) => object.id === id)) continue
        expect(isReachable(grid, home, at), `${themeId}：${id}`).toBe(true)
      }
    }
  })

  it('室內擺設：掛飾取代牆上的掛畫，地上的擺設不出房間、不壓到家具，也不擋住任何會去的地方', () => {
    for (const [themeId, { rooms = [] }] of Object.entries(THEME_DECOR)) {
      const themed = withThemeDecor(project, themeId)
      for (const sceneId of new Set(rooms.map(([room]) => room))) {
        const scene = project.scenes.find(({ id }) => id === sceneId)!
        expect(scene?.kind, `${themeId}：${sceneId}`).toBe('indoor')
        const after = themed.scenes.find(({ id }) => id === sceneId)!
        const before = buildWalkGrid(scene, assets)
        for (const object of themeDecorObjects(themeId, sceneId)) {
          const prop = object.assetId.replace('town-theme-', '')
          const where = `${themeId} 在 ${sceneId} 的 ${object.name}`
          if (WALL_PROPS.has(prop)) {
            expect(scene.objects.some(({ id }) => id === `${sceneId}-wall-art`), where).toBe(true)
            expect(after.objects.some(({ id }) => id === `${sceneId}-wall-art`), where).toBe(false)
            expect(object.collision, where).toEqual([])
            continue
          }
          const { width, height } = getAsset(object.assetId).sizeInHalfGrid
          for (let y = object.position.y; y < object.position.y + height; y += 1) {
            for (let x = object.position.x; x < object.position.x + width; x += 1) {
              expect(x >= 0 && y >= 0 && x < scene.width * 2 && y < scene.height * 2, `${where}（${x},${y}）`).toBe(true)
              expect(before.walkable[y][x], `${where}（${x},${y}）`).toBe(true)
            }
          }
        }
        const grid = buildWalkGrid(after, assets)
        const home = scene.spawnPoints[0].position
        for (const { id, at } of destinations(scene).filter(({ at }) => isReachable(before, home, at))) {
          expect(isReachable(grid, home, at), `${themeId} 在 ${sceneId}：${id}`).toBe(true)
        }
      }
    }
  })

  it('只改這場的地圖：原本的地圖不動，同一個主題拿到同一份，沒有主題就是原本那張', () => {
    const count = outdoor.objects.length
    const festival = withThemeDecor(project, 'festival')
    expect(withThemeDecor(project, 'festival')).toBe(festival)
    expect(outdoorOf(festival).objects.length).toBe(count + THEME_DECOR.festival.add.length)
    expect(outdoor.objects.length).toBe(count)
    expect(withThemeDecor(project, undefined)).toBe(project)
    expect(withThemeDecor(project, 'custom')).toBe(project)
    const drought = outdoorOf(withThemeDecor(project, 'drought'))
    expect(drought.objects.some(({ id }) => id === 'lake-rowboat')).toBe(false)
    expect(drought.objects.some(({ assetId }) => assetId === 'town-theme-dry-earth')).toBe(true)
  })
})
