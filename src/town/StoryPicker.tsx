import { useEffect, useState } from 'react'
import { originalOf } from '../simulation/residents'
import { loadStoryIndex, loadStoryPack } from '../story/storyLoader'
import type { StoryIndex, StoryPack } from '../story/storyPack'

/**
 * 開新遊戲裡的「小說劇場」：從 public/story-packs 挑一份劇本包。
 * 挑好後居民換成書中角色、一天演一章；挑了劇本就不用另外選主題。
 * packId 是選了哪一份；讀好的劇本包由 onLoaded 交回去（讀不到是 null）。
 */
export function StoryPicker({ packId, incidents, onSelect, onIncidents, onLoaded }: {
  packId: string | null
  incidents: boolean
  onSelect: (id: string | null) => void
  onIncidents: (on: boolean) => void
  onLoaded: (pack: StoryPack | null) => void
}) {
  const [packs, setPacks] = useState<StoryIndex['packs'] | null>(null)
  const [pack, setPack] = useState<StoryPack | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    void loadStoryIndex().then((list) => { if (alive) setPacks(list) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setFailed(false)
    if (!packId) { setPack(null); onLoaded(null); return }
    void loadStoryPack(packId).then((loaded) => {
      if (!alive) return
      setFailed(!loaded)
      setPack(loaded)
      onLoaded(loaded)
    })
    return () => { alive = false }
  }, [packId, onLoaded])

  if (packs === null) return null
  return <div className="new-game-story" role="radiogroup" aria-label="小說劇場">
    <h3>📖 小說劇場</h3>
    {packs.length === 0
      ? <small>還沒有劇本包。在專案資料夾執行 <code>npm run story-pack</code> 把小說轉成劇本包，就能在這裡挑。</small>
      : packs.map((entry) => <button key={entry.id} type="button" role="radio" aria-checked={packId === entry.id} onClick={() => onSelect(packId === entry.id ? null : entry.id)}>
        {entry.emoji} 《{entry.title}》第 {entry.volume} 集<small>{entry.chapters} 章</small>
      </button>)}
    {packId && failed && <small className="new-game-warning" role="alert">讀不到這份劇本包，請重新產生。</small>}
    {pack && pack.id === packId && <p><strong>演出名單　</strong>{pack.cast.map(({ name, slot }) => `${name}（${originalOf(slot)?.name ?? slot}）`).join('、')}
      <small>一天演一章，共 {pack.chapters.length} 天。居民只換名字、不換工作，演出名單裡的人名字以劇本為準；開著 AI 時，他們會照每一章的情境和自己的劇本目標即興演出，劇本裡的公告、消息會準時發生。</small></p>}
    {pack && pack.id === packId && <label className="new-game-story-incidents"><input type="checkbox" checked={incidents} onChange={(event) => onIncidents(event.target.checked)} />也會隨機發生火警、失竊等小鎮事件（可能打亂劇情）</label>}
  </div>
}
