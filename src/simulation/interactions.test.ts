import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { activeSpeech, eastOuting, friendshipLabel, friendshipOf, initialFriendships, JOURNAL_LIMIT, logJournal, pairKey } from './interactions'
import { NEUTRAL_TRAITS } from './personalities'
import { residentDefinitions } from './residents'
import { createTownSimulation, tickTownSimulation, type TownSimulationState } from './townSimulation'

const project = createTownProject('interaction-test')

describe('居民自主安排休閒', () => {
  const outdoor = project.scenes[0]
  const outing = (town: TownSimulationState) => eastOuting(town, town.residents[0], town.residents, outdoor)

  it('相同時間會依個性選擇，記得今天的決定，也考慮正在前往的朋友', () => {
    const town = createTownSimulation(project, { startTimeMinutes: 990 })
    const [me, friend] = town.residents
    me.sceneId = me.homeSceneId
    town.traits = { [me.id]: { ...NEUTRAL_TRAITS, energy: 2 } }
    const sport = outing(town)!
    expect(sport.action).toContain('跑步')
    town.traits[me.id] = { ...NEUTRAL_TRAITS, energy: -2 }
    expect(outing(town)?.action).toContain('電影')
    town.traits[me.id] = { ...NEUTRAL_TRAITS, social: 2 }
    const concert = outing(town)!
    expect(concert.action).toContain('唱歌')
    logJournal(town, [me.id], me.name + '決定' + concert.action, 'impulse')
    expect(outing(town)?.action).not.toBe(concert.action)
    town.traits[me.id] = { ...NEUTRAL_TRAITS }
    town.friendships[pairKey(me.id, friend.id)] = 55
    friend.impulse = sport
    expect(outing(town)?.action).toBe(sport.action)
    town.residents[2].impulse = sport
    expect(outing(town)?.action).not.toBe(sport.action)
    town.weather = 'storm'
    expect(outing(town)).toBeNull()
  })

  it('釣位等候十分鐘後自行改去散步，指定行程仍保留；過程不改寫先前的狀態', () => {
    const town = createTownSimulation(project, { interactions: false })
    town.residents = town.residents.slice(0, 4)
    for (const [i, resident] of town.residents.entries()) {
      resident.impulse = { sceneId: outdoor.id, activity: 'visiting', action: '去鏡湖釣魚',
        preferredActions: ['釣魚'], durationMinutes: 60, flexible: i === 2 ? true : undefined }
    }
    const queued = tickTownSimulation(town, project, 4)
    expect(queued.residents[2].currentAction).toContain('等候空位')
    expect(town.residents[2].impulse?.waitingSince).toBeUndefined()
    const next = tickTownSimulation(queued, project, 2)
    expect(next.residents[2].impulse?.action).toContain('散步')
    expect(next.residents[3].currentAction).toContain('等候空位')
    expect(next.journal.filter(entry => entry.text.includes('等了十分鐘'))).toHaveLength(1)
  })

  it('朋友離開後結束自發拜訪，不取消指定拜訪', () => {
    const town = createTownSimulation(project, { interactions: false })
    const friend = town.residents[2]
    for (const [i, resident] of town.residents.slice(0, 2).entries()) {
      resident.impulse = { sceneId: friend.homeSceneId, activity: 'visiting', action: '去找朋友',
        preferredActions: ['休息'], durationMinutes: 30, friendId: friend.id, flexible: i === 0 ? true : undefined }
    }
    const next = tickTownSimulation(town, project, 0.25)
    expect(next.residents[0].impulse).toBeNull()
    expect(next.residents[1].impulse?.friendId).toBe(friend.id)
  })
})

function runDay(seed: number, seconds = 720) {
  let state = createTownSimulation(project, { seed })
  const snapshots: TownSimulationState[] = []
  for (let second = 0; second < seconds; second += 1) {
    state = tickTownSimulation(state, project, 1)
    snapshots.push(state)
  }
  return { state, snapshots }
}

describe('resident random interactions', () => {
  it('starts with closer friendships between housemates and keeps values in range', () => {
    const friendships = initialFriendships(residentDefinitions)
    expect(friendships[pairKey('lin', 'chen')]).toBe(45)
    expect(friendships[pairKey('lin', 'mu')]).toBe(20)
    expect(Object.values(friendships).every((value) => value >= 0 && value <= 100)).toBe(true)
    expect(friendshipLabel(85)).toBe('摯友')
    expect(friendshipLabel(10)).toBe('點頭之交')
  })

  it('produces chats, shop service, greetings and impulse visits over a simulated day', () => {
    const { state } = runDay(7)
    const texts = [...state.journal].map(({ text }) => text)
    const allTexts = runDay(7, 720).snapshots.flatMap(({ journal }) => journal.map(({ text }) => text))
    expect(new Set(allTexts).size).toBeGreaterThan(15)
    expect(allTexts.some((text) => /和.+(聊|交換|分享|一起)/.test(text))).toBe(true)
    expect(allTexts.some((text) => /在.+(點了|買了|借了|挑了|還了|帶了)/.test(text))).toBe(true)
    expect(allTexts.some((text) => text.includes('打招呼'))).toBe(true)
    expect(allTexts.some((text) => text.includes('突然想去') || text.includes('臨時起意'))).toBe(true)
    expect(texts.length).toBeLessThanOrEqual(JOURNAL_LIMIT)
    const grew = Object.entries(state.friendships).filter(([key, value]) => value > (initialFriendships(residentDefinitions)[key] ?? 0))
    expect(grew.length).toBeGreaterThan(3)
  }, 30000)

  it('pauses both residents in place while chatting, faces them toward each other, then resumes', () => {
    const { snapshots } = runDay(7)
    const index = snapshots.findIndex(({ residents }) => residents.some(({ interaction }) => interaction?.kind === 'chat'))
    expect(index).toBeGreaterThanOrEqual(0)
    const start = snapshots[index]
    const talker = start.residents.find(({ interaction }) => interaction)!
    const partner = start.residents.find(({ id }) => id === talker.interaction!.partnerId)!
    expect(partner.interaction?.partnerId).toBe(talker.id)
    expect(talker.activity).toBe('chatting')
    expect(talker.currentAction).toContain(partner.name)
    expect(talker.sceneId).toBe(partner.sceneId)
    const until = talker.interaction!.until
    const during = snapshots.slice(index).filter(({ timeMinutes }) => timeMinutes < until)
    for (const snapshot of during) {
      const current = snapshot.residents.find(({ id }) => id === talker.id)!
      expect(current.position).toEqual(talker.position)
      expect(current.activity).toBe('chatting')
    }
    const after = snapshots.slice(index).find(({ timeMinutes }) => timeMinutes >= until + 0.25)!
    const resumed = after.residents.find(({ id }) => id === talker.id)!
    expect(resumed.interaction).toBeNull()
    expect(resumed.activity).not.toBe('chatting')
    expect(resumed.socialCooldownUntil).toBeGreaterThan(until)
  })

  it('shows each chat line as a timed speech bubble', () => {
    const { snapshots } = runDay(7)
    const chat = snapshots.find(({ residents }) => residents.some(({ interaction }) => interaction?.kind === 'chat'))!
    const speakers = chat.residents.filter(({ interaction }) => interaction).map(({ speech }) => speech!)
    expect(speakers).toHaveLength(2)
    const [first, second] = [...speakers].sort((left, right) => left.from - right.from)
    expect(activeSpeech(first, first.from)).toBe(first.text)
    expect(activeSpeech(first, first.until)).toBeNull()
    expect(second.from).toBe(first.until)
    expect(activeSpeech(second, first.from)).toBeNull()
  })

  it('never starts conversations with residents who are asleep at night', () => {
    let state = createTownSimulation(project, { seed: 11, startTimeMinutes: 1290 })
    for (let second = 0; second < 300; second += 1) {
      state = tickTownSimulation(state, project, 1)
      for (const resident of state.residents) {
        if (resident.phase === 'night' && resident.interaction) {
          const partner = state.residents.find(({ id }) => id === resident.interaction!.partnerId)!
          expect(resident.interaction.resume.activity).not.toBe('resting')
          expect(partner.interaction?.resume.activity).not.toBe('resting')
        }
      }
    }
  })

  it('is reproducible for a seed, varies between seeds, and does not mutate its input', () => {
    const first = runDay(3, 240).state
    const again = runDay(3, 240).state
    const other = runDay(4, 240).state
    expect(again).toEqual(first)
    expect(other.journal.map(({ text }) => text)).not.toEqual(first.journal.map(({ text }) => text))
    const original = structuredClone(first)
    tickTownSimulation(first, project, 30)
    expect(first).toEqual(original)
  })

  it('keeps the fixed routine when interactions are disabled', () => {
    let state = createTownSimulation(project, { interactions: false })
    for (let second = 0; second < 600; second += 1) state = tickTownSimulation(state, project, 1)
    expect(state.journal).toEqual([])
    expect(state.residents.every(({ interaction, impulse }) => interaction === null && impulse === null)).toBe(true)
    expect(friendshipOf(state, 'lin', 'chen')).toBe(45)
  })
})

describe('chatting on the same spot', () => {
  it('turns the two residents toward each other instead of leaving both facing the shelf', () => {
    const project = createTownProject('same-spot-test')
    for (let seed = 1; seed < 60; seed += 1) {
      let state = createTownSimulation(project, { seed })
      for (let step = 0; step < 1500; step += 1) {
        state = tickTownSimulation(state, project, 1)
        const pair = state.residents.filter((resident) => resident.interaction?.kind === 'chat' && state.residents.some((other) => other.id === resident.interaction!.partnerId
          && other.sceneId === resident.sceneId && other.position.x === resident.position.x && other.position.y === resident.position.y))
        if (pair.length < 2) continue
        const [left, right] = [...pair].sort((a, b) => a.id.localeCompare(b.id))
        expect(left.facing).toBe('right')
        expect(right.facing).toBe('left')
        return
      }
    }
    throw new Error('no two residents chatted on the same spot')
  })
})
