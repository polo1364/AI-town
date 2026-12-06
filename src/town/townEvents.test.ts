import { describe, expect, it } from 'vitest'
import { digestEvents, pickHeadline, splitIcon, type TownEvent } from './townEvents'

let next = 0
const event = (kind: TownEvent['kind'], text: string, time: string, extra: Partial<TownEvent> = {}): TownEvent =>
  ({ id: ++next, residentId: 'yu', residentIds: ['yu'], kind, text, time, day: 1, ...extra })

describe('journal digest', () => {
  it('uses a leading emoji as the icon instead of stacking two icons', () => {
    expect(splitIcon('🌦️ 開始飄起毛毛雨', '🌦️')).toEqual({ icon: '🌦️', text: '開始飄起毛毛雨' })
    expect(splitIcon('小琳心想：「好」', '💭')).toEqual({ icon: '💭', text: '小琳心想：「好」' })
  })

  it('folds an incident into one entry that shows its progress', () => {
    const ref = 'incident-1'
    const events = [
      event('incident', '✅ 阿正陪阿雨一路找，阿雨的錢包終於找到了', '15:17', { ref }),
      event('news', '小沐告訴小夏：「阿雨的錢包不見了」', '14:58'),
      event('incident', '阿正趕到了，開始處理：阿雨的錢包不見了', '14:29', { ref }),
      event('incident', '🔎 阿雨的錢包不見了！阿正接到通報，馬上趕過去', '14:00', { ref }),
    ]
    const items = digestEvents(events)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      icon: '🔎', text: '阿雨的錢包不見了', time: '14:00', status: 'resolved', outcome: '阿正陪阿雨一路找，阿雨的錢包終於找到了',
      stages: [{ label: '通報', time: '14:00' }, { label: '到場', time: '14:29' }, { label: '解決', time: '15:17' }],
    })
  })

  it('keeps the first telling of a piece of news and counts how far it spread', () => {
    const items = digestEvents([
      event('news', '小琳告訴小安：「小葵搬來了」', '18:05'),
      event('news', '阿正告訴阿辰：「小葵搬來了」', '13:47'),
      event('news', '你悄悄告訴小夏：「小葵搬來了」', '10:01'),
    ])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ text: '你悄悄告訴小夏：「小葵搬來了」', time: '10:01', spread: 2 })
  })

  it('shows the same thought once a day and picks the most serious thing as the headline', () => {
    const items = digestEvents([
      event('thought', '阿正心想：「今天小鎮平安嗎？」', '14:29', { residentId: 'zheng' }),
      event('chat', '小琳和阿辰聊咖啡豆：「好香」', '11:06'),
      event('thought', '阿正心想：「今天小鎮平安嗎？」', '10:13', { residentId: 'zheng' }),
      event('incident', '🔥 咖啡館的廚房冒出濃煙！阿勇接到通報，馬上趕過去', '09:00', { ref: 'incident-2' }),
    ])
    expect(items.map(({ kind }) => kind)).toEqual(['thought', 'chat', 'incident'])
    expect(pickHeadline(items)).toMatchObject({ kind: 'incident', status: 'reported', icon: '🔥' })
  })
})
