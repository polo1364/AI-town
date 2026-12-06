import { describe, expect, it } from 'vitest'
import { createMarker } from './textMarks'

describe('journal text colours', () => {
  it('marks people, places and quoted lines', () => {
    const mark = createMarker(new Map([['小琳', 'lin'], ['阿雨', 'yu'], ['小琳琳', 'x']]), ['小麥咖啡館', '鏡湖'])
    expect(mark('小琳和阿雨在小麥咖啡館聊天：「去鏡湖嗎？」')).toEqual([
      { text: '小琳', person: 'lin' }, { text: '和' }, { text: '阿雨', person: 'yu' }, { text: '在' },
      { text: '小麥咖啡館', place: true }, { text: '聊天：' },
      { text: '「去', quote: true }, { text: '鏡湖', place: true, quote: true }, { text: '嗎？」', quote: true },
    ])
  })
})
