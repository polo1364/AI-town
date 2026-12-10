import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { newsTextAt } from './news'
import { NEUTRAL_TRAITS } from './personalities'
import { PATTERN_MEMORY, pickThought, thoughtCandidates, THOUGHT_MEMORY, type ThoughtContext } from './thoughts'
import { createTownSimulation, tickTownSimulation } from './townSimulation'

const base: ThoughtContext = {
  minuteOfDay: 540, activity: 'visiting', action: '逛書屋', place: '書屋', home: false, weather: 'sunny',
  traits: { ...NEUTRAL_TRAITS }, own: ['口頭禪一', '口頭禪二'], experiences: [], nearby: [],
}
const texts = (context: ThoughtContext) => thoughtCandidates(context).map(({ text }) => text)

describe('內心話', () => {
  it('剛經歷的事最容易浮上心頭', () => {
    const candidates = thoughtCandidates({ ...base, experiences: [{ seq: 9, kind: 'chat', with: '小霖', topic: '聊散步路線', closeness: 30 }] })
    const top = [...candidates].sort((left, right) => right.weight - left.weight)[0]
    expect(top.text).toContain('小霖')
    expect(top.seq).toBe(9)
    expect(candidates.some(({ text }) => text.includes('聊散步路線'))).toBe(true)
  })

  it('同一件事，性格不同想的也不同', () => {
    const chat = { seq: 1, kind: 'chat', with: '小霖', topic: '聊散步路線', closeness: 30 } as const
    const outgoing = texts({ ...base, traits: { ...NEUTRAL_TRAITS, social: 2 }, experiences: [chat] })
    const shy = texts({ ...base, traits: { ...NEUTRAL_TRAITS, social: -2 }, experiences: [chat] })
    expect(outgoing.some((text) => text.includes('還想再多聊'))).toBe(true)
    expect(shy.some((text) => text.includes('會不會很奇怪'))).toBe(true)
    const quarrel = { seq: 2, kind: 'quarrel', with: '阿辰' } as const
    expect(texts({ ...base, traits: { ...NEUTRAL_TRAITS, temper: 2 }, experiences: [quarrel] })[0]).toContain('越想越氣')
    expect(texts({ ...base, traits: { ...NEUTRAL_TRAITS, warmth: 2 }, experiences: [quarrel] })[0]).toContain('道個歉')
  })

  it('會想起聊天時聽到的那句話', () => {
    const all = texts({ ...base, experiences: [{ seq: 3, kind: 'chat', with: '小霖', topic: '聊散步路線', closeness: 40, said: '沿著溪邊走到橋那裡最舒服。', mine: false }] })
    expect(all).toContain('小霖說『沿著溪邊走到橋那裡最舒服』……還在腦子裡轉。')
  })

  it('同一種句型換了名字，短時間內也不再用', () => {
    const first = pickThought({ ...base, own: [], friend: '小霖' }, [], 0)!
    const again = pickThought({ ...base, own: [], friend: '阿辰' }, [first.text], 0, [first.key])!
    expect(again.key).not.toBe(first.key)
  })

  it('跑很久也盡量不重複：同樣的情況連想幾十次，句子都不一樣', () => {
    const context = { ...base, traits: { ...NEUTRAL_TRAITS, social: 2, warmth: 2, energy: 1 }, own: ['口頭禪一', '口頭禪二', '口頭禪三'], friend: '小霖', nextPlace: '咖啡館', outdoors: true }
    const pool = new Set(texts(context)).size
    let recent: string[] = []
    let keys: string[] = []
    for (let roll = 0; roll < pool; roll += 1) {
      const thought = pickThought(context, recent, roll * 13, keys)!
      expect(recent).not.toContain(thought.text)
      recent = [...recent, thought.text].slice(-THOUGHT_MEMORY)
      keys = [...keys, thought.key].slice(-PATTERN_MEMORY)
    }
    expect(pool).toBeGreaterThanOrEqual(25)
  })

  it('會想到身邊的人、接下來要去哪、快到時間的事', () => {
    const all = texts({ ...base, nearby: [{ name: '小夏', friendship: 60 }], nextPlace: '咖啡館', upcoming: { text: '今天下午三點在噴泉集合', inMinutes: 30 } })
    expect(all).toContain('小夏也在書屋，等一下過去說說話。')
    expect(all.some((text) => text.includes('咖啡館'))).toBe(true)
    expect(all.some((text) => text.includes('時間快到了'))).toBe(true)
  })

  it('最近想過的不會馬上再想一次；全都想過了就從頭再來', () => {
    const context = { ...base, friend: '小霖', news: '今天休市', nextPlace: '咖啡館', nearby: [{ name: '小夏', friendship: 20 }] }
    let recent: string[] = []
    for (let roll = 0; roll < 8; roll += 1) {
      const thought = pickThought(context, recent, roll * 7)!.text
      expect(recent).not.toContain(thought)
      recent = [...recent, thought].slice(-THOUGHT_MEMORY)
    }
    expect(pickThought(base, texts(base), 3)).not.toBeNull()
  })

  it('小鎮跑起來時，想過的經歷不會再想第二次，同一天也不重複', () => {
    const project = createTownProject('thought-test')
    // 會不會想到別人，要看誰剛好遇到誰（一個小鎮半天常常一次都沒有）：看六個小鎮加起來。
    let aboutOthers = 0
    for (let seed = 1; seed <= 6; seed += 1) {
      let state = createTownSimulation(project, { seed, minutesPerSecond: 1, personalities: { lin: 'sunny', yu: 'shy', an: 'gossip', chen: 'hothead' } })
      const seen = new Set<string>()
      let last = 0
      for (let minute = 0; minute < 720; minute += 1) {
        state = tickTownSimulation(state, project, 1)
        for (const entry of state.journal) {
          if (entry.seq <= last) break
          if (entry.kind !== 'thought') continue
          expect(seen.has(entry.text)).toBe(false)
          seen.add(entry.text)
          if (/剛剛|剛才|也在/.test(entry.text)) aboutOthers += 1
        }
        last = state.journal[0]?.seq ?? last
      }
      expect(seen.size, `seed ${seed}`).toBeGreaterThan(5)
    }
    expect(aboutOthers).toBeGreaterThan(0)
  }, 60000)
})

describe('公告裡的日子', () => {
  const posted = { text: '明天早上八點在書屋說故事，後天休市', createdAt: 600 }
  it('當天看還是原本的寫法', () => {
    expect(newsTextAt(posted, 1300)).toBe(posted.text)
  })
  it('隔天看，明天變今天、後天變明天', () => {
    expect(newsTextAt(posted, 1440 + 480)).toBe('今天早上八點在書屋說故事，明天休市')
  })
  it('再過一天變昨天', () => {
    expect(newsTextAt({ text: '明晚放煙火', createdAt: 600 }, 2 * 1440 + 480)).toBe('昨天晚上放煙火')
  })
  it('不會改到別的詞', () => {
    expect(newsTextAt({ text: '聰明天才比賽', createdAt: 600 }, 1440 + 480)).toBe('聰明天才比賽')
  })
})
