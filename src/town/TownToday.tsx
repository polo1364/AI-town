import { getTownSprite } from '../assets/manifest'
import { incidentInfo, type Incident } from '../simulation/incidents'
import type { ResidentState } from '../simulation/townSimulation'
import { weatherInfo, type WeatherKind } from '../simulation/weather'
import { residentColor } from './residentLabels'
import { RichText } from './RichText'
import type { Marker } from './textMarks'
import { kindLabels, pickHeadline, todayDigest, type DigestItem, type TownEvent } from './townEvents'

/** 一則整理過的動態（今日動態、頭條、手機上的小欄位都用這個）。 */
export function DigestLine({ item, onSelect, mark }: { item: DigestItem; onSelect: (item: DigestItem) => void; mark?: Marker }) {
  return <button className="digest-line" data-kind={item.kind} data-status={item.status} onClick={() => onSelect(item)}>
    <time>{item.time}</time>
    <i className="digest-icon" aria-hidden="true">{item.icon}</i>
    <span className="digest-body">
      <span className="digest-text">{item.residentId && <b className="digest-dot" style={{ background: residentColor(item.residentId) }} aria-hidden="true" />}<RichText text={item.text} mark={mark} /></span>
      {item.stages && <span className="digest-stages">{item.stages.map((stage) => <em key={stage.label} data-stage={stage.label}>{stage.label} {stage.time}</em>)}</span>}
      {item.outcome && <small className="digest-outcome"><RichText text={item.outcome} mark={mark} /></small>}
      {item.spread !== undefined && <small className="digest-spread">之後又傳給 {item.spread} 人</small>}
    </span>
    <span className="digest-tag">{kindLabels[item.kind]}</span>
  </button>
}

/** 左欄「晨光日報」：今天的天氣、頭條、正在處理的事件，以及整理過的今日動態。 */
export function TownToday({ events, day, weather, incidents, residents, mark, onSelect, onOpenJournal }: {
  events: readonly TownEvent[]
  day: number
  weather?: WeatherKind
  incidents: readonly Incident[]
  residents: readonly ResidentState[]
  mark?: Marker
  onSelect: (item: DigestItem) => void
  onOpenJournal: () => void
}) {
  const items = todayDigest(events, day)
  // 進行中的事件放在「進行中」，頭條挑其他的大事。
  const headline = pickHeadline(items.filter((item) => item.kind !== 'incident' || item.status === 'resolved'))
  // 還在處理的事件已經列在「進行中」，動態裡就不重複。
  const listed = items.filter((item) => !(item.kind === 'incident' && item.status !== 'resolved' && incidents.length))
  // 頭條不在列表裡重複；但今天只有這一件事時，列表還是要看得到它，不會寫成「今天還很平靜」。
  const feed = (listed.length > 1 ? listed.filter((item) => item !== headline) : listed).slice(0, 40)
  const nameOf = (id: string) => residents.find((resident) => resident.id === id)?.name ?? ''
  return <aside className="town-today" aria-label="今日動態">
    <header className="today-masthead" data-weather={weather}>
      <small>晨光日報</small>
      <strong>第 {day} 天</strong>
      {weather && <p><img src={getTownSprite(`weather-${weather}`)} alt="" />{weatherInfo[weather].label} · {weatherInfo[weather].mood}</p>}
    </header>
    {headline && <section className="today-headline" aria-label="今日頭條" data-kind={headline.kind}>
      <small>今日頭條</small>
      <button onClick={() => onSelect(headline)}><strong><span aria-hidden="true">{headline.icon}</span><span><RichText text={headline.text} mark={mark} /></span></strong>
        <span>{headline.outcome ? <RichText text={headline.outcome} mark={mark} /> : `${headline.time} · ${kindLabels[headline.kind]}`}</span></button>
    </section>}
    {incidents.length > 0 && <section className="today-ongoing" aria-label="進行中的事件">
      <small>進行中</small>
      {incidents.map((incident) => <button key={incident.id} data-status={incident.status} onClick={() => onSelect({ id: -incident.id, kind: 'incident', icon: incidentInfo[incident.kind].emoji, text: incident.title, time: '', day, residentId: incident.responderId, residentIds: [incident.responderId] })}>
        <i aria-hidden="true">{incidentInfo[incident.kind].emoji}</i>
        <span><strong><RichText text={incident.title} mark={mark} /></strong><small>{incident.status === 'handling' ? `${nameOf(incident.responderId)}正在處理` : `${nameOf(incident.responderId)}趕過去了`}</small></span>
      </button>)}
    </section>}
    <section className="today-feed" aria-label="今日動態列表">
      <div className="today-feed-head"><small>今日動態</small><button onClick={onOpenJournal}>完整日誌 ›</button></div>
      <div className="town-journal">
        {feed.length ? feed.map((item) => <DigestLine key={item.id} item={item} onSelect={onSelect} mark={mark} />) : <p className="today-empty">今天還很平靜。</p>}
      </div>
    </section>
  </aside>
}
