/** 日誌文字裡要上色的部分：人名、地點、台詞。 */
export interface TextMark { text: string; person?: string; place?: boolean; quote?: boolean }

/** 小鎮外面的地名（建築物的名字由場景提供）。 */
export const LANDMARKS = ['鏡湖', '松風山', '市集街', '廣場', '布告欄', '晨光小鎮']

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 依名字建一個切字的工具：people 是「名字 → 居民 id」。 */
export function createMarker(people: ReadonlyMap<string, string>, places: readonly string[]) {
  const words = [...new Set([...people.keys(), ...places])].filter(Boolean).sort((left, right) => right.length - left.length)
  const pattern = words.length ? new RegExp(`(${words.map(escape).join('|')})`) : null
  const placeSet = new Set(places)
  return (text: string): TextMark[] => {
    const marks: TextMark[] = []
    for (const part of text.split(/(「[^」]*」)/)) {
      if (!part) continue
      const quote = part.startsWith('「') || undefined
      for (const piece of pattern ? part.split(pattern) : [part]) {
        if (!piece) continue
        const person = people.get(piece)
        marks.push({ text: piece, ...(person ? { person } : placeSet.has(piece) ? { place: true } : {}), ...(quote ? { quote } : {}) })
      }
    }
    return marks
  }
}

export type Marker = ReturnType<typeof createMarker>
