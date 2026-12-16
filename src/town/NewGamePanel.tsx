import { useCallback, useEffect, useRef, useState } from 'react'
import { getTownSprite } from '../assets/manifest'
import { GAME_LENGTHS } from '../simulation/endings'
import { ORIGINAL_PERSONALITY_ID, PERSONALITIES, PERSONALITY_GROUPS, personalityFor, randomPersonalities, traitTags } from '../simulation/personalities'
import { FIXED_ROLES, MAYOR_ID, NAME_MAX_LENGTH, newcomerDefinitions, OCCUPATION_ROLES, renameTextWith, residentDefinitions, serviceDefinitions, type ResidentDefinition, type ResidentRole } from '../simulation/residents'
import { AI_NAMES, type AiProvider } from '../../server/aiPricing.ts'
import { castNameIn, castRoleIn, duplicateNames, randomAis, randomCast, rerollCast, SETUP_RESIDENT_IDS, type GameSetup } from './gameSetup'
import { CUSTOM_THEME_ID, CUSTOM_THEME_LIMIT, cleanThemeText, THEME_GROUPS, THEME_PRESETS, themeGroupOf, themePreset } from '../simulation/themes'
import { townFetch } from './townFetch'
import { sleepTag } from '../simulation/nightHabits'
import { roleLabels } from './residentLabels'
import { StoryPicker } from './StoryPicker'
import type { StoryPack } from '../story/storyPack'

const allDefinitions = [...residentDefinitions, ...serviceDefinitions, ...newcomerDefinitions]
const byPersonalityId = new Map(PERSONALITIES.map((personality) => [personality.id, personality]))

/** 開新遊戲：替每位居民挑性格（或一鍵隨機），選要玩幾天；同一種性格一場只能給一個人。 */
export function NewGamePanel({ initial, onStart, onClose }: { initial: GameSetup; onStart: (setup: GameSetup, story: StoryPack | null) => void; onClose: () => void }) {
  const [setup, setSetup] = useState<GameSetup>(initial)
  // 小說劇場：選了劇本包就不另外選主題；讀好的劇本包開始遊戲時交出去。
  const [storyPack, setStoryPack] = useState<StoryPack | null>(null)
  const storyId = setup.story?.packId ?? null
  const pickStory = useCallback((id: string | null) => setSetup((current) => ({ ...current, story: id ? { packId: id } : null, theme: id ? null : current.theme })), [])
  const storyWaiting = Boolean(storyId) && storyPack?.id !== storyId
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => { dialogRef.current?.querySelector<HTMLButtonElement>('.new-game-random-all')?.focus() }, [])
  // 能用哪幾家 AI（看右上角 AI 設定裡設好的金鑰）；每次打開都自動重新分配。
  const [available, setAvailable] = useState<AiProvider[]>([])
  useEffect(() => {
    let alive = true
    townFetch('/api/settings').then((response) => response.ok ? response.json() : null).catch(() => null).then((settings: { enabled?: boolean; configured?: boolean; deepseek?: { configured?: boolean } } | null) => {
      if (!alive) return
      const ready: AiProvider[] = settings?.enabled === false ? [] : [...(settings?.configured ? ['claude' as const] : []), ...(settings?.deepseek?.configured ? ['deepseek' as const] : [])]
      setAvailable(ready)
      setSetup((current) => ({ ...current, ais: randomAis(SETUP_RESIDENT_IDS, ready) }))
    })
    return () => { alive = false }
  }, [])

  const choose = (id: string, personality: string) => setSetup((current) => ({ ...current, personalities: { ...current.personalities, [id]: personality } }))
  /** 每種性格這場已經給了誰（同一種性格一場只能給一個人）。 */
  const owners = new Map(Object.entries(setup.personalities).filter(([, value]) => value !== ORIGINAL_PERSONALITY_ID).map(([residentId, value]) => [value, residentId]))
  const nameOf = (id: string) => castNameIn(setup.cast, id) || (allDefinitions.find((definition) => definition.id === id)?.name ?? '')
  const randomOne = (id: string) => {
    // 只從還沒有人用的性格裡挑；名字和職業也一起重抽。
    const pool = PERSONALITIES.filter(({ id: option }) => !owners.has(option) || owners.get(option) === id)
    const personality = pool.length ? pool[Math.floor(Math.random() * pool.length)].id : undefined
    setSetup((current) => ({ ...current, ...(personality ? { personalities: { ...current.personalities, [id]: personality } } : {}), cast: rerollCast(current.cast, id) }))
  }
  const randomAll = () => setSetup((current) => ({ ...current, personalities: randomPersonalities(SETUP_RESIDENT_IDS), ais: randomAis(SETUP_RESIDENT_IDS, available), cast: randomCast() }))
  const rename = (id: string, name: string) => setSetup((current) => ({ ...current, cast: { ...current.cast, [id]: { ...current.cast[id], name } } }))
  const changeJob = (id: string, role: ResidentRole) => setSetup((current) => ({ ...current, cast: { ...current.cast, [id]: { ...current.cast[id], role } } }))
  const duplicates = duplicateNames(setup.cast)
  const aiOf = (id: string): AiProvider => setup.ais[id] ?? 'claude'
  const toggleAi = (id: string) => setSetup((current) => ({ ...current, ais: { ...current.ais, [id]: (current.ais[id] ?? 'claude') === 'claude' ? 'deepseek' : 'claude' } }))
  const splitAis = () => setSetup((current) => ({ ...current, ais: randomAis(SETUP_RESIDENT_IDS, available) }))
  const resetAll = () => setSetup((current) => ({ ...current, personalities: Object.fromEntries(SETUP_RESIDENT_IDS.map((id) => [id, ORIGINAL_PERSONALITY_ID])), cast: {} }))

  // 這場的主題：平常的日子、預設主題，或自己打一句話。
  const [customText, setCustomText] = useState(initial.theme?.id === CUSTOM_THEME_ID ? initial.theme.text ?? '' : '')
  const themeId = setup.theme?.id ?? null
  const pickTheme = (id: string | null) => setSetup((current) => ({ ...current, story: null, theme: id === null ? null : id === CUSTOM_THEME_ID ? { id, text: customText } : { id } }))
  // 主題分頁：一次只看一組，打開時停在已選主題的那一組。
  const [themeTab, setThemeTab] = useState(() => themeGroupOf(initial.theme?.id)?.label ?? THEME_GROUPS[0].label)
  const shownGroup = THEME_GROUPS.find(({ label }) => label === themeTab) ?? THEME_GROUPS[0]
  const pickedGroup = themeGroupOf(themeId)?.label
  const randomTheme = () => {
    const choices = THEME_PRESETS.filter(({ id }) => id !== themeId)
    const preset = choices[Math.floor(Math.random() * choices.length)]
    setThemeTab(themeGroupOf(preset.id)?.label ?? themeTab)
    pickTheme(preset.id)
  }
  const typeTheme = (text: string) => {
    setCustomText(text)
    setSetup((current) => ({ ...current, theme: { id: CUSTOM_THEME_ID, text } }))
  }
  const themeSummary = themeId === null ? '沒有特別的事，居民照平常的日子過。'
    : themeId === CUSTOM_THEME_ID ? (cleanThemeText(customText) ? `這幾天大家都在意「${cleanThemeText(customText)}」，各有各的想法。` : '寫一句話，例如「大家都想學做菜」。')
      : renameTextWith(themePreset(themeId)?.summary ?? '', setup.cast)
  const customEmpty = themeId === CUSTOM_THEME_ID && !cleanThemeText(customText)

  const row = (definition: ResidentDefinition, later: boolean) => {
    const choice = setup.personalities[definition.id] ?? ORIGINAL_PERSONALITY_ID
    const role = castRoleIn(setup.cast, definition.id) ?? definition.role
    const personality = personalityFor(definition.id, choice, role)
    const typed = setup.cast[definition.id]?.name ?? definition.name
    const label = castNameIn(setup.cast, definition.id)
    const fixed = FIXED_ROLES.includes(definition.role)
    const usedRoles = new Map(SETUP_RESIDENT_IDS.filter((id) => id !== definition.id).map((id) => [castRoleIn(setup.cast, id), id] as const))
    return <li key={definition.id} className="new-game-resident" data-resident-id={definition.id}>
      <span className="new-game-portrait"><img src={getTownSprite(definition.spriteId)} alt="" /></span>
      <div className="new-game-who">
        <strong>
          <input className="new-game-name" aria-label={`${definition.name}的名字`} maxLength={NAME_MAX_LENGTH} value={typed} placeholder={definition.name}
            aria-invalid={duplicates.includes(label)} onChange={(event) => rename(definition.id, event.target.value)} />
          {fixed
            ? <small className="new-game-job" title="鎮長、警察、消防員的職業固定，只能改名字">{roleLabels[role]}</small>
            : <select className="new-game-job" aria-label={`${label}的職業`} value={role} onChange={(event) => changeJob(definition.id, event.target.value as ResidentRole)}>
              {OCCUPATION_ROLES.map((option) => {
                const holder = usedRoles.get(option)
                return <option key={option} value={option}>{roleLabels[option]}{holder ? `（${nameOf(holder)}也是）` : ''}</option>
              })}
            </select>}
          {(definition.id === MAYOR_ID || later) && <small>{definition.id === MAYOR_ID ? '（你）' : '之後搬來'}</small>}
          <button type="button" className="new-game-ai" data-ai={aiOf(definition.id)} aria-label={`${label}由 ${AI_NAMES[aiOf(definition.id)]} 負責思考，按一下換成另一家`} title="這位居民的想法和說的話由哪一家 AI 寫" onClick={() => toggleAi(definition.id)}>
            {aiOf(definition.id) === 'claude' ? '🟠 Claude' : '🐋 DeepSeek'}
          </button></strong>
        <select aria-label={`${label}的性格`} value={choice} onChange={(event) => choose(definition.id, event.target.value)}>
          <option value={ORIGINAL_PERSONALITY_ID}>🏡 原本的個性</option>
          {PERSONALITY_GROUPS.map((group) => <optgroup key={group.label} label={group.label}>
            {group.ids.map((id) => byPersonalityId.get(id)).filter((option) => option !== undefined).map((option) => {
              const owner = owners.get(option.id)
              const takenByOther = owner !== undefined && owner !== definition.id
              return <option key={option.id} value={option.id} disabled={takenByOther}>{option.emoji} {option.name}{takenByOther ? `（${nameOf(owner)}已選）` : ''}</option>
            })}
          </optgroup>)}
        </select>
        <p>{personality.summary}</p>
        <span className="new-game-tags">{[...traitTags(personality.traits), ...(sleepTag(personality.id) ? [`🌙 ${sleepTag(personality.id)}`] : [])].map((tag) => <i key={tag}>{tag}</i>)}</span>
      </div>
      <button type="button" className="new-game-dice" aria-label={`隨機挑${label}的名字、職業和性格`} title="隨機換名字、職業和性格" onClick={() => randomOne(definition.id)}>🎲</button>
    </li>
  }

  return <div className="town-modal-backdrop" onMouseDown={onClose}>
    <section ref={dialogRef} className="new-game-panel" role="dialog" aria-modal="true" aria-labelledby="new-game-title" onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onClose() } }}>
      <header>
        <img src={getTownSprite('town-home-river')} alt="" />
        <div><h2 id="new-game-title">開新遊戲</h2><small>選一個主題，安排 {allDefinitions.length} 位居民的生活。每個人的性格都會影響小鎮的結局。</small></div>
        <button type="button" className="town-modal-close" aria-label="關閉開新遊戲" onClick={onClose}>×</button>
      </header>
      <div className="setup-scroll">
      <div className="new-game-tools">
        <button type="button" className="new-game-random-all" onClick={randomAll}>🎲 全部隨機</button>
        <button type="button" onClick={resetAll}>🏡 全部恢復原本的設定</button>
        <button type="button" onClick={splitAis} title={available.length === 1 ? `只設定了 ${AI_NAMES[available[0]]}，全部分給它` : 'Claude 和 DeepSeek 各分一半，隨機決定誰用哪一家'}>🤖 重新分配 AI</button>
        <div className="new-game-length" role="radiogroup" aria-label="要玩幾天">
          <span>玩幾天</span>
          {[...GAME_LENGTHS, null].map((days) => <button key={days ?? 'endless'} type="button" role="radio" aria-checked={setup.gameDays === days} onClick={() => setSetup((current) => ({ ...current, gameDays: days }))}>{days ? `${days} 天` : '不結束'}</button>)}
        </div>
      </div>
      <nav className="setup-jump" aria-label="快速前往">
        <button type="button" onClick={() => dialogRef.current?.querySelector('.new-game-theme')?.scrollIntoView({ block: 'start' })}>遊戲主題</button>
        <button type="button" onClick={() => dialogRef.current?.querySelector('.new-game-list')?.scrollIntoView({ block: 'start' })}>居民設定 · {allDefinitions.length}</button>
      </nav>
      <div className="new-game-theme">
        <StoryPicker packId={storyId} incidents={setup.story?.incidents === true} onSelect={pickStory} onLoaded={setStoryPack}
          onIncidents={(on) => setSetup((current) => current.story ? { ...current, story: { packId: current.story.packId, ...(on ? { incidents: true } : {}) } } : current)} />
        <div className="new-game-theme-options" role="radiogroup" aria-label="這場的主題">
          <div className="new-game-theme-top">
            <h3>這場的主題</h3>
            <button type="button" role="radio" aria-checked={themeId === null && !storyId} onClick={() => pickTheme(null)}>🏡 平常的日子</button>
            <button type="button" role="radio" aria-checked={themeId === CUSTOM_THEME_ID} onClick={() => pickTheme(CUSTOM_THEME_ID)}>✨ 自己寫</button>
            <button type="button" className="new-game-theme-random" onClick={randomTheme}>🎲 隨機挑一個</button>
          </div>
          <div className="new-game-theme-tabs" role="tablist" aria-label="主題分類">
            {THEME_GROUPS.map((group) => <button key={group.label} type="button" role="tab" aria-selected={group.label === shownGroup.label} onClick={() => setThemeTab(group.label)}>
              {group.emoji} {group.label}<small>{group.ids.length}</small>{pickedGroup === group.label && <i aria-label="已選的主題在這裡" />}
            </button>)}
          </div>
          <div className="new-game-theme-grid" role="tabpanel" aria-label={shownGroup.label}>
            {shownGroup.ids.map((id) => themePreset(id)).filter((preset) => preset !== undefined).map((preset) =>
              <button key={preset.id} type="button" role="radio" aria-checked={themeId === preset.id} aria-label={`${preset.emoji} ${preset.name}`} onClick={() => pickTheme(preset.id)}>
                <span aria-hidden="true">{preset.emoji}</span>
                <strong>{preset.name}</strong>
                <small>{renameTextWith(preset.summary, setup.cast)}</small>
              </button>)}
          </div>
        </div>
        {themeId === CUSTOM_THEME_ID && <input aria-label="自己寫的主題" maxLength={CUSTOM_THEME_LIMIT} value={customText} placeholder="例如：大家都想學做菜" autoFocus onChange={(event) => typeTheme(event.target.value)} />}
        {!storyId && <p>{themePreset(themeId ?? undefined) && <strong>已選：{themePreset(themeId ?? undefined)?.emoji} {themePreset(themeId ?? undefined)?.name}　</strong>}{themeSummary}{themeId !== null && !customEmpty && <small>開場鎮長會貼出第一張公告，每位居民也會有一個相關的小目標；開著 AI 時，他們想事情、排行程、聊天都會繞著它。</small>}</p>}
      </div>
      <div className="new-game-list">
        <h3 className="setup-roster">居民設定 <span>{allDefinitions.length} 位</span></h3>
        <p>編輯姓名與職業，為每人選擇不同的性格。點 AI 標籤可切換 Claude 或 DeepSeek。</p>
        <h3>一開始就住在鎮上</h3>
        <ul>{residentDefinitions.map((definition) => row(definition, false))}</ul>
        <h3>警察、消防員與維修師</h3>
        <ul>{serviceDefinitions.map((definition) => row(definition, false))}</ul>
        <h3>之後會陸續搬來</h3>
        <ul>{newcomerDefinitions.map((definition) => row(definition, true))}</ul>
      </div>
      </div>
      <footer>
        <small>{storyId && storyPack ? `一天演一章，第 ${storyPack.chapters.length} 天晚上 10 點全劇終（不看上面選的天數）。` : setup.gameDays ? `第 ${setup.gameDays} 天晚上 10 點揭曉小鎮的結局。` : '不設結局，小鎮會一直過下去。'}開新遊戲會讓小鎮從第 1 天重新開始，居民的記憶也會清空。</small>
        <button type="button" onClick={onClose}>取消</button>
        {duplicates.length > 0 && <small className="new-game-warning" role="alert">「{duplicates.join('、')}」重複了，換個名字吧。</small>}
        <button type="button" className="new-game-start" disabled={customEmpty || duplicates.length > 0 || storyWaiting} title={storyWaiting ? '劇本包還沒讀好' : customEmpty ? '先寫好主題，或選別的' : duplicates.length ? '名字不能重複' : undefined} onClick={() => onStart(setup, storyId ? storyPack : null)}>開始新遊戲</button>
      </footer>
    </section>
  </div>
}
