import { z } from 'zod'

// 每對居民保留一筆摘要，不受日誌筆數或外部 AI 開關影響。
const minute = z.number().nonnegative()
const count = z.number().int().nonnegative()
const bond = z.object({
  lastAt: minute, chats: count, greetings: count, services: count, quarrels: count,
  lastChat: minute.optional(), topic: z.string().max(40).optional(),
  outing: z.object({ at: minute, action: z.string().max(40), count }).optional(),
  conflict: z.object({ at: minute, kind: z.enum(['quarrel', 'slander', 'harm']), offender: z.string().optional() }).optional(),
  reconciledAt: minute.optional(),
  help: z.object({ at: minute, helper: z.string(), thanked: z.boolean() }).optional(),
})
export type Bond = z.infer<typeof bond>
export type Relationships = Record<string, Bond>
type State = { timeMinutes: number; relationships?: Relationships }
type Person = { id: string; name: string }
export const pairKey = (a: string, b: string) => a < b ? a + ':' + b : b + ':' + a
export const bondOf = (state: State, a: string, b: string) => state.relationships?.[pairKey(a, b)]

export function readRelationships(data: unknown, residents: readonly Person[], now: number): Relationships {
  const result: Relationships = {}
  if (!data || typeof data !== 'object') return result
  for (const a of residents) for (const b of residents) {
    if (a.id >= b.id) continue
    const key = pairKey(a.id, b.id)
    const parsed = bond.safeParse((data as Record<string, unknown>)[key])
    if (!parsed.success) continue
    const m = parsed.data
    const member = (id: string) => id === a.id || id === b.id
    if (m.lastAt > now || [m.conflict?.at, m.help?.at, m.lastChat, m.reconciledAt, m.outing?.at].some(t => t !== undefined && t > m.lastAt)) continue
    if ((m.help && !member(m.help.helper)) || (m.conflict?.offender && !member(m.conflict.offender))) continue
    result[key] = m
  }
  return result
}

type Experience = 'greeting' | 'service' | 'quarrel' | 'help' | 'thanks' | 'reconcile' | 'slander' | 'harm' | 'chat' | 'outing'

/** 幫忙時第一位是施助者，傷害或造謠時第一位是起因者。 */
export function remember(state: State, a: string, b: string, event: Experience, topic?: string) {
  if (a === b) return
  const now = state.timeMinutes
  const old = bondOf(state, a, b)
  const m: Bond = old ? { ...old, lastAt: now } : { lastAt: now, chats: 0, greetings: 0, services: 0, quarrels: 0 }
  if (event === 'greeting') m.greetings++
  if (event === 'service') m.services++
  if (event === 'help') m.help = { at: now, helper: a, thanked: false }
  if (event === 'thanks' && m.help) m.help = { ...m.help, thanked: true }
  if (event === 'quarrel' || event === 'slander' || event === 'harm') {
    m.conflict = { at: now, kind: event, ...(event !== 'quarrel' && { offender: a }) }
    if (event === 'quarrel') m.quarrels++
  }
  if (event === 'reconcile') {
    delete m.conflict
    m.reconciledAt = now
  }
  if (topic && event === 'outing') {
    m.outing = { at: now, action: topic.slice(0, 40), count: (m.outing?.count ?? 0) + 1 }
  } else if (topic) {
    m.chats++
    m.lastChat = now
    m.topic = topic.slice(0, 40)
  }
  state.relationships = { ...state.relationships, [pairKey(a, b)]: m }
}

const DAY = 1440

/** 主動接近對方的意願。爭執後先冷靜，三天內逐漸恢復；受過幫助的一方會更想回訪。 */
export function approach(state: State, self: string, other: string) {
  const m = bondOf(state, self, other)
  if (!m) return 1
  const familiarity = Math.min(0.4, m.chats * 0.06 + m.services * 0.04 + m.greetings * 0.01)
  const gratitude = m.help?.helper === other ? (m.help.thanked ? 0.2 : 0.6) : 0
  const tension = m.conflict ? Math.max(0, 1 - (state.timeMinutes - m.conflict.at) / (3 * DAY)) : 0
  const hurt = m.conflict?.offender === other ? 0.9 : 0.75
  return (1 + familiarity + gratitude) * (1 - hurt * tension)
}

export function memoryLine(state: State, self: string, other: Person) {
  const m = bondOf(state, self, other.id)
  if (!m) return ''
  const day = (time: number) => '第' + (1 + Math.floor(time / DAY)) + '天'
  const parts = [`和${other.name}最近一次往來是${day(m.lastAt)}`]
  if (m.outing) parts.push(`結伴出遊${m.outing.count}次，${day(m.outing.at)}一起${m.outing.action}`)
  if (m.chats) parts.push(`聊過${m.chats}次`)
  if (m.greetings) parts.push(`打過${m.greetings}次招呼`)
  if (m.services) parts.push(`店裡往來${m.services}次`)
  if (m.quarrels) parts.push(`吵過${m.quarrels}次架`)
  if (m.help) parts.push(day(m.help.at) + (m.help.helper === self ? '我幫過對方' : '對方幫過我'))
  if (m.conflict) {
    const subject = m.conflict.offender === self ? '我' : '對方'
    const what = m.conflict.kind === 'quarrel' ? '有過爭執' : subject + (m.conflict.kind === 'slander' ? '散播過謠言' : '曾傷害另一方')
    parts.push(day(m.conflict.at) + what)
  } else if (m.reconciledAt !== undefined) parts.push(day(m.reconciledAt) + '已和好')
  if (m.topic && m.lastChat !== undefined) parts.push(day(m.lastChat) + '談話主題「' + m.topic + '」')
  return parts.join('，')
}

export function rememberedNeighbors(state: State & { residents: readonly Person[] }, self: string) {
  return state.residents.filter(other => other.id !== self && bondOf(state, self, other.id))
    .sort((a, b) => bondOf(state, self, b.id)!.lastAt - bondOf(state, self, a.id)!.lastAt)
}
