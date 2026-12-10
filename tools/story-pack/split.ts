/**
 * 把小說工坊匯出的純文字切成「集 → 章 → 場景」。純程式，不用 AI。
 *
 * 小說工坊的格式不統一（見 docs/novel-theater-design.md）：
 * - 集標：`═══ 《書名》第一集 ═══`、`═══ 《書名》上集 ═══`，也可能整本沒有集標；
 * - 章標：`### 第1章：標題`、`## …`、`# …`，或沒有井號；
 * - 章尾、集尾標記：`（第1章完）`、`（本集完）`、`（第一集完）`、`（全文完）`；
 * - 場景分隔：獨立一行的 `---`；
 * - 換行可能是 CRLF。
 */

export interface SplitChapter {
  /** 原文的章號（每集從 1 重新開始）。 */
  number: number
  title: string
  /** 以 `---` 分開的場景；沒有分隔符號就是整章一段。 */
  scenes: string[]
  /** 不含空白的字數。 */
  chars: number
}

export interface SplitVolume {
  /** 第幾集，從 1 起。 */
  index: number
  /** 集標上的名稱，例如「第一集」「上集」；沒有集標時是「全一集」。 */
  label: string
  chapters: SplitChapter[]
}

export interface SplitIssue {
  volume: number
  kind: 'duplicate-title' | 'duplicate-opening' | 'chapter-order' | 'text-before-chapter'
  detail: string
}

export interface SplitResult {
  /** 集標或開頭 `《書名》` 行上的書名。 */
  title?: string
  volumes: SplitVolume[]
  issues: SplitIssue[]
}

const VOLUME = /^═══\s*《(.+?)》\s*(第.+?集|[上中下]集)\s*═══$/
const BOOK_TITLE = /^《(.+?)》$/
const CHAPTER = /^(?:#{1,3}\s*)?第(\d+)章[：:]\s*(.+?)\s*$/
const END_MARK = /^（(?:第.+?章|本集|第.+?集|全文)完）$/
const SCENE_BREAK = /^-{3,}$/
/** 比對開頭是否相同時取多少字。 */
const OPENING_LENGTH = 80

const countChars = (text: string) => [...text.replace(/\s/gu, '')].length
/** 去掉頭尾空白（含全形空白）。 */
const trimLine = (line: string) => line.replace(/^[\s　]+|[\s　]+$/gu, '')

function scenesOf(lines: string[]): string[] {
  const scenes: string[][] = [[]]
  for (const line of lines) {
    if (SCENE_BREAK.test(trimLine(line))) { scenes.push([]); continue }
    scenes[scenes.length - 1].push(line)
  }
  return scenes.map((scene) => scene.join('\n').replace(/^\s*\n|\n\s*$/g, '').trim()).filter(Boolean)
}

export function splitNovel(raw: string): SplitResult {
  const lines = raw.replace(/^﻿/, '').split(/\r?\n/)
  const volumes: SplitVolume[] = []
  const issues: SplitIssue[] = []
  let title: string | undefined
  let volume: SplitVolume | null = null
  let chapter: { number: number; title: string; lines: string[] } | null = null
  /** 每一集不在任何一章裡的字數。 */
  const stray = new Map<number, number>()

  const closeChapter = () => {
    if (!chapter || !volume) return
    const scenes = scenesOf(chapter.lines)
    volume.chapters.push({ number: chapter.number, title: chapter.title, scenes, chars: countChars(scenes.join('')) })
    chapter = null
  }
  const openVolume = (label: string) => {
    closeChapter()
    // 同一個集標連續出現兩次（中間沒有章）：當成同一集。
    if (volume && !volume.chapters.length && volume.label === label) return
    if (volume && !volume.chapters.length) volumes.pop()
    volume = { index: volumes.length + 1, label, chapters: [] }
    volumes.push(volume)
  }

  for (const line of lines) {
    const text = trimLine(line)
    const volumeMatch = VOLUME.exec(text)
    if (volumeMatch) {
      title ??= volumeMatch[1]
      openVolume(volumeMatch[2])
      continue
    }
    if (!chapter && !volume && BOOK_TITLE.test(text)) { title ??= BOOK_TITLE.exec(text)![1]; continue }
    const chapterMatch = CHAPTER.exec(text)
    if (chapterMatch) {
      if (!volume) openVolume('全一集')
      closeChapter()
      chapter = { number: Number(chapterMatch[1]), title: chapterMatch[2], lines: [] }
      continue
    }
    if (END_MARK.test(text)) continue
    if (chapter) { chapter.lines.push(line); continue }
    // 不在任何一章裡的文字（例如前言）：不收，但報告出來。
    if (text) {
      const index = (volume as SplitVolume | null)?.index ?? 1
      stray.set(index, (stray.get(index) ?? 0) + countChars(text))
    }
  }
  closeChapter()
  for (const [index, chars] of stray) issues.push({ volume: index, kind: 'text-before-chapter', detail: `有 ${chars} 字不在任何一章裡，沒有收進來` })

  for (const { index, chapters } of volumes) {
    chapters.forEach((current, position) => {
      if (position > 0 && current.number !== chapters[position - 1].number + 1) {
        issues.push({ volume: index, kind: 'chapter-order', detail: `第${chapters[position - 1].number}章之後是第${current.number}章` })
      }
      for (const earlier of chapters.slice(0, position)) {
        if (earlier.title === current.title) {
          issues.push({ volume: index, kind: 'duplicate-title', detail: `第${earlier.number}章與第${current.number}章章名相同：${current.title}` })
        }
        const opening = (chapter: SplitChapter) => (chapter.scenes[0] ?? '').replace(/\s/gu, '').slice(0, OPENING_LENGTH)
        if (opening(earlier) && opening(earlier) === opening(current)) {
          issues.push({ volume: index, kind: 'duplicate-opening', detail: `第${earlier.number}章與第${current.number}章開頭 ${OPENING_LENGTH} 字相同` })
        }
      }
    })
  }
  return { title, volumes, issues }
}
