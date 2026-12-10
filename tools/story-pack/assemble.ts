/**
 * 把 AI 抽出來的角色、地點、章節，對應到小鎮的槽位與場所，截到小鎮的欄位上限，組成劇本包。
 * 每一個被截短、被略過的東西都記成一則備註，寫進轉換報告，不靜默丟棄。
 */
import { BEAT_WINDOW, DECIDE_WINDOW, minutesOf, packProblems, sameNotice, STORY_LIMITS, storyPackSchema, type StoryPack } from '../../src/story/storyPack'
import type { CastReply, ChapterReply, PlaceReply } from './extract'

export interface TownSlot { id: string; name: string; gender: 'male' | 'female'; fixed: boolean }
export interface TownInfo { slots: TownSlot[]; places: { id: string; name: string; use: string }[] }

/** 角色與地點的對照表；轉換工具先提出，使用者確認（confirmed 改成 true）後才產生劇本包。 */
export interface Mapping {
  confirmed: boolean
  cast: { name: string; slot: string | null; gender: 'male' | 'female'; importance: number }[]
  places: { bookPlace: string; placeId: string; name: string; use: string }[]
}

export interface Note { level: 'clip' | 'drop' | 'warn'; text: string }

export const clipText = (value: string, limit: number) => [...value].slice(0, limit).join('')
/** 公告與悄悄話在小鎮裡會把「」換掉，這裡先拿掉。 */
const plain = (value: string) => value.replace(/[「」\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()

function clipNoted(value: string, limit: number, what: string, notes: Note[]) {
  const text = plain(value)
  if ([...text].length > limit) notes.push({ level: 'clip', text: `${what}超過 ${limit} 字，已截短：${text}` })
  return clipText(text, limit)
}

/** 依戲份分配槽位：主要角色先挑能換職業的一般居民，配角先挑只能改名的警消修車；性別盡量相同。 */
export function proposeMapping(cast: CastReply, places: PlaceReply, town: TownInfo): { mapping: Mapping; notes: Note[] } {
  const notes: Note[] = []
  const free = [...town.slots]
  const seen = new Set<string>()
  const characters = cast.characters
    .filter(({ name }) => { const fresh = !seen.has(name); seen.add(name); return fresh })
    .map((character, order) => ({ ...character, order }))
    .sort((a, b) => b.importance - a.importance || a.order - b.order)
  const mapped: Mapping['cast'] = characters.map(({ name, gender, importance }) => {
    const major = importance >= 3
    const order = [
      (slot: TownSlot) => slot.gender === gender && slot.fixed !== major,
      (slot: TownSlot) => slot.gender === gender,
      (slot: TownSlot) => slot.fixed !== major,
      () => true,
    ]
    const index = order.map((test) => free.findIndex(test)).find((found) => found >= 0) ?? -1
    if (index < 0) {
      notes.push({ level: 'drop', text: `角色「${name}」沒有可用的槽位，不出場` })
      return { name, slot: null, gender, importance }
    }
    const [slot] = free.splice(index, 1)
    if (slot.gender !== gender) notes.push({ level: 'warn', text: `角色「${name}」分到性別不同的槽位 ${slot.id}（${slot.name}）` })
    return { name, slot: slot.id, gender, importance }
  })
  const placeIds = new Set(town.places.map(({ id }) => id))
  const usedBookPlaces = new Set<string>()
  // 一個小鎮場所在劇中只能有一個名字：先到的留下，後面對到同一處的併入它。
  const usedPlaceIds = new Map<string, string>()
  const placeMap = places.places.filter((place) => {
    if (!placeIds.has(place.placeId)) { notes.push({ level: 'drop', text: `地點「${place.bookPlace}」對到不存在的場所 ${place.placeId}，略過` }); return false }
    if (usedBookPlaces.has(place.bookPlace)) return false
    usedBookPlaces.add(place.bookPlace)
    const kept = usedPlaceIds.get(place.placeId)
    if (kept) { notes.push({ level: 'warn', text: `地點「${place.bookPlace}」和「${kept}」對到同一個場所 ${place.placeId}，併入「${kept}」` }); return false }
    usedPlaceIds.set(place.placeId, place.bookPlace)
    return true
  })
  return { mapping: { confirmed: false, cast: mapped, places: placeMap }, notes }
}

/** 找名字對應的槽位：先比全名，再比「其中一個名字包含另一個」（例如只寫名不寫姓）。 */
function slotFinder(mapping: Mapping) {
  const cast = mapping.cast.filter((entry): entry is Mapping['cast'][number] & { slot: string } => Boolean(entry.slot))
  return (name: string): string | null => {
    const wanted = name.trim()
    if (!wanted) return null
    const exact = cast.find((entry) => entry.name === wanted)
    if (exact) return exact.slot
    const partial = cast.filter((entry) => entry.name.includes(wanted) || wanted.includes(entry.name))
    return partial.length === 1 ? partial[0].slot : null
  }
}

const normalizeClock = (value: string) => {
  const match = /^(\d{1,2})[:：](\d{2})$/.exec(value.trim())
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null
}

export interface BuildInput {
  id: string
  title: string
  emoji?: string
  source: StoryPack['source']
  cast: CastReply
  chapters: { title: string; reply: ChapterReply }[]
  mapping: Mapping
  town: TownInfo
}

export function buildPack(input: BuildInput): { pack: StoryPack; notes: Note[]; problems: string[] } {
  const notes: Note[] = []
  const slotOf = slotFinder(input.mapping)
  const cards = new Map(input.cast.characters.map((character) => [character.name, character]))

  const cast: StoryPack['cast'] = input.mapping.cast.filter(({ slot }) => slot).map(({ name, slot }) => {
    const card = cards.get(name)
    const persona = card ? [card.role, card.personality, card.voice && `說話${card.voice}`].filter(Boolean).join('，') : name
    return {
      slot: slot!,
      name: clipNoted(name, STORY_LIMITS.name, `角色名「${name}」`, notes),
      persona: clipNoted(persona, STORY_LIMITS.persona, `「${name}」的人設`, notes),
      ...(card ? { card: { 定位: card.role, 個性: card.personality, 說話: card.voice, 目標: card.goal, 關係: card.relations } } : {}),
    }
  })

  const places: StoryPack['places'] = input.mapping.places.map((place) => ({
    placeId: place.placeId,
    name: clipNoted(place.name || place.bookPlace, STORY_LIMITS.placeName, `地點名「${place.bookPlace}」`, notes),
    use: clipNoted(place.use || '劇中的場景', STORY_LIMITS.placeUse, `地點「${place.bookPlace}」的用途`, notes),
  }))

  const chapters: StoryPack['chapters'] = input.chapters.map(({ title, reply }, position) => {
    const index = position + 1
    const label = `第${index}章`
    const goals: Record<string, string> = {}
    for (const { name, goal } of reply.goals) {
      const slot = slotOf(name)
      if (!slot) { notes.push({ level: 'drop', text: `${label}：「${name}」沒有角色，略過目標「${goal}」` }); continue }
      if (goals[slot]) continue
      goals[slot] = clipNoted(goal, STORY_LIMITS.goal, `${label}「${name}」的目標`, notes)
    }
    const beats: Omit<StoryPack['chapters'][number]['beats'][number], 'id'>[] = []
    for (const beat of reply.beats) {
      const at = normalizeClock(beat.time)
      const window = beat.kind === 'decide' ? DECIDE_WINDOW : BEAT_WINDOW
      const what = `${label}的事件「${beat.text}」`
      if (!at || minutesOf(at) < window.earliest || minutesOf(at) > window.latest) {
        notes.push({ level: 'drop', text: `${what}時間 ${beat.time} 不在 ${beat.kind === 'decide' ? '07:30–19:30' : '07:00–21:00'}，略過` })
        continue
      }
      const to = beat.kind === 'notice' ? undefined : slotOf(beat.who)
      if (beat.kind !== 'notice' && !to) { notes.push({ level: 'drop', text: `${what}的對象「${beat.who}」沒有角色，略過` }); continue }
      // 這一章的公告早上就會貼；內容差不多的公告事件只會讓布告欄出現兩張一樣的。
      if (beat.kind === 'notice' && [reply.notice, ...beats.filter(({ kind }) => kind === 'notice').map(({ text }) => text)].some((text) => sameNotice(beat.text, text))) {
        notes.push({ level: 'drop', text: `${what}和這一章已有的公告重複，略過` })
        continue
      }
      beats.push({ at, kind: beat.kind, ...(to ? { to } : {}), text: clipNoted(beat.text, STORY_LIMITS.beat, what, notes) })
    }
    beats.sort((a, b) => minutesOf(a.at) - minutesOf(b.at))
    return {
      index,
      title: clipText(title, 40),
      premise: clipNoted(reply.premise, STORY_LIMITS.premise, `${label}的情境`, notes),
      notice: clipNoted(reply.notice, STORY_LIMITS.notice, `${label}的公告`, notes),
      goals,
      // 依時間排好後才編號，id 會跟著時間順序。
      beats: beats.map((beat, order) => ({ id: `c${index}-${order + 1}`, ...beat })),
    }
  })

  const draft = {
    version: 1 as const, id: input.id, title: clipText(input.title, 40), emoji: input.emoji ?? '📖', source: input.source,
    style: { tone: clipNoted(input.cast.tone, STORY_LIMITS.tone, '演出語氣', notes) },
    cast, places, chapters,
  }
  const parsed = storyPackSchema.safeParse(draft)
  const problems = parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}：${issue.message}`)
  problems.push(...packProblems(draft, { slots: input.town.slots.map(({ id }) => id), places: input.town.places.map(({ id }) => id) }))
  return { pack: draft, notes, problems }
}

const LEVEL_LABELS: Record<Note['level'], string> = { clip: '截短', drop: '略過', warn: '注意' }

export function renderReport(input: {
  title: string
  source: string
  volume: number
  splitIssues: string[]
  mapping?: Mapping
  town: TownInfo
  pack?: StoryPack
  notes: Note[]
  problems: string[]
  sourceUnchanged: boolean
}): string {
  const slotName = new Map(input.town.slots.map(({ id, name }) => [id, name]))
  const placeName = new Map(input.town.places.map(({ id, name }) => [id, name]))
  const lines = [
    `# 劇本包轉換報告：${input.title} 第 ${input.volume} 集`,
    '',
    `- 來源：\`${input.source}\``,
    `- 來源資料夾執行前後${input.sourceUnchanged ? '沒有變動' : '**有變動，請檢查**'}`,
    `- 狀態：${input.pack && !input.problems.length ? '已產生劇本包' : input.mapping && !input.mapping.confirmed ? '等待確認對照表（把 mapping.json 的 confirmed 改成 true 後再執行一次）' : input.problems.length ? '劇本包沒有通過檢查' : '只切分，沒有呼叫 AI'}`,
    '',
  ]
  if (input.splitIssues.length) lines.push('## 切分時發現的問題', '', ...input.splitIssues.map((issue) => `- ${issue}`), '')
  if (input.mapping) {
    lines.push('## 角色對照', '', '| 角色 | 戲份 | 性別 | 小鎮槽位 |', '| --- | --- | --- | --- |')
    for (const entry of input.mapping.cast) lines.push(`| ${entry.name} | ${entry.importance} | ${entry.gender === 'male' ? '男' : '女'} | ${entry.slot ? `${entry.slot}（${slotName.get(entry.slot) ?? '?'}）` : '不出場'} |`)
    lines.push('', '## 地點對照', '', '| 小說地點 | 小鎮場所 | 劇中名稱 | 用途 |', '| --- | --- | --- | --- |')
    for (const place of input.mapping.places) lines.push(`| ${place.bookPlace} | ${place.placeId}（${placeName.get(place.placeId) ?? '?'}） | ${place.name} | ${place.use} |`)
    lines.push('')
  }
  if (input.pack) {
    lines.push('## 章節', '', '| 章 | 章名 | 目標數 | 事件數 |', '| --- | --- | --- | --- |')
    for (const chapter of input.pack.chapters) lines.push(`| ${chapter.index} | ${chapter.title} | ${Object.keys(chapter.goals).length} | ${chapter.beats.length} |`)
    lines.push('')
  }
  if (input.problems.length) lines.push('## 沒有通過的檢查', '', ...input.problems.map((problem) => `- ${problem}`), '')
  if (input.notes.length) lines.push('## 備註', '', ...input.notes.map(({ level, text }) => `- 【${LEVEL_LABELS[level]}】${text}`), '')
  return lines.join('\n')
}
