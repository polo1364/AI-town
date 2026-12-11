import { describe, expect, it } from 'vitest'
import { packProblems, sameNotice, storyPackSchema, textSimilarity, type StoryPack } from './storyPack'

const pack = (): StoryPack => ({
  version: 1, id: 'test-v1', title: '測試書', emoji: '📖',
  source: { manifestId: 's_1', file: 'test.txt', sha256: 'a'.repeat(64), volume: 1 },
  style: { tone: '奇幻懸疑的校園故事' },
  cast: [{ slot: 'an', name: '甲', persona: '冷靜的高中生' }, { slot: 'yu', name: '乙', persona: '膽小的占卜社員' }],
  places: [{ placeId: 'library-interior', name: '藏書閣', use: '查古書的地方' }],
  chapters: [{
    index: 1, title: '開門', premise: '書院地下傳出怪聲，甲決定查清楚。', notice: '今晚請勿靠近茶道社',
    goals: { an: '查出地下怪聲的來源', yu: '陪甲一起去' },
    beats: [
      { id: 'c1-1', at: '09:00', kind: 'notice', text: '茶道社暫停活動' },
      { id: 'c1-2', at: '15:00', kind: 'decide', to: 'an', text: '聽說社辦又有怪聲' },
    ],
  }],
})

describe('story pack', () => {
  it('tells near-duplicate notices apart from different ones', () => {
    // 自己寫的句子：只差後半句的兩張公告算重複。
    expect(sameNotice('社辦即日封閉，三名社員昏睡未醒，閒人勿入。', '社辦即日封閉，三名社員昏睡未醒，學生會徹查中。')).toBe(true)
    expect(sameNotice('「今晚」請勿靠近社辦', '今晚請勿靠近社辦！')).toBe(true)
    expect(sameNotice('社團今天暫停', '今晚請勿靠近社辦')).toBe(false)
    expect(sameNotice('圖書館提早閉館', '圖書館延長開放到晚上')).toBe(false)
    expect(textSimilarity('', '')).toBe(1)
    expect(textSimilarity('甲', '乙')).toBe(0)
  })

  it('accepts a well-formed pack that fits the town', () => {
    expect(storyPackSchema.safeParse(pack()).success).toBe(true)
    expect(packProblems(pack(), { slots: ['an', 'yu', 'lin'], places: ['library-interior'] })).toEqual([])
  })

  it('rejects text over the town limits and beats outside their window', () => {
    const long = pack()
    long.cast[0].name = '七個字的長名字'
    expect(storyPackSchema.safeParse(long).success).toBe(false)
    const late = pack()
    late.chapters[0].beats[1].at = '20:00'
    expect(storyPackSchema.safeParse(late).success).toBe(false)
    const noTarget = pack()
    delete noTarget.chapters[0].beats[1].to
    expect(storyPackSchema.safeParse(noTarget).success).toBe(false)
  })

  it('lists slots, places and targets the town does not have', () => {
    const wrong = pack()
    wrong.cast[1].slot = 'mayor'
    wrong.places[0].placeId = 'bakery-interior'
    wrong.chapters[0].beats[1].to = 'mu'
    const problems = packProblems(wrong, { slots: ['an', 'yu'], places: ['library-interior'] })
    expect(problems).toHaveLength(4)
    expect(problems.join('\n')).toMatch(/mayor[\s\S]*bakery-interior[\s\S]*yu[\s\S]*mu/)
  })

  it('does not allow one town place to carry two names', () => {
    const twice = pack()
    twice.places.push({ placeId: 'library-interior', name: '禁書區', use: '藏著禁書' })
    expect(packProblems(twice, { slots: ['an', 'yu'], places: ['library-interior'] })).toEqual(['場所 library-interior 有兩個劇中名稱'])
  })
})
