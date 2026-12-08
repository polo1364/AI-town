import { describe, expect, it, vi } from 'vitest'
import { createBrowserTownApi } from './browserAi'

// 網頁版：全部在記憶體裡做，金鑰檢查和 Claude 回覆都是假的，不會呼叫真正的 API。
const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789'
const memory = () => {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value) }, items }
}
const talk = {
  speakers: [{ id: 'lin', name: '小霖', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
  place: '廣場', time: '10:00', topic: '天氣', friendship: { value: 40, label: '認識' }, recent: [], example: ['早安', '早安呀'],
}

describe('browser AI (GitHub Pages)', () => {
  it('starts without a key, and keeps a pasted key only in this browser', async () => {
    const storage = memory()
    const api = createBrowserTownApi({ storage, verify: async () => 'ok' })
    expect((await api.handle('GET', '/api/settings', undefined)).body).toMatchObject({ browser: true, configured: false, keySource: 'none' })
    expect((await api.handle('GET', '/api/talk/status', undefined)).body).toMatchObject({ enabled: false })
    expect((await api.handle('POST', '/api/settings/key', { apiKey: 'nope' })).body).toEqual({ error: 'format' })
    const saved = await api.handle('POST', '/api/settings/key', { apiKey: KEY })
    expect(saved.body).toMatchObject({ configured: true, keySource: 'browser' })
    expect(JSON.stringify(saved.body)).not.toContain(KEY)
    expect(storage.items.get('town-ai-browser')).toContain(KEY)
    // 重新整理頁面後還記得。
    expect(createBrowserTownApi({ storage }).snapshot()).toMatchObject({ keySource: 'browser' })
    expect((await api.handle('DELETE', '/api/settings/key', undefined)).body).toMatchObject({ keySource: 'none' })
    expect(storage.items.get('town-ai-browser')).not.toContain(KEY)
  })

  it('refuses a key Anthropic rejects', async () => {
    const api = createBrowserTownApi({ storage: memory(), verify: async () => 'auth' })
    expect((await api.handle('POST', '/api/settings/key', { apiKey: KEY })).body).toEqual({ error: 'auth' })
    expect(api.snapshot().configured).toBe(false)
  })

  it('talks with the chosen model, counts the spend and stops at the budget', async () => {
    const parse = vi.fn(async () => ({ stop_reason: 'end_turn', parsed_output: { lines: [{ speaker: 'A', text: '今天天氣真好呢！' }, { speaker: 'B', text: '對呀，一起去散步吧！' }] }, usage: { input_tokens: 1000, output_tokens: 400 } }))
    const api = createBrowserTownApi({ storage: memory(), verify: async () => 'ok', parse })
    expect((await api.handle('POST', '/api/talk', talk)).status).toBe(503)
    await api.handle('POST', '/api/settings/key', { apiKey: KEY })
    expect((await api.handle('POST', '/api/settings', { model: 'claude-opus-5-5', budgetUsd: 0.01 })).body).toMatchObject({ model: 'claude-opus-5-5', budgetUsd: 0.01 })
    const reply = await api.handle('POST', '/api/talk', talk)
    expect(reply).toMatchObject({ status: 200, body: { lines: [{ speakerId: 'lin' }, { speakerId: 'chen' }] } })
    expect((parse.mock.calls[0] as unknown as [{ model: string }])[0].model).toBe('claude-opus-5-5')
    expect(api.snapshot().spentUsd).toBeCloseTo(0.012)
    expect(await api.handle('POST', '/api/talk', talk)).toMatchObject({ status: 503, body: { error: 'budget' } })
    expect((await api.handle('POST', '/api/talk', { nope: true })).status).toBe(400)
    expect((await api.handle('POST', '/api/settings/usage/reset', undefined)).body).toMatchObject({ spentUsd: 0 })
  })
})
