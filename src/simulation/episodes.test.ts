import { describe, expect, it } from 'vitest'
import { buildEpisodePrompt, normalizeEpisode } from '../../server/townMind.ts'
import { createTownProject } from '../domain/townProject'
import type { JournalEntry } from './interactions'
import { allResidentDefinitions } from './residents'
import {
  closeEpisode, episodeScore, episodeTitle, EPISODE_END_MINUTE, isFinalEpisode, noteEpisode, pickHighlights, recapOf, teaserFor, teaserOf, withEpisodeCopy,
  type EpisodeHighlight, type EpisodeSource,
} from './episodes'
import { STORM_DAY, townThemeFor } from './themes'
import { createTownSimulation, tickTownSimulation } from './townSimulation'

const project = createTownProject('episode-test')
const residents = [{ id: 'lin', name: '小琳' }, { id: 'chen', name: '阿辰' }, { id: 'xia', name: '小夏' }]
const entry = (seq: number, time: number, kind: JournalEntry['kind'], text: string, residentIds = ['lin']): JournalEntry => ({ seq, time, kind, text, residentIds })
const source = (patch: Partial<EpisodeSource> = {}): EpisodeSource => ({ timeMinutes: 600, journal: [], residents, friendships: {}, news: [], ...patch })

describe('影集：每天一集', () => {
  it('吵架、使壞、出事比閒聊有戲；平常的天氣和打招呼不算', () => {
    expect(episodeScore({ kind: 'quarrel', text: '' })).toBeGreaterThan(episodeScore({ kind: 'chat', text: '' }))
    expect(episodeScore({ kind: 'incident', text: '' })).toBeGreaterThan(episodeScore({ kind: 'board', text: '' }))
    expect(episodeScore({ kind: 'greet', text: '' })).toBe(0)
    expect(episodeScore({ kind: 'weather', text: '開始飄起毛毛雨' })).toBe(0)
    expect(episodeScore({ kind: 'weather', text: '暴風雨來了' })).toBeGreaterThan(0)
  })

  it('一邊過一邊記下有戲的事，換一天就重新記', () => {
    const journal = [entry(3, 620, 'quarrel', '小琳和阿辰吵了一架', ['lin', 'chen']), entry(2, 610, 'greet', '打招呼'), entry(1, 605, 'chat', '小琳和小夏聊天', ['lin', 'xia'])]
    const notes = noteEpisode(source({ journal, timeMinutes: 625 }))
    expect(notes.picks.map(({ kind }) => kind)).toEqual(['quarrel', 'chat'])
    expect(notes.seq).toBe(3)
    // 已經看過的不再記一次。
    expect(noteEpisode(source({ journal, timeMinutes: 630, episodeNotes: notes }))).toBe(notes)
    const tomorrow = noteEpisode(source({ journal: [entry(4, 1440 + 400, 'board', '公告'), ...journal], timeMinutes: 1440 + 410, episodeNotes: notes }))
    expect(tomorrow.day).toBe(1)
    expect(tomorrow.picks.map(({ kind }) => kind)).toEqual(['board'])
  })

  it('挑三件最精彩的事，同一種事最多兩件，照時間排', () => {
    const pick = (seq: number, time: number, kind: string, score: number): EpisodeHighlight => ({ seq, time, kind, text: kind, residentIds: [], score })
    const chosen = pickHighlights([pick(1, 900, 'quarrel', 6), pick(2, 700, 'quarrel', 6), pick(3, 800, 'quarrel', 6), pick(4, 600, 'chat', 2), pick(5, 650, 'incident', 5)])
    expect(chosen.map(({ seq }) => seq)).toEqual([5, 2, 1])
  })

  it('下集預告用明天已知的事：排好的消息、暴風雨、沒和好的人、最終集', () => {
    const highlights: EpisodeHighlight[] = [{ seq: 1, time: 700, kind: 'quarrel', text: '吵架', residentIds: ['lin', 'chen'], score: 6 }]
    const news = [{ text: '下午三點廣場有市集', at: 1440 + 900, origin: 'player' }]
    const teaser = teaserFor(source({ news }), 0, highlights)
    expect(teaser.lines[0]).toBe('明天 15:00，「下午三點廣場有市集」')
    expect(teaser.lines[1]).toContain('小琳和阿辰')
    const storm = townThemeFor({ id: 'storm' }, allResidentDefinitions)!
    expect(teaserFor(source({ theme: storm }), STORM_DAY - 1, []).title).toBe('暴風雨來襲')
    const final = teaserFor(source({ gameDays: 3 }), 1, [])
    expect(final.lines[0]).toBe('最終集，小鎮的結局即將揭曉。')
    expect(isFinalEpisode({ gameDays: 3 }, 2)).toBe(true)
    expect(isFinalEpisode({ gameDays: null }, 2)).toBe(false)
  })

  it('晚上 10 點收成一集，下一集的名字來自預告；AI 寫的旁白優先', () => {
    const theme = townThemeFor({ id: 'festival' }, allResidentDefinitions)!
    expect(episodeTitle({ theme }, 0)).toBe('籌備小鎮祭典')
    expect(closeEpisode(source({ timeMinutes: EPISODE_END_MINUTE - 1 }))).toBeNull()
    const notes = { day: 0, seq: 1, picks: [{ seq: 1, time: 700, kind: 'quarrel', text: '小琳和阿辰吵了一架', residentIds: ['lin', 'chen'], score: 6 }] }
    const record = closeEpisode(source({ timeMinutes: EPISODE_END_MINUTE, theme, episodeNotes: notes }))!
    expect(record.title).toBe('籌備小鎮祭典')
    expect(record.nextTitle).toBe('小琳與阿辰')
    expect(closeEpisode(source({ timeMinutes: EPISODE_END_MINUTE + 30, episodes: [record] }))).toBeNull()
    const state = { episodes: [record] }
    expect(episodeTitle(state, 1)).toBe('小琳與阿辰')
    expect(recapOf(record)).toEqual(['小琳和阿辰吵了一架'])
    const written = withEpisodeCopy(state, 0, { recap: ['旁白一'], teaser: '他們會和好嗎……', nextTitle: '道歉的勇氣' })
    expect(episodeTitle(written, 1)).toBe('道歉的勇氣')
    expect(recapOf(written.episodes[0])).toEqual(['旁白一'])
    expect(teaserOf(written.episodes[0])).toEqual(['他們會和好嗎……'])
    expect(withEpisodeCopy(state, 5, { recap: [], teaser: '', nextTitle: '' })).toBe(state)
  })

  it('小鎮過了兩天，就有兩集，每集都有名字、精彩片段和預告', () => {
    let state = createTownSimulation(project, { seed: 9, minutesPerSecond: 1, weather: true, incidents: true, gameDays: 3 })
    for (let minute = 0; minute < 1440 * 2; minute += 1) state = tickTownSimulation(state, project, 1)
    expect(state.episodes?.map(({ day }) => day)).toEqual([0, 1])
    for (const record of state.episodes!) {
      expect(record.title.length).toBeGreaterThan(0)
      expect(record.highlights.length).toBeGreaterThan(0)
      expect(record.highlights.length).toBeLessThanOrEqual(3)
      expect(record.teaser.length).toBeGreaterThan(0)
    }
    // 第 2 集晚上的預告：下一集就是最終集。
    expect(state.episodes![1].teaser[0]).toBe('最終集，小鎮的結局即將揭曉。')
    expect(episodeTitle(state, 1)).toBe(state.episodes![0].nextTitle)
  })

  it('AI 旁白：提示裡有片段和預告，回來的集名去掉「第幾集」、剪短', () => {
    const prompt = buildEpisodePrompt({ day: 2, title: '祭典前夜', highlights: ['小琳和阿辰吵了一架'], teaser: ['明天 15:00 有市集'], final: true, theme: '籌備祭典' })
    expect(prompt).toContain('- 小琳和阿辰吵了一架')
    expect(prompt).toContain('- 明天 15:00 有市集')
    expect(prompt).toContain('下一集是最終集')
    const reply = normalizeEpisode({ recap: ['一', '二', '三', '四'], teaser: '他們會和好嗎', next_title: '第三集：道歉的勇氣與很長很長的名字' })
    expect(reply.recap).toHaveLength(3)
    expect(reply.nextTitle).toBe('道歉的勇氣與很長很長的名')
  })
})
