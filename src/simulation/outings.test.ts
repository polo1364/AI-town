import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { loadTown, saveTown } from '../town/townSave'
import { friendshipOf } from './interactions'
import { bondOf, pairKey, remember } from './relationshipMemory'
import { createTownSimulation, moveInResident, tickTownSimulation, waitingNewcomers, type TownSimulationState } from './townSimulation'

const project = createTownProject('outings')
const advance = (t: TownSimulationState, minutes: number) => tickTownSimulation(t, project, minutes / t.minutesPerSecond)

function friends(seed = 2, dinner = false) {
  const town = createTownSimulation(project, { seed, startTimeMinutes: 1079.75 })
  town.residents = town.residents.slice(0, 2)
  town.friendships['lin:yu'] = 90
  for (const r of town.residents) {
    r.activity = 'visiting'
    r.activityUntil = 1090
    if (!dinner) r.ateAt = 1050
  }
  return town
}

function groupOfFriends(seed: number, dinner = false) {
  const town = createTownSimulation(project, { seed, startTimeMinutes: 1079.75 })
  town.residents = town.residents.slice(0, 4)
  for (const key of Object.keys(town.friendships)) town.friendships[key] = 90
  for (const r of town.residents) {
    r.activity = 'visiting'
    r.activityUntil = 1090
    if (!dinner) r.ateAt = 1050
  }
  return town
}

describe('多人揪團', () => {
  it.each([[1, '逛手作攤', 4], [2, '電影', 4], [4, '唱歌', 4], [5, '釣魚', 3], [8, '野餐', 4]] as const)(
    '場地分位、同步開始、讀檔後每對朋友只結算一次 %i %s', (seed, action, size) => {
      const invited = advance(groupOfFriends(seed, action === '野餐'), 0.25)
      const members = invited.residents.find(r => r.impulse?.outing)?.impulse?.outing?.members!
      expect(members).toHaveLength(size)
      let raw = ''
      const storage = { getItem: () => raw, setItem: (_: string, value: string) => { raw = value }, removeItem: () => { raw = '' } }
      expect(saveTown(project, { simulation: invited, events: [], endingDone: false }, storage)).toBe(true)
      let town = loadTown(project, storage)!.simulation
      let samples = 0
      for (let step = 0; step < 600; step++) {
        town = advance(town, 0.25)
        const active = town.residents.filter(r => members.includes(r.id) && r.impulse?.outing?.started !== undefined)
        if (!active.length) continue
        expect(active).toHaveLength(size)
        samples++
        for (const [i, r] of active.entries()) {
          expect(r.currentAction).toContain(action)
          expect(r.position).toEqual(r.impulse?.standAt)
          for (const other of active.slice(i + 1)) {
            expect(r.sceneId).toBe(other.sceneId)
            expect(Math.abs(r.position.x - other.position.x) >= 3 || Math.abs(r.position.y - other.position.y) >= 4).toBe(true)
          }
        }
      }
      expect(samples).toBe(invited.residents.find(r => members.includes(r.id))!.impulse!.durationMinutes * 4)
      for (const [i, id] of members.entries()) for (const other of members.slice(i + 1)) {
        expect(bondOf(town, id, other)?.outing?.count).toBe(1)
        expect(friendshipOf(town, id, other)).toBeGreaterThanOrEqual(95)
      }
      expect(town.journal.filter(j => j.text.includes('相約下次再聚'))).toHaveLength(1)
    })

  it('發起人被叫走，其他人都解除預約且不會重複記錄', () => {
    const town = advance(groupOfFriends(1), 0.25)
    const ids = town.residents[0].impulse!.outing!.members!
    const host = town.residents.find(r => r.id === ids[0])!
    host.impulse = null
    const after = advance(town, 0.25)
    expect(after.residents.every(r => !r.impulse?.outing)).toBe(true)
    expect(after.journal.filter(j => j.text.includes('臨時取消'))).toHaveLength(1)
    expect(after.friendships).toEqual(town.friendships)
  })

  it('每位居民下班有空時都能參加四人聚會，分別記住另外三人', () => {
    let town = createTownSimulation(project, { seed: 2, startTimeMinutes: 1079.75, incidents: true, randomIncidents: false })
    for (const newcomer of waitingNewcomers(town, project)) town = moveInResident(town, project, newcomer.id).state
    expect(town.residents).toHaveLength(22)
    for (const resident of town.residents) {
      const others = town.residents.filter(r => r !== resident).slice(0, 3)
      const residents = [resident, ...others].map(r => ({ ...r, impulse: null, activity: 'visiting' as const, activityUntil: 1090, ateAt: 1050 }))
      const friendships: Record<string, number> = {}
      for (const a of residents) for (const b of residents) if (a !== b) friendships[pairKey(a.id, b.id)] = 90
      const invited = advance({ ...town, residents, friendships }, 0.25)
      expect(invited.residents[0].impulse?.outing?.members, resident.id).toHaveLength(4)
      const after = advance(invited, 150)
      for (const other of others) expect(bondOf(after, resident.id, other.id)?.outing?.count, resident.id).toBe(1)
    }
  })

  it('不邀剛和團員爭吵的朋友，已有人占用的攤位改去其他場地', () => {
    const town = groupOfFriends(1)
    const [a, b] = town.residents
    remember(town, a.id, b.id, 'quarrel')
    const invited = advance(town, 0.25)
    const members = invited.residents.find(r => r.impulse?.outing)?.impulse?.outing?.members
    expect(members).toHaveLength(3)
    expect(members!.includes(a.id) && members!.includes(b.id)).toBe(false)

    const packed = groupOfFriends(1)
    const shopper = createTownSimulation(project).residents[4]
    packed.residents.push({ ...shopper, activity: 'visiting', activityUntil: 1200, position: { x: 113, y: 87 } })
    const other = advance(packed, 0.25)
    expect(other.residents[0].impulse?.outing?.members).toHaveLength(4)
    expect(other.residents[0].impulse?.outing?.venue).not.toBe('street-craft')
  })
})

describe('自主邀約', () => {
  it.each([[1, '逛手作攤'], [2, '釣魚'], [4, '電影'], [7, '唱歌'], [8, '晚餐']] as const)('兩人到齊才開始，完成後只計一次交情 %i %s', (seed, activity) => {
    const invited = advance(friends(seed, activity === '晚餐'), 0.25)
    expect(invited.residents[0].impulse?.action).toContain(activity)
    let town = invited
    for (let i = 0; i < 100 && !town.residents[0].impulse?.outing?.started; i++) town = advance(town, 1)
    const [a, b] = town.residents
    expect(a.impulse?.outing?.started).toBeDefined()
    expect(a.impulse?.outing?.started).toBe(b.impulse?.outing?.started)
    expect(a.sceneId).toBe(b.sceneId)
    expect(a.position).not.toEqual(b.position)
    expect(a.currentAction).toContain(b.name)
    expect(b.currentAction).toContain(a.name)
    expect(invited.residents[0].impulse?.outing?.started).toBeUndefined()
    expect(bondOf(town, a.id, b.id)?.outing).toBeUndefined()
    const after = advance(town, a.impulse!.durationMinutes)
    expect(bondOf(after, a.id, b.id)?.outing).toMatchObject({ count: 1, action: a.impulse!.action })
    expect(friendshipOf(after, a.id, b.id)).toBe(95)
    expect(after.residents.every(r => !r.impulse?.outing)).toBe(true)
  })

  it('所有居民都能與熟人相約，包括新鄰居和下班的店員', () => {
    let town = createTownSimulation(project, { seed: 2, startTimeMinutes: 1079.75, incidents: true, randomIncidents: false })
    for (const newcomer of waitingNewcomers(town, project)) town = moveInResident(town, project, newcomer.id).state
    expect(town.residents.length).toBe(22)
    for (const r of town.residents) {
      const friend = town.residents.find(other => other.id !== r.id)!
      // 搬家整理完畢，兩人都在空檔。
      const pair = [r, friend].map(person => ({ ...person, impulse: null, activity: 'visiting' as const, activityUntil: 1090, ateAt: 1050 }))
      const invited = advance({ ...town, residents: pair, friendships: { [pairKey(r.id, friend.id)]: 90 } }, 0.25)
      expect(invited.residents[0].impulse?.outing?.partner, r.id).toBe(friend.id)
      const after = advance(invited, 150)
      expect(bondOf(after, r.id, friend.id)?.outing?.count, r.id).toBe(1)
    }
  })

  it('咖啡館打烊時兩人一起取消，不會記為成功聚餐', () => {
    const initial = friends(8, true)
    const guest = createTownSimulation(project).residents.find(r => r.id === 'xia')!
    const keeper = initial.residents[0]
    initial.residents[0] = { ...guest, activity: 'visiting', activityUntil: 1090 }
    initial.friendships['xia:yu'] = 90
    initial.residents.push({ ...keeper, sceneId: 'cafe-interior', position: { x: 19, y: 19 }, activityUntil: 1250 })
    const town = advance(initial, 0.25)
    const [a, b] = town.residents
    expect(a.impulse?.sceneId).toBe('cafe-interior')
    town.residents = [a, b]
    for (const r of town.residents) {
      r.sceneId = 'cafe-interior'
      r.position = r.impulse!.standAt!
      r.activity = 'visiting'
      r.activityUntil = town.timeMinutes + 30
      r.impulse!.outing!.started = town.timeMinutes
    }
    const after = advance(town, 0.25)
    expect(after.residents.every(r => !r.impulse?.outing)).toBe(true)
    expect(after.journal.filter(j => j.text.includes('臨時取消'))).toHaveLength(1)
    expect(bondOf(after, a.id, b.id)?.outing).toBeUndefined()
  })

  it('交情不足、剛吵架、有要事或關閉社交時不發邀約', () => {
    for (const reason of ['stranger', 'fight', 'busy', 'off']) {
      const town = friends()
      if (reason === 'stranger') town.friendships['lin:yu'] = 10
      if (reason === 'fight') remember(town, 'lin', 'yu', 'quarrel')
      if (reason === 'busy') town.residents[0].activityUntil += 90
      if (reason === 'off') town.interactionsEnabled = false
      expect(advance(town, 0.25).residents.every(r => !r.impulse?.outing)).toBe(true)
    }
  })

  it('下雨、逾時或一方改行程就釋放預約，不增加交情', () => {
    for (const reason of ['rain', 'timeout', 'changed']) {
      const town = advance(friends(), 0.25)
      if (reason === 'rain') town.weather = 'storm'
      if (reason === 'changed') town.residents[0].impulse = null
      if (reason === 'timeout') for (const r of town.residents) r.impulse!.outing!.deadline = town.timeMinutes
      const after = advance(town, 0.25)
      expect(after.residents.every(r => !r.impulse?.outing)).toBe(true)
      expect(friendshipOf(after, 'lin', 'yu')).toBe(90)
      expect(bondOf(after, 'lin', 'yu')?.outing).toBeUndefined()
    }
  })
})
