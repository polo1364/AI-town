import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { storyPackSchema, type StoryPack } from '../../src/story/storyPack'
import { proposeMapping, type Mapping, type TownInfo } from './assemble'
import { main } from './cli'
import { castReplySchema, chapterReplySchema, placeReplySchema, type AskAi, type CastReply, type ChapterReply, type PlaceReply } from './extract'
import { createWriter, isInside, snapshot } from './files'

// 測試用的小說、角色與 AI 回答全是自己寫的。
const NOVEL = ['═══ 《試煉書》第一集 ═══', '### 第1章：怪聲', '梁甲聽見地下有聲音。', '「去看看。」潘乙說。', '---', '兩人來到藏書閣。', '### 第2章：書閣', '老師丙在書閣等著。'].join('\r\n')

const chapterReply = (number: number): ChapterReply => ({
  summary: `第${number}章摘要`,
  premise: '書院地下傳出怪聲，梁甲想查清楚。',
  notice: '「今晚」請勿靠近社辦',
  characters: [{ name: '梁甲', doing: '調查' }, { name: '潘乙', doing: '跟著' }],
  places: ['藏書閣'],
  goals: [{ name: '梁甲', goal: '查出怪聲的來源' }, { name: '乙', goal: '陪梁甲一起去' }, { name: '路人', goal: '看熱鬧' }],
  beats: [
    { time: '15:00', kind: 'whisper', who: '潘乙', text: '聽說藏書閣晚上有光' },
    { time: '9:00', kind: 'notice', who: '', text: '社團今天暫停' },
    { time: '10:00', kind: 'notice', who: '', text: '今晚請勿靠近社辦！' },
    { time: '20:00', kind: 'decide', who: '梁甲', text: '太晚了，改主意不會被處理' },
  ],
})
const castReply: CastReply = {
  tone: '奇幻懸疑的校園故事，語氣緊張但不血腥',
  characters: [
    { name: '梁甲', gender: 'female', role: '主角', personality: '冷靜聰明', voice: '話少', goal: '解開書院之謎', relations: '潘乙的好友', importance: 5 },
    { name: '潘乙', gender: 'female', role: '好友', personality: '膽小但講義氣', voice: '常結巴', goal: '保護梁甲', relations: '梁甲的好友', importance: 4 },
    { name: '老師丙', gender: 'male', role: '老師', personality: '神祕', voice: '慢條斯理', goal: '守住祕密', relations: '兩人的老師', importance: 2 },
  ],
}
const placeReply: PlaceReply = { places: [
  { bookPlace: '藏書閣', placeId: 'library-interior', name: '藏書閣', use: '查古書的地方' },
  { bookPlace: '禁書區', placeId: 'library-interior', name: '禁書區', use: '藏著禁書' },
  { bookPlace: '禁地', placeId: 'nowhere', name: '禁地', use: '不能去' },
] }

const town: TownInfo = {
  slots: [
    { id: 'an', name: '小安', gender: 'female', fixed: false },
    { id: 'yu', name: '阿雨', gender: 'female', fixed: false },
    { id: 'lin', name: '小霖', gender: 'male', fixed: false },
    { id: 'zheng', name: '阿正', gender: 'male', fixed: true },
  ],
  places: [{ id: 'library-interior', name: '森林書屋', use: '借書' }, { id: 'cafe-interior', name: '小麥咖啡館', use: '喝咖啡' }],
}

const folders: string[] = []
afterEach(async () => { for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })

async function setup() {
  const source = await mkdtemp(join(tmpdir(), 'novel-src-'))
  const root = await mkdtemp(join(tmpdir(), 'town-root-'))
  folders.push(source, root)
  await mkdir(join(source, 'novels'))
  await writeFile(join(source, 'novels', 'manifest.json'), JSON.stringify({ novels: [{ id: 's_1_test', title: '試煉書', file: 'trial.txt', volumes: 1 }] }))
  await writeFile(join(source, 'novels', 'trial.txt'), NOVEL)
  const calls: string[] = []
  let chapter = 0
  const ask: AskAi = async (request) => {
    const schema: unknown = request.schema
    if (schema === chapterReplySchema) { calls.push('chapter'); chapter += 1; return chapterReply(chapter) as never }
    if (schema === castReplySchema) { calls.push('cast'); return castReply as never }
    if (schema === placeReplySchema) { calls.push('places'); return placeReply as never }
    throw new Error('unexpected schema')
  }
  const lines: string[] = []
  let withAi = true
  const run = (...argv: string[]) => main(['--source', source, '--book', '試煉書', ...argv], {
    root, town: () => town, log: (line) => lines.push(line),
    createAsk: () => ({ ask: withAi ? ask : null, flush: () => {} }),
  })
  return { source, root, calls, lines, run, noAi: () => { withAi = false } }
}

describe('story pack converter', () => {
  it('only splits with --split-only and never calls the AI', async () => {
    const town = await setup()
    const before = await snapshot(join(town.source, 'novels'))
    expect(await town.run('--split-only')).toBe(0)
    expect(town.calls).toEqual([])
    const split = JSON.parse(await readFile(join(town.root, '.story-cache', 's-1-test-v1', 'split.json'), 'utf8'))
    expect(split.volume.chapters.map(({ title }: { title: string }) => title)).toEqual(['怪聲', '書閣'])
    expect(await snapshot(join(town.source, 'novels'))).toEqual(before)
  })

  it('proposes a mapping first, then builds the pack from cache once it is confirmed', async () => {
    const town = await setup()
    const before = await snapshot(join(town.source, 'novels'))
    expect(await town.run()).toBe(2)
    expect(town.calls).toEqual(['chapter', 'chapter', 'cast', 'places'])
    const mappingPath = join(town.root, '.story-cache', 's-1-test-v1', 'mapping.json')
    const mapping = JSON.parse(await readFile(mappingPath, 'utf8')) as Mapping
    expect(mapping.confirmed).toBe(false)
    expect(mapping.cast.map(({ name, slot }) => [name, slot])).toEqual([['梁甲', 'an'], ['潘乙', 'yu'], ['老師丙', 'zheng']])
    expect(mapping.places.map(({ placeId }) => placeId)).toEqual(['library-interior'])

    await writeFile(mappingPath, JSON.stringify({ ...mapping, confirmed: true }))
    expect(await town.run()).toBe(0)
    // 第二次全部讀快取，沒有再問 AI。
    expect(town.calls).toHaveLength(4)
    const pack = JSON.parse(await readFile(join(town.root, 'public', 'story-packs', 's-1-test-v1.json'), 'utf8')) as StoryPack
    expect(storyPackSchema.safeParse(pack).success).toBe(true)
    expect(pack.cast.map(({ slot, name }) => [slot, name])).toEqual([['an', '梁甲'], ['yu', '潘乙'], ['zheng', '老師丙']])
    expect(pack.chapters).toHaveLength(2)
    const [first] = pack.chapters
    expect(first.goals).toEqual({ an: '查出怪聲的來源', yu: '陪梁甲一起去' })
    expect(first.notice).toBe('今晚 請勿靠近社辦')
    expect(first.beats).toEqual([
      { id: 'c1-1', at: '09:00', kind: 'notice', text: '社團今天暫停' },
      { id: 'c1-2', at: '15:00', kind: 'whisper', to: 'yu', text: '聽說藏書閣晚上有光' },
    ])
    const index = JSON.parse(await readFile(join(town.root, 'public', 'story-packs', 'index.json'), 'utf8'))
    expect(index.packs).toEqual([{ id: 's-1-test-v1', title: '試煉書', emoji: '📖', volume: 1, chapters: 2 }])
    const report = await readFile(join(town.root, '.story-cache', 's-1-test-v1', 'report.md'), 'utf8')
    expect(report).toContain('來源資料夾執行前後沒有變動')
    expect(report).toMatch(/路人.*略過/)
    expect(report).toMatch(/20:00.*略過/)
    expect(report).toMatch(/今晚請勿靠近社辦！.*重複.*略過/)
    expect(await snapshot(join(town.source, 'novels'))).toEqual(before)
  })

  it('stops with a clear message when no AI key is set', async () => {
    const town = await setup()
    town.noAi()
    expect(await town.run()).toBe(1)
    expect(town.lines.join('\n')).toContain('沒有可用的 AI 金鑰')
  })

  it('refuses to write anywhere inside the source folder', async () => {
    const town = await setup()
    expect(isInside(town.source, join(town.source, 'novels', 'x.json'))).toBe(true)
    expect(isInside(town.source, town.root)).toBe(false)
    const writer = createWriter(town.source)
    await expect(writer.write(join(town.source, 'novels', 'x.txt'), 'no')).rejects.toThrow('拒絕寫入來源資料夾')
    expect(await town.run('--split-only', '--id', 'x')).toBe(0)
  })
})

describe('proposeMapping', () => {
  it('gives main characters regular residents, minor ones fixed jobs, and drops who does not fit', () => {
    const crowded: CastReply = { tone: '', characters: [
      ...castReply.characters,
      { name: '丁', gender: 'female', role: '路人', personality: '', voice: '', goal: '', relations: '', importance: 1 },
      { name: '戊', gender: 'male', role: '路人', personality: '', voice: '', goal: '', relations: '', importance: 1 },
    ] }
    const { mapping, notes } = proposeMapping(crowded, placeReply, town)
    expect(mapping.cast.map(({ name, slot }) => [name, slot])).toEqual([['梁甲', 'an'], ['潘乙', 'yu'], ['老師丙', 'zheng'], ['丁', 'lin'], ['戊', null]])
    expect(notes.map(({ level }) => level).sort()).toEqual(['drop', 'drop', 'warn', 'warn'])
    // 同一個場所只留第一個名字。
    expect(mapping.places.map(({ bookPlace }) => bookPlace)).toEqual(['藏書閣'])
    expect(notes.some(({ text }) => text.includes('禁書區') && text.includes('併入'))).toBe(true)
  })
})
