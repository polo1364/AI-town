import { useEffect, useMemo, useRef, useState } from 'react'
import { getTownSprite } from '../assets/manifest'
import { themeOutcome, townEnding, townMetrics } from '../simulation/endings'
import { personalityFor } from '../simulation/personalities'
import type { TownSimulationState } from '../simulation/townSimulation'

/** 最後一天晚上揭曉的小鎮結局。 */
export function EndingPanel({ simulation, onContinue, onNewGame }: { simulation: TownSimulationState; onContinue: () => void; onNewGame: () => void }) {
  const names = useMemo(() => Object.fromEntries(simulation.residents.map(({ id, name }) => [id, name])), [simulation.residents])
  const nameOf = (id: string) => names[id] ?? '某位居民'
  // 結局只在打開的那一刻算一次。
  const [metrics] = useState(() => townMetrics(simulation))
  const ending = townEnding(metrics, nameOf)
  const [outcome] = useState(() => themeOutcome(simulation, metrics, nameOf))
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => { dialogRef.current?.querySelector<HTMLButtonElement>('.ending-new-game')?.focus() }, [])

  const highlights = [
    metrics.bestPair && { label: '最要好的一對', text: `${nameOf(metrics.bestPair.ids[0])} 和 ${nameOf(metrics.bestPair.ids[1])}`, note: `交情 ${metrics.bestPair.value}` },
    metrics.mostChats && { label: '最愛聊天', text: nameOf(metrics.mostChats.id), note: `聊了 ${metrics.mostChats.count} 次` },
    metrics.mostQuarrels && { label: '最常吵架', text: nameOf(metrics.mostQuarrels.id), note: `吵了 ${metrics.mostQuarrels.count} 次` },
    metrics.mostTold && { label: '最會傳消息', text: nameOf(metrics.mostTold.id), note: `傳了 ${metrics.mostTold.count} 則` },
    metrics.mostSchemes && { label: '最會使壞', text: nameOf(metrics.mostSchemes.id), note: `使壞 ${metrics.mostSchemes.count} 次` },
    metrics.worstPair && metrics.worstPair.value < 20 && { label: '最合不來', text: `${nameOf(metrics.worstPair.ids[0])} 和 ${nameOf(metrics.worstPair.ids[1])}`, note: `交情 ${metrics.worstPair.value}` },
    metrics.loneliest && { label: '最孤單', text: nameOf(metrics.loneliest.id), note: `最好的朋友交情只有 ${metrics.loneliest.best}` },
  ].filter(Boolean) as Array<{ label: string; text: string; note: string }>

  return <div className="town-modal-backdrop">
    <section ref={dialogRef} className="ending-panel" role="dialog" aria-modal="true" aria-labelledby="ending-title" data-ending={ending.id}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onContinue() } }}>
      <span className="ending-emoji" aria-hidden="true">{ending.emoji}</span>
      <small className="town-kicker">第 {metrics.days} 天 · 小鎮的結局</small>
      <h2 id="ending-title">{ending.title}</h2>
      <p className="ending-text">{ending.text}</p>
      {outcome && simulation.theme && <div className="ending-theme" data-theme={simulation.theme.id}><small>{simulation.theme.emoji} 這場的主題：{simulation.theme.name}</small><strong><span aria-hidden="true">{outcome.emoji}</span> {outcome.title}</strong><p>{outcome.text}</p></div>}
      <dl className="ending-stats">
        <div><dt>聊天</dt><dd>{metrics.chats}</dd></div>
        <div><dt>吵架</dt><dd>{metrics.quarrels}</dd></div>
        <div><dt>傳消息</dt><dd>{metrics.told}</dd></div>
        <div><dt>打招呼</dt><dd>{metrics.greetings}</dd></div>
        <div><dt>平均交情</dt><dd>{Math.round(metrics.averageFriendship)}</dd></div>
        {simulation.incidentsEnabled && <div><dt>處理的事件</dt><dd>{Object.values(simulation.incidentsHandled ?? {}).reduce((sum, count) => sum + count, 0)}</dd></div>}
      </dl>
      {highlights.length > 0 && <ul className="ending-highlights">{highlights.map((item) => <li key={item.label}><small>{item.label}</small><strong>{item.text}</strong><span>{item.note}</span></li>)}</ul>}
      <div className="ending-cast" aria-label="這場遊戲的居民性格">{simulation.residents.map((resident) => {
        const personality = personalityFor(resident.id, simulation.personalities?.[resident.id])
        return <span key={resident.id}><img src={getTownSprite(resident.spriteId)} alt="" /><b>{resident.name}</b><small>{personality.emoji} {personality.name}</small></span>
      })}</div>
      <footer>
        <button type="button" onClick={onContinue}>繼續過日子</button>
        <button type="button" className="ending-new-game" onClick={onNewGame}>開新遊戲</button>
      </footer>
    </section>
  </div>
}
