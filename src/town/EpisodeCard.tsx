import { useEffect, useRef } from 'react'

/** 片頭、片尾卡自己收起來前停多久（毫秒）。 */
export const EPISODE_CARD_MS = 9000

export interface EpisodeCardProps {
  kind: 'open' | 'end'
  /** 第幾集（1 起算）。 */
  number: number
  title: string
  final: boolean
  /** 片頭：前情提要；片尾：下集預告。 */
  lines: readonly string[]
  /** 片尾才有：下一集的名字。 */
  nextTitle?: string
  nextFinal?: boolean
  theme?: { emoji: string; name: string }
  onContinue(): void
}

/** 影集的片頭（集名＋前情提要）和片尾（本集完＋下集預告）。停一下會自己收起來。 */
export function EpisodeCard({ kind, number, title, final, lines, nextTitle, nextFinal, theme, onContinue }: EpisodeCardProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const continueRef = useRef(onContinue)
  continueRef.current = onContinue
  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true })
    const timer = window.setTimeout(() => continueRef.current(), EPISODE_CARD_MS)
    return () => clearTimeout(timer)
  }, [kind, number])
  const label = final ? '最終集' : `第 ${number} 集`
  return <section className="episode-card" data-kind={kind} role="dialog" aria-label={kind === 'open' ? `${label}・${title}` : `${label}完`}
    onKeyDown={(event) => { if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); onContinue() } }}>
    <div className="episode-card-inner">
      {theme && <small className="episode-card-season">{theme.emoji} {theme.name}</small>}
      {kind === 'open' ? <>
        <p className="episode-card-number">{label}</p>
        <h2>{title}</h2>
        {lines.length > 0 && <div className="episode-card-recap"><small>前情提要</small><ul>{lines.map((line, index) => <li key={index}>{line}</li>)}</ul></div>}
      </> : <>
        <p className="episode-card-number">{label}・{title}</p>
        <h2>本集完</h2>
        <div className="episode-card-recap"><small>下集預告{nextTitle ? `・${nextFinal ? '最終集' : `第 ${number + 1} 集`}「${nextTitle}」` : ''}</small><ul>{lines.map((line, index) => <li key={index}>{line}</li>)}</ul></div>
      </>}
      <button ref={buttonRef} type="button" onClick={onContinue}>{kind === 'open' ? '開始觀看 ▶' : '繼續 ▶'}</button>
      <i className="episode-card-timer" style={{ animationDuration: `${EPISODE_CARD_MS}ms` }} aria-hidden="true" />
    </div>
  </section>
}
