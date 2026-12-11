import { describe, expect, it } from 'vitest'
import { splitNovel } from './split'

// 測試用的短文全是自己寫的，不取自任何小說。
const crlf = (lines: string[]) => lines.join('\r\n')

describe('splitNovel', () => {
  it('splits numbered volumes, mixed chapter headings, scene breaks and end marks (CRLF)', () => {
    const result = splitNovel(crlf([
      '═══ 《測試書》第一集 ═══',
      '',
      '### 第1章：開門',
      '甲走進教室。',
      '「早安。」乙說。',
      '---',
      '放學後，兩人去了花園。',
      '（第1章完）',
      '',
      '## 第2章：花園',
      '花開了。',
      '（本集完）',
      '═══ 《測試書》第二集 ═══',
      '# 第1章：雨天',
      '下雨了。',
      '（第二集完）',
    ]))
    expect(result.title).toBe('測試書')
    expect(result.volumes.map(({ label }) => label)).toEqual(['第一集', '第二集'])
    const [first, second] = result.volumes
    expect(first.chapters.map(({ number, title }) => [number, title])).toEqual([[1, '開門'], [2, '花園']])
    expect(first.chapters[0].scenes).toEqual(['甲走進教室。\n「早安。」乙說。', '放學後，兩人去了花園。'])
    expect(first.chapters[1].scenes).toEqual(['花開了。'])
    expect(second.chapters).toEqual([{ number: 1, title: '雨天', scenes: ['下雨了。'], chars: 4 }])
    // 沒有殘留的 \r，也沒有把完結標記收進內文。
    expect(JSON.stringify(result.volumes)).not.toMatch(/\\r|完）/)
    expect(result.issues).toEqual([])
  })

  it('reads 上集／下集 volume headings', () => {
    const result = splitNovel(['═══ 《夜書》上集 ═══', '### 第1章：月', '一', '═══ 《夜書》下集 ═══', '### 第1章：日', '二'].join('\n'))
    expect(result.volumes.map(({ index, label }) => [index, label])).toEqual([[1, '上集'], [2, '下集']])
  })

  it('treats a book without volume headings as one volume and skips the title line', () => {
    const result = splitNovel(['《糖書》', '', '第1章：甜', '　　她笑了。', '第2章：苦', '他哭了。', '　　（全文完）'].join('\n'))
    expect(result.title).toBe('糖書')
    expect(result.volumes).toHaveLength(1)
    expect(result.volumes[0].label).toBe('全一集')
    expect(result.volumes[0].chapters.map(({ title }) => title)).toEqual(['甜', '苦'])
    expect(result.volumes[0].chapters[1].scenes).toEqual(['他哭了。'])
    expect(result.issues).toEqual([])
  })

  it('merges a volume heading that repeats before any chapter', () => {
    const result = splitNovel(['═══ 《重書》第一集 ═══', '', '═══ 《重書》第一集 ═══', '第1章：一', '內文'].join('\n'))
    expect(result.volumes).toHaveLength(1)
    expect(result.volumes[0].chapters).toHaveLength(1)
  })

  it('reports duplicated chapters, odd numbering and text outside chapters', () => {
    const body = '這一段開頭完全一樣，用來測試重複生成的章節會不會被抓出來。'
    const result = splitNovel(['═══ 《錯書》第一集 ═══', '前言寫在這裡。', '第1章：盡頭', body, '第3章：盡頭', body].join('\n'))
    expect(result.issues.map(({ kind }) => kind).sort()).toEqual(['chapter-order', 'duplicate-opening', 'duplicate-title', 'text-before-chapter'])
  })
})
