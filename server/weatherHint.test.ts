import { describe, expect, it } from 'vitest'
import { weatherHint } from './townMind.ts'

describe('weather hint for the AI', () => {
  it('asks for umbrellas only when it rains', () => {
    expect(weatherHint('外面下著小雨')).toContain('帶傘')
    expect(weatherHint('外面下著小雨')).not.toContain('不必帶傘')
    expect(weatherHint('外面霧濛濛的')).toContain('不必帶傘')
    expect(weatherHint('外面霧濛濛的')).toContain('看不清楚')
    expect(weatherHint('天氣很好')).toContain('不必帶傘')
  })
})
