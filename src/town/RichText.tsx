import type { ReactNode } from 'react'
import { residentColor } from './residentLabels'
import type { Marker, TextMark } from './textMarks'

/** 日誌文字：人名用居民的代表色、地點綠色、台詞另一個顏色，比較好讀。 */
export function RichText({ text, mark }: { text: string; mark?: Marker }) {
  if (!mark) return <>{text}</>
  const nodes: ReactNode[] = []
  let quote: ReactNode[] | null = null
  const piece = (item: TextMark, key: number) => item.person
    ? <b key={key} className="rich-person" style={{ color: residentColor(item.person) }}>{item.text}</b>
    : item.place ? <span key={key} className="rich-place">{item.text}</span> : item.text
  mark(text).forEach((item, index) => {
    if (item.quote) {
      if (!quote) { quote = []; nodes.push(<span key={`q${index}`} className="rich-quote">{quote}</span>) }
      quote.push(piece(item, index))
    } else {
      quote = null
      nodes.push(piece(item, index))
    }
  })
  return <>{nodes}</>
}
