import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { townFetch } from './townFetch'

/** 和 server/aiSettings.ts 的 snapshot() 對應。 */
export interface AiModelChoice { id: string; name: string; note: string; input: number; output: number }
export interface AiSettingsSnapshot {
  enabled: boolean
  /** 線上版：金鑰在主機上，改設定要管理密碼。 */
  hosted?: boolean
  adminAvailable?: boolean
  locked?: boolean
  configured: boolean
  keySource: 'file' | 'env' | 'login' | 'browser' | 'none'
  /** 網頁版（GitHub Pages）：金鑰存在玩家自己的瀏覽器裡。 */
  browser?: boolean
  keyPreview: string
  model: string
  models: AiModelChoice[]
  budgetUsd: number | null
  spentUsd: number
  overBudget: boolean
  usageSince: string
  usage: Array<{ model: string; name: string; input: number; output: number; requests: number; usd: number }>
  warning?: string
}

const usd = (value: number) => value === 0 ? 'US$0' : value < 0.01 ? `US$${value.toFixed(4)}` : `US$${value.toFixed(2)}`
const price = (value: number) => `$${value < 1 ? value.toFixed(2) : value}`
const tokens = (value: number) => value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}M` : value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
const dateLabel = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : `${date.getMonth() + 1}/${date.getDate()}`
}

const KEY_ERRORS: Record<string, string> = {
  format: '格式不對：Claude API 金鑰是 sk-ant- 開頭的一長串字。',
  auth: 'Anthropic 不接受這把金鑰，請確認有沒有貼完整、或金鑰已被停用。',
  origin: '只能從這台電腦上的小鎮頁面修改設定。',
  invalid: '設定的值不對，請再試一次。',
  hosted: '線上版的金鑰要在主機的環境變數 ANTHROPIC_API_KEY 設定。',
  admin: '管理密碼不對。',
  blocked: '密碼錯太多次了，請過十分鐘再試。',
}

/** 線上版的管理密碼只放在這個分頁裡，關掉分頁就忘記。 */
const ADMIN_KEY = 'town-admin-password'
const adminPassword = () => { try { return sessionStorage.getItem(ADMIN_KEY) ?? '' } catch { return '' } }
const setAdminPassword = (value: string | null) => {
  try { if (value) sessionStorage.setItem(ADMIN_KEY, value); else sessionStorage.removeItem(ADMIN_KEY) } catch { /* 不能存就每次重打 */ }
}

function keyStatus(settings: AiSettingsSnapshot) {
  if (!settings.enabled) return '伺服器以 TOWN_AI=off 啟動，AI 已整個關閉。'
  if (settings.browser && !settings.configured) return '還沒貼金鑰：居民先用內建台詞與固定作息。貼上自己的金鑰就能讓居民用 AI。'
  if (settings.hosted) return settings.configured ? '主機已經設定好金鑰，居民會用 AI 思考與聊天。' : '主機還沒設定金鑰：居民先用內建台詞與固定作息。'
  if (settings.keySource === 'browser') return `金鑰存在這個瀏覽器裡 ${settings.keyPreview}`
  if (settings.keySource === 'file') return `已設定金鑰 ${settings.keyPreview}`
  if (settings.keySource === 'env') return `使用系統環境變數的金鑰 ${settings.keyPreview}`
  if (settings.keySource === 'login') return '使用 ant 登入的帳號（沒有另外貼金鑰）'
  return '尚未設定：居民先用內建台詞與固定作息。'
}

async function request(path: string, init?: { method: string; body?: unknown }, password = adminPassword()) {
  const headers: Record<string, string> = {}
  if (init?.body !== undefined) headers['Content-Type'] = 'application/json'
  if (password) headers['X-Town-Admin'] = password
  const response = await townFetch(path, {
    method: init?.method ?? 'GET',
    headers,
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const body = await response.json().catch(() => null) as (AiSettingsSnapshot & { error?: string }) | null
  if (!response.ok || !body) throw new Error(body?.error ?? (response.status === 404 ? 'missing' : 'error'))
  return body
}

/** 右上角「AI 設定」：貼金鑰、選模型、看花費與設上限。金鑰只送到本機伺服器，存在 .env.local。 */
export function AiSettingsPanel({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [settings, setSettings] = useState<AiSettingsSnapshot | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [budgetInput, setBudgetInput] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [passwordInput, setPasswordInput] = useState('')

  const apply = useCallback((next: AiSettingsSnapshot, syncBudget = false) => {
    setSettings(next)
    if (syncBudget) setBudgetInput(next.budgetUsd === null ? '' : String(next.budgetUsd))
  }, [])

  useEffect(() => {
    let alive = true
    const load = (first: boolean) => request('/api/settings')
      .then((next) => { if (alive) { apply(next, first); setLoadError(null) } })
      .catch((error: Error) => {
        if (!alive) return
        // 記住的管理密碼失效了（例如主機換了密碼）：忘掉它，改用訪客身分重讀。
        if (error.message === 'admin' && adminPassword()) { setAdminPassword(null); void load(first); return }
        if (first) setLoadError(error.message)
      })
    void load(true)
    // 面板開著時，花費每幾秒更新一次。
    const timer = window.setInterval(() => void load(false), 5000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [apply])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const run = async (label: string, action: () => Promise<AiSettingsSnapshot>, done: (next: AiSettingsSnapshot) => string, syncBudget = false) => {
    setBusy(label); setMessage(null)
    try {
      const next = await action()
      apply(next, syncBudget)
      setMessage({ tone: 'ok', text: done(next) })
      onChanged()
    } catch (error) {
      setMessage({ tone: 'error', text: KEY_ERRORS[(error as Error).message] ?? '連不上本機伺服器，請確認小鎮是用 npm run dev 開的。' })
    } finally {
      setBusy(null)
    }
  }

  const saveKey = (event: FormEvent) => {
    event.preventDefault()
    const apiKey = keyInput.trim()
    if (!apiKey) return
    void run('key', () => request('/api/settings/key', { method: 'POST', body: { apiKey } }), (next) => {
      setKeyInput('')
      return next.warning === 'network' ? '金鑰已存好，但現在連不上 Anthropic 檢查；連上後居民就會開始用 AI。' : '金鑰可以用，已存好。居民會開始用 AI 思考與聊天。'
    })
  }

  const clearKey = () => {
    if (!confirmClear) { setConfirmClear(true); return }
    setConfirmClear(false)
    void run('clear', () => request('/api/settings/key', { method: 'DELETE' }), (next) => next.browser ? '已從這個瀏覽器移除金鑰。' : '已從 .env.local 移除金鑰。')
  }

  const chooseModel = (model: string) => {
    if (!settings || model === settings.model) return
    void run('model', () => request('/api/settings', { method: 'POST', body: { model } }), (next) => `之後改用 ${next.models.find(({ id }) => id === next.model)?.name ?? next.model}。`)
  }

  const saveBudget = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = budgetInput.trim()
    const budgetUsd = trimmed === '' ? null : Number(trimmed)
    if (budgetUsd !== null && (!Number.isFinite(budgetUsd) || budgetUsd < 0)) { setMessage({ tone: 'error', text: '上限請填正的金額，或留空表示不設上限。' }); return }
    void run('budget', () => request('/api/settings', { method: 'POST', body: { budgetUsd: budgetUsd === 0 ? null : budgetUsd } }), (next) => next.budgetUsd === null ? '已取消花費上限。' : `花到 ${usd(next.budgetUsd)} 就會自動停用 AI。`, true)
  }

  const unlock = (event: FormEvent) => {
    event.preventDefault()
    const password = passwordInput
    if (!password) return
    setPasswordInput('')
    void run('unlock', async () => {
      const next = await request('/api/settings', undefined, password)
      setAdminPassword(password)
      return next
    }, () => '已解鎖，可以修改模型與花費上限。', true)
  }

  const lock = () => {
    setAdminPassword(null)
    void run('lock', () => request('/api/settings', undefined, ''), () => '已鎖上。', true)
  }

  const resetUsage = () => void run('reset', () => request('/api/settings/usage/reset', { method: 'POST' }), () => '花費統計已歸零，從現在重新計算。')

  return <section className="ai-settings" role="dialog" aria-label="AI 設定">
    <header><strong>AI 設定</strong><small>Claude API 金鑰、模型與花費</small><button type="button" className="ai-settings-close" onClick={onClose} aria-label="關閉 AI 設定">×</button></header>
    {loadError && <p className="ai-settings-note" role="alert">{loadError === 'missing' ? '這個版本沒有本機伺服器（例如打包後的靜態網頁），無法在這裡設定 AI。請用 npm run dev 開啟小鎮。' : '讀不到設定，請確認本機伺服器還開著。'}</p>}
    {!settings && !loadError && <p className="ai-settings-note">讀取中…</p>}
    {settings && <>
      <div className="ai-settings-block">
        <h3>金鑰</h3>
        <p className="ai-settings-status" data-configured={settings.configured && settings.enabled}>{keyStatus(settings)}</p>
        {!settings.hosted && <><form onSubmit={saveKey}>
          <label htmlFor="ai-settings-key">{settings.keySource === 'file' || settings.keySource === 'browser' ? '換一把金鑰' : '貼上 Claude API 金鑰'}</label>
          <div className="ai-settings-row">
            <input id="ai-settings-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={keyInput} onChange={(event) => setKeyInput(event.target.value)} />
            <button type="submit" disabled={!keyInput.trim() || busy !== null}>{busy === 'key' ? '測試中…' : '儲存並測試'}</button>
          </div>
        </form>
        <small className="ai-settings-hint">{settings.browser
          ? '金鑰只存在你這台裝置的瀏覽器裡，由瀏覽器直接連到 Anthropic；別人打開這個網址看不到你的金鑰，也不會花到你的額度。建議用專門給小鎮、在 Console 設好花費上限的金鑰。'
          : '金鑰只會送到這台電腦上的小鎮伺服器，存在專案的 .env.local（不會被 commit），網頁上只顯示頭尾幾個字。'}</small></>}
        {(settings.keySource === 'file' || settings.keySource === 'browser') && <button type="button" className="ai-settings-link" onClick={clearKey} onBlur={() => setConfirmClear(false)} disabled={busy !== null}>{confirmClear ? '再按一次確定清除' : '清除金鑰'}</button>}
      </div>

      {settings.hosted && <div className="ai-settings-block">
        <h3>管理</h3>
        {!settings.locked
          ? <><p className="ai-settings-note">已用管理密碼解鎖，可以修改模型與花費上限。</p><button type="button" className="ai-settings-link" onClick={lock} disabled={busy !== null}>鎖上</button></>
          : settings.adminAvailable
            ? <form onSubmit={unlock}>
              <label htmlFor="ai-settings-admin">大家都能看；要修改請輸入管理密碼</label>
              <div className="ai-settings-row">
                <input id="ai-settings-admin" type="password" autoComplete="current-password" value={passwordInput} onChange={(event) => setPasswordInput(event.target.value)} />
                <button type="submit" disabled={!passwordInput || busy !== null}>{busy === 'unlock' ? '確認中…' : '解鎖'}</button>
              </div>
            </form>
            : <p className="ai-settings-note">主機沒有設定管理密碼（TOWN_ADMIN_PASSWORD），設定只能看、不能改。</p>}
      </div>}

      <div className="ai-settings-block">
        <h3>模型</h3>
        <div className="ai-settings-models" role="radiogroup" aria-label="選擇模型">
          {settings.models.map((model) => <label key={model.id} data-selected={model.id === settings.model}>
            <input type="radio" name="ai-model" value={model.id} checked={model.id === settings.model} disabled={busy !== null || settings.locked === true} onChange={() => chooseModel(model.id)} />
            <span><strong>{model.name}</strong><small>{model.note}</small></span>
            <em>{price(model.input)} / {price(model.output)}</em>
          </label>)}
        </div>
        <small className="ai-settings-hint">價格是每百萬 token 的美金（輸入／輸出）。小鎮一次對話或思考大約用掉一兩千 token。</small>
      </div>

      <div className="ai-settings-block">
        <h3>花費</h3>
        <p className="ai-settings-spent"><span>{dateLabel(settings.usageSince)} 起估計花了</span><strong data-testid="ai-spent">{usd(settings.spentUsd)}</strong>{settings.budgetUsd !== null && <small>／上限 {usd(settings.budgetUsd)}</small>}</p>
        {settings.budgetUsd !== null && <div className="ai-settings-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, settings.spentUsd / settings.budgetUsd * 100)}%` }} data-over={settings.overBudget} /></div>}
        {settings.overBudget && <p className="ai-settings-warning" role="status">已經花到上限，AI 先停用了：居民改用內建台詞。提高上限或歸零後就會恢復。</p>}
        {settings.usage.length > 0 && <ul className="ai-settings-usage">{settings.usage.map((row) => <li key={row.model}><span>{row.name}</span><small>{row.requests} 次 · 輸入 {tokens(row.input)} · 輸出 {tokens(row.output)}</small><em>{usd(row.usd)}</em></li>)}</ul>}
        {!settings.locked && <><form onSubmit={saveBudget}>
          <label htmlFor="ai-settings-budget">花費上限（美金，留空＝不設）</label>
          <div className="ai-settings-row">
            <input id="ai-settings-budget" type="number" inputMode="decimal" min="0" step="0.5" placeholder="例如 5" value={budgetInput} onChange={(event) => setBudgetInput(event.target.value)} />
            <button type="submit" disabled={busy !== null}>{busy === 'budget' ? '儲存中…' : '設定上限'}</button>
          </div>
        </form>
        <button type="button" className="ai-settings-link" onClick={resetUsage} disabled={busy !== null}>花費統計歸零</button></>}
        <small className="ai-settings-hint">這是小鎮依每次回應的 token 用量和官方定價自己算的估計值。帳戶實際剩多少額度，一般金鑰查不到，請到 <a href="https://console.anthropic.com/settings/billing" target="_blank" rel="noreferrer">Anthropic Console 的 Billing</a> 查看。</small>
      </div>
      {message && <p className={`ai-settings-message ai-settings-message-${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
    </>}
  </section>
}
