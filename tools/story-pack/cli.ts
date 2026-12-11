/**
 * 小說 → 劇本包的轉換工具。用法（在專案資料夾）：
 *
 *   npm run story-pack -- --source <小說工坊資料夾> --book <書名或 id> --volume 1 [--split-only] [--remap] [--ai claude|deepseek]
 *
 * 流程：切分（不用 AI）→ 每章劇本 → 全書角色 → 地點對照 → 寫出對照表 mapping.json 等使用者確認
 * → 確認後再執行一次，產生 public/story-packs/<id>.json。AI 的回答都快取在 .story-cache/，重跑不會重複花錢。
 * 來源資料夾只讀不寫，見 files.ts。
 */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { AiProvider } from '../../server/aiPricing.ts'
import { storyIndexSchema, type StoryIndex } from '../../src/story/storyPack'
import { buildPack, proposeMapping, renderReport, type Mapping, type Note, type TownInfo } from './assemble'
import { extractCast, extractChapter, extractPlaces, type AskAi, type CastReply, type ChapterReply, type PlaceReply } from './extract'
import { createWriter, readJson, sameSnapshot, sha256, snapshot } from './files'
import { splitNovel } from './split'

/** 快取格式改了就加一，舊的快取就不會被誤用。 */
const CACHE_VERSION = 2
/** 給選角看的第一章開頭字數。 */
const OPENING_CHARS = 3000

interface ManifestEntry { id: string; title: string; file: string; volumes?: number }

export interface CliDeps {
  root: string
  town: () => TownInfo
  /** 建立 AI；沒有可用的金鑰就回 null。 */
  createAsk: (provider: AiProvider) => { ask: AskAi | null; flush: () => void }
  log: (line: string) => void
}

function parseArgs(argv: string[]) {
  const args: Record<string, string | true> = {}
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index]
    if (!key.startsWith('--')) throw new Error(`看不懂的參數：${key}`)
    const next = argv[index + 1]
    if (next === undefined || next.startsWith('--')) args[key.slice(2)] = true
    else { args[key.slice(2)] = next; index += 1 }
  }
  return args
}

const str = (value: string | true | undefined) => typeof value === 'string' ? value : undefined

export async function main(argv: string[], deps: CliDeps): Promise<number> {
  const { log } = deps
  let args: Record<string, string | true>
  try { args = parseArgs(argv) } catch (error) { log(String((error as Error).message)); return 1 }
  const source = str(args.source) ?? process.env.STORY_SOURCE
  const bookName = str(args.book)
  if (!source || !bookName) {
    log('用法：npm run story-pack -- --source <小說工坊資料夾> --book <書名或 id> [--volume 1] [--split-only] [--ai claude|deepseek] [--id 劇本包id]')
    return 1
  }
  const sourceRoot = resolve(source)
  // 可以指向小說工坊資料夾，或直接指向裡面的 novels 資料夾。
  const novelsDir = existsSync(join(sourceRoot, 'novels', 'manifest.json')) ? join(sourceRoot, 'novels') : sourceRoot
  const writer = createWriter(sourceRoot)
  const before = await snapshot(novelsDir)

  const manifest = await readJson<{ novels: ManifestEntry[] }>(join(novelsDir, 'manifest.json'))
  const book = manifest?.novels.find(({ id, title }) => id === bookName || title === bookName)
  if (!book) { log(`在 ${join(novelsDir, 'manifest.json')} 找不到「${bookName}」`); return 1 }
  const raw = await readFile(join(novelsDir, book.file))
  const sourceSha = sha256(raw)
  const split = splitNovel(raw.toString('utf8'))
  const volumeNumber = Number(str(args.volume) ?? 1)
  const volume = split.volumes.find(({ index }) => index === volumeNumber)
  if (!volume) { log(`「${book.title}」沒有第 ${volumeNumber} 集（共 ${split.volumes.length} 集）`); return 1 }

  const id = str(args.id) ?? `${book.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-v${volumeNumber}`.slice(0, 48)
  const workDir = join(deps.root, '.story-cache', id)
  const outDir = join(deps.root, 'public', 'story-packs')
  for (const path of [workDir, outDir]) writer.guard(path)
  const town = deps.town()
  const splitIssues = split.issues.filter((issue) => issue.volume === volumeNumber).map(({ detail }) => detail)
  await writer.writeJson(join(workDir, 'split.json'), { title: book.title, volume, issues: splitIssues })
  log(`《${book.title}》第 ${volumeNumber} 集（${volume.label}）：${volume.chapters.length} 章，${volume.chapters.reduce((sum, { chars }) => sum + chars, 0)} 字`)
  for (const chapter of volume.chapters) log(`  第${chapter.number}章 ${chapter.title}：${chapter.scenes.length} 段場景，${chapter.chars} 字`)
  for (const issue of splitIssues) log(`  注意：${issue}`)

  const finish = async (code: number, report: Omit<Parameters<typeof renderReport>[0], 'title' | 'source' | 'volume' | 'splitIssues' | 'town' | 'sourceUnchanged'>) => {
    const unchanged = sameSnapshot(before, await snapshot(novelsDir))
    if (!unchanged) log('警告：來源資料夾在執行期間有變動，請檢查！')
    const reportPath = join(workDir, 'report.md')
    await writer.write(reportPath, renderReport({ title: book.title, source: join(novelsDir, book.file), volume: volumeNumber, splitIssues, town, sourceUnchanged: unchanged, ...report }))
    log(`報告：${reportPath}`)
    return unchanged ? code : 1
  }

  if (args['split-only']) return finish(0, { notes: [], problems: [] })

  const provider: AiProvider = str(args.ai) === 'deepseek' ? 'deepseek' : 'claude'
  const ai = deps.createAsk(provider)
  if (!ai.ask) { log('沒有可用的 AI 金鑰：請先在小鎮右上角「AI 設定」填好金鑰，或設定 ANTHROPIC_API_KEY / DEEPSEEK_API_KEY。'); return 1 }
  const ask = ai.ask
  const cached = async <T>(key: string, compute: () => Promise<T>): Promise<T> => {
    const path = join(workDir, 'ai', `${key}.json`)
    const hit = await readJson<{ version: number; sha: string; value: T }>(path)
    if (hit && hit.version === CACHE_VERSION && hit.sha === sourceSha) return hit.value
    const value = await compute()
    await writer.writeJson(path, { version: CACHE_VERSION, sha: sourceSha, value })
    return value
  }

  try {
    const chapters: { title: string; reply: ChapterReply }[] = []
    for (const chapter of volume.chapters) {
      log(`抽取第${chapter.number}章…`)
      const previous = chapters.at(-1)?.reply.summary
      const reply = await cached(`chapter-${chapter.number}`, () => extractChapter(ask, { book: book.title, chapter, previous }))
      chapters.push({ title: chapter.title, reply })
    }
    const count = (lists: string[][]) => {
      const counts: Record<string, number> = {}
      for (const list of lists) for (const name of new Set(list.map((item) => item.trim()).filter(Boolean))) counts[name] = (counts[name] ?? 0) + 1
      return counts
    }
    log('整理角色…')
    const cast: CastReply = await cached('cast', () => extractCast(ask, {
      book: book.title,
      opening: volume.chapters[0].scenes.join('\n').slice(0, OPENING_CHARS),
      summaries: chapters.map(({ reply }) => reply.summary),
      appearances: count(chapters.map(({ reply }) => reply.characters.map(({ name }) => name))),
    }))
    log('對照地點…')
    const places: PlaceReply = await cached('places', () => extractPlaces(ask, {
      book: book.title,
      bookPlaces: count(chapters.map(({ reply }) => reply.places)),
      townPlaces: town.places,
    }))

    const mappingPath = join(workDir, 'mapping.json')
    let notes: Note[] = []
    // --remap：不管舊的對照表，重新提出一份（會蓋掉手動改過的內容）。
    let mapping = args.remap ? null : await readJson<Mapping>(mappingPath)
    if (!mapping) {
      const proposal = proposeMapping(cast, places, town)
      mapping = proposal.mapping
      notes = proposal.notes
      await writer.writeJson(mappingPath, mapping)
    }
    if (!mapping.confirmed) {
      log(`請檢查對照表 ${mappingPath}，可以改槽位與地點，確認後把 confirmed 改成 true 再執行一次。`)
      return await finish(2, { mapping, notes, problems: [] })
    }

    const built = buildPack({
      id, title: book.title, source: { manifestId: book.id, file: book.file, sha256: sourceSha, volume: volumeNumber },
      cast, chapters, mapping, town,
    })
    if (built.problems.length) {
      log(`劇本包沒有通過檢查（${built.problems.length} 項），詳見報告。`)
      return await finish(1, { mapping, pack: built.pack, notes: [...notes, ...built.notes], problems: built.problems })
    }
    await writer.writeJson(join(outDir, `${id}.json`), built.pack)
    const index: StoryIndex = storyIndexSchema.safeParse(await readJson(join(outDir, 'index.json'))).data ?? { packs: [] }
    const entry = { id, title: book.title, emoji: built.pack.emoji, volume: volumeNumber, chapters: built.pack.chapters.length }
    index.packs = [...index.packs.filter((pack) => pack.id !== id), entry]
    await writer.writeJson(join(outDir, 'index.json'), index)
    log(`已產生劇本包：${join(outDir, `${id}.json`)}`)
    return await finish(0, { mapping, pack: built.pack, notes: [...notes, ...built.notes], problems: [] })
  } catch (error) {
    log(String((error as Error).message))
    return await finish(1, { notes: [], problems: [String((error as Error).message)] })
  } finally {
    ai.flush()
  }
}
