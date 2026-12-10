/**
 * 讀取 public/story-packs 裡的劇本包（由 npm run story-pack 產生）。
 * 劇本包只留在本機、不進 git，所以網頁版通常沒有：讀不到就回空清單。
 */
import { storyIndexSchema, storyPackSchema, type StoryIndex, type StoryPack } from './storyPack'

type Fetcher = (url: string) => Promise<Pick<Response, 'ok' | 'json'>>

const baseUrl = () => {
  try { return import.meta.env.BASE_URL ?? '/' } catch { return '/' }
}
const defaultFetch: Fetcher = (url) => fetch(url, { cache: 'no-cache' })

export async function loadStoryIndex(fetcher: Fetcher = defaultFetch, base = baseUrl()): Promise<StoryIndex['packs']> {
  try {
    const response = await fetcher(`${base}story-packs/index.json`)
    if (!response.ok) return []
    const parsed = storyIndexSchema.safeParse(await response.json())
    return parsed.success ? parsed.data.packs : []
  } catch {
    return []
  }
}

/** 讀一份劇本包；檔案不見或格式不對就回 null。 */
export async function loadStoryPack(id: string, fetcher: Fetcher = defaultFetch, base = baseUrl()): Promise<StoryPack | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) return null
  try {
    const response = await fetcher(`${base}story-packs/${id}.json`)
    if (!response.ok) return null
    const parsed = storyPackSchema.safeParse(await response.json())
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
