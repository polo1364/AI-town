import { describe, expect, it } from 'vitest'
import { createTownProject } from '../domain/townProject'
import { createTownSimulation, tickTownSimulation } from './townSimulation'
import { weatherAt, WEATHER_BLOCK, type WeatherKind } from './weather'

const project = createTownProject('weather-test')

describe('town weather', () => {
  it('changes every six hours from the seed alone and has every kind of weather', () => {
    const seen = new Set<WeatherKind>()
    for (let block = 0; block < 400; block += 1) {
      const weather = weatherAt(7, block * WEATHER_BLOCK)
      expect(weatherAt(7, block * WEATHER_BLOCK + 359)).toBe(weather)
      seen.add(weather)
      // 霧只在早上。
      if (weather === 'fog') expect(block % 4).toBeLessThanOrEqual(1)
    }
    expect([...seen].sort()).toEqual(['cloudy', 'drizzle', 'fog', 'storm', 'sunny'])
    expect(weatherAt(7, 3000)).toBe(weatherAt(7, 3000))
  })

  it('stays off by default so the plain town is unchanged', () => {
    const plain = createTownSimulation(project, { seed: 3 })
    expect(plain.weather).toBeUndefined()
    expect(plain.weatherEnabled).toBeUndefined()
  })

  it('logs weather changes and sends residents to the lake, the hill and the market on nice days', () => {
    let state = createTownSimulation(project, { seed: 11, weather: true })
    expect(state.weather).toBeDefined()
    for (let minute = 0; minute < 1440 * 3; minute += 30) state = tickTownSimulation(state, project, 15)
    expect(state.journal.some(({ kind }) => kind === 'weather')).toBe(true)
    const leisure = state.journal.filter(({ kind }) => kind === 'leisure').map(({ text }) => text)
    expect(leisure.length).toBeGreaterThan(0)
    expect(leisure.some((text) => /釣魚|爬松風山|市集街|野餐|鏡湖散步/.test(text))).toBe(true)
  }, 30000)
})
