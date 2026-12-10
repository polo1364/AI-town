/**
 * 讀小說來源與寫工作檔。來源資料夾只讀不寫：
 * - 來源檔只用讀取的方式打開；
 * - 任何要寫的路徑若落在來源資料夾裡就直接中止；
 * - 執行前後各拍一次來源資料夾的快照（大小、修改時間、SHA-256），有變動就在報告裡標出來。
 */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

/** `inside` 是否在 `folder` 裡（含 folder 本身）；Windows 不分大小寫。 */
export function isInside(folder: string, inside: string): boolean {
  const caseless = process.platform === 'win32'
  const a = resolve(folder), b = resolve(inside)
  const path = relative(caseless ? a.toLowerCase() : a, caseless ? b.toLowerCase() : b)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

export function createWriter(sourceDir: string) {
  const guard = (path: string) => {
    if (isInside(sourceDir, path)) throw new Error(`拒絕寫入來源資料夾：${path}`)
  }
  return {
    guard,
    async write(path: string, content: string) {
      guard(path)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, content, 'utf8')
    },
    async writeJson(path: string, value: unknown) {
      guard(path)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    },
  }
}

export async function readJson<T>(path: string): Promise<T | null> {
  try { return JSON.parse(await readFile(path, 'utf8')) as T } catch { return null }
}

export type Snapshot = Record<string, { size: number; mtimeMs: number; sha256: string }>

/** 來源資料夾某一層的檔案快照（不往下層走）。 */
export async function snapshot(folder: string): Promise<Snapshot> {
  const result: Snapshot = {}
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(folder, entry.name)
    const info = await stat(path)
    result[entry.name] = { size: info.size, mtimeMs: info.mtimeMs, sha256: sha256(await readFile(path)) }
  }
  return result
}

export const sameSnapshot = (a: Snapshot, b: Snapshot) => JSON.stringify(a) === JSON.stringify(b)
