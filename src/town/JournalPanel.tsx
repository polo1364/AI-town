import { useState, type CSSProperties } from 'react'
import { getTownSprite } from '../assets/manifest'
import { personalityFor } from '../simulation/personalities'
import type { ResidentState } from '../simulation/townSimulation'
import type { ResidentMind } from './residentMinds'
import { residentColor } from './residentLabels'
import { RichText } from './RichText'
import type { Marker } from './textMarks'
import { digestEvents, KEY_KINDS, kindLabels, type DigestItem, type TownEvent } from './townEvents'

const groups = [
  { id: 'key', label: '⭐ 重點', kinds: [...KEY_KINDS] },
  { id: 'all', label: '全部', kinds: null },
  { id: 'talk', label: '💬 交談', kinds: ['chat', 'greet', 'service', 'quarrel', 'scheme'] },
  { id: 'mind', label: '💭 心裡話', kinds: ['thought', 'decision'] },
  { id: 'move', label: '🚶 行動', kinds: ['action', 'impulse', 'leisure', 'move'] },
  { id: 'news', label: '📰 消息', kinds: ['news', 'board', 'event', 'weather'] },
  { id: 'incident', label: '🚨 事件', kinds: ['incident'] },
] as const

/** 完整日誌：可以只看某個人、某種事，一天一天往回看。 */
export function JournalPanel({ events, residents, personalities, mindOf, lifeDay, onSelectResident, mark }: {
  events: readonly TownEvent[]
  residents: readonly ResidentState[]
  personalities?: Record<string, string>
  mindOf: (id: string) => ResidentMind | undefined
  lifeDay: number
  onSelectResident: (id: string) => void
  mark?: Marker
}) {
  const [who, setWho] = useState<string | null>(null)
  const [group, setGroup] = useState<(typeof groups)[number]['id']>('key')
  const kinds = groups.find(({ id }) => id === group)?.kinds
  const shown = events.filter((event) => (!who || event.residentIds.includes(who)) && (!kinds || (kinds as readonly string[]).includes(event.kind)))
  const person = residents.find(({ id }) => id === who)
  const personality = person ? personalityFor(person.id, personalities?.[person.id]) : null
  const mind = person ? mindOf(person.id) : undefined
  const reflection = mind?.reflections.at(-1)
  // 沒開 AI 時，用日誌裡最近一次的內心獨白。
  const lastThought = person && !mind?.thought ? events.find((event) => event.kind === 'thought' && event.residentId === person.id) : undefined

  // 同一件事合成一則、重複的消息和心裡話只留一次。
  const days: Array<{ day: number; items: DigestItem[] }> = []
  for (const event of digestEvents(shown)) {
    const last = days.at(-1)
    if (last && last.day === event.day) last.items.push(event)
    else days.push({ day: event.day, items: [event] })
  }

  return <div className="journal-panel">
    <div className="journal-people" role="group" aria-label="只看某位居民">
      <button aria-pressed={who === null} onClick={() => setWho(null)}>所有人</button>
      {residents.map((resident) => <button key={resident.id} style={{ '--resident-color': residentColor(resident.id) } as CSSProperties} aria-pressed={who === resident.id} onClick={() => setWho(who === resident.id ? null : resident.id)}>
        <img src={getTownSprite(resident.spriteId)} alt="" />{resident.name}
      </button>)}
    </div>
    <div className="journal-kinds" role="group" aria-label="只看某種事">
      {groups.map((option) => <button key={option.id} aria-pressed={group === option.id} onClick={() => setGroup(option.id)}>{option.label}</button>)}
    </div>
    {person && personality && <div className="journal-person">
      <img src={getTownSprite(person.spriteId)} alt="" />
      <div>
        <strong>{person.name}<small>{personality.emoji} {personality.name}</small></strong>
        <p>{personality.summary}</p>
        <p className="journal-now"><small>現在</small>{person.currentAction}</p>
        {mind?.thought && <p className="journal-mind"><small>心裡想</small>「{mind.thought}」{mind.mood && ` · 心情${mind.mood}`}</p>}
        {lastThought && <p className="journal-mind"><small>{lastThought.time} 心裡想</small>{lastThought.text.replace(/^.*?心想：/, '')}</p>}
        {reflection && <p className="journal-mind"><small>第 {reflection.day} 天的心得</small>{reflection.text}</p>}
        {mind?.lastDecision && mind.lastDecision.day === lifeDay && <p className="journal-mind"><small>{mind.lastDecision.clock} {mind.lastDecision.changed ? '改變主意' : '想了想'}</small>{mind.lastDecision.text}</p>}
        <button onClick={() => onSelectResident(person.id)}>在地圖上跟著{person.name}</button>
      </div>
    </div>}
    {days.length === 0 ? <p className="journal-empty">{who ? '這個人還沒有這類的事。' : '還沒有發生什麼事。'}</p>
      : days.map(({ day, items }) => <section key={day} className="journal-day" aria-label={`第 ${day} 天`}>
        <h4>第 {day} 天</h4>
        <ol>{items.map((item) => <li key={item.id} data-kind={item.kind} data-status={item.status}>
          <button onClick={() => item.residentId && onSelectResident(item.residentId)}>
            <time>{item.time}</time><span className="journal-icon" aria-hidden="true">{item.icon}</span>
            <span className="journal-text">
              {/* 一句話放在同一行裡排：人名、地點、台詞是行內的小片段，不能各自佔一列。 */}
              <span className="journal-line">{item.residentId && <b className="digest-dot" style={{ background: residentColor(item.residentId) }} aria-hidden="true" />}<RichText text={item.text} mark={mark} /></span>
              {item.stages && <span className="digest-stages">{item.stages.map((stage) => <em key={stage.label} data-stage={stage.label}>{stage.label} {stage.time}</em>)}</span>}
              {item.outcome && <small className="digest-outcome"><RichText text={item.outcome} mark={mark} /></small>}
              {item.spread !== undefined && <small className="digest-spread">之後又傳給 {item.spread} 人</small>}
            </span>
            <span className="digest-tag">{kindLabels[item.kind]}</span>
          </button>
        </li>)}</ol>
      </section>)}
  </div>
}
