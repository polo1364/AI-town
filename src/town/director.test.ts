import { describe, expect, it } from 'vitest'
import type { JournalEntry, ResidentInteraction } from '../simulation/interactions'
import { directorPick, MAX_SHOT_MINUTES, MIN_SHOT_MINUTES, type DirectorResident } from './director'

const chat = (partnerId: string, topic = '閒聊'): ResidentInteraction => ({ kind: 'chat', partnerId, topic, startedAt: 0, until: 999, resume: { activity: 'visiting', currentAction: '' } })
const resident = (id: string, patch: Partial<DirectorResident> = {}): DirectorResident => ({ id, sceneId: 'town-square', activity: 'visiting', interaction: null, ...patch })

describe('導播挑鏡頭', () => {
  it('先拍正在聊天的人；吵架比聊天優先', () => {
    const residents = [resident('lin'), resident('chen', { interaction: chat('xia') }), resident('xia', { interaction: chat('chen') })]
    expect(directorPick(residents, [], 600, null)?.residentId).toBe('chen')
    const fight = [...residents, resident('an', { interaction: chat('mu', '吵了一架') }), resident('mu', { interaction: chat('an', '吵了一架') })]
    expect(directorPick(fight, [], 600, null)?.residentId).toBe('an')
  })

  it('同一個鏡頭至少拍一陣子；有大事才插播', () => {
    const calm = [resident('lin', { interaction: chat('chen') }), resident('chen', { interaction: chat('lin') }), resident('xia')]
    const shot = { residentId: 'xia', since: 600, score: 0.5 }
    expect(directorPick(calm, [], 610, shot)).toBe(shot)
    const journal: JournalEntry[] = [{ seq: 1, time: 609, residentIds: ['lin', 'chen'], text: '吵架', kind: 'quarrel' }]
    expect(directorPick(calm, journal, 610, shot)?.residentId).toBe('chen')
    // 拍夠久了，有更精彩的就換。
    expect(directorPick(calm, [], 600 + MIN_SHOT_MINUTES, shot)?.residentId).toBe('chen')
  })

  it('拍太久就換人看看；拍的人不在了也換', () => {
    const residents = [resident('lin'), resident('chen')]
    const shot = { residentId: 'lin', since: 0, score: 0.5 }
    expect(directorPick(residents, [], 10, shot)).toBe(shot)
    expect(directorPick(residents, [], MAX_SHOT_MINUTES, shot)?.residentId).toBe('chen')
    expect(directorPick([resident('chen')], [], 10, shot)?.residentId).toBe('chen')
    // 大家都在睡覺：繼續拍原本的人。
    const asleep = [resident('lin', { activity: 'resting' }), resident('chen', { activity: 'resting' })]
    expect(directorPick(asleep, [], MAX_SHOT_MINUTES, shot)).toBe(shot)
  })
})
