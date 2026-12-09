/**
 * 玩家（鎮長）偶爾下的指令怎麼看懂：
 * - 「去咖啡館看看」：鎮長自己去。
 * - 「小霖去咖啡館看書」「大家到噴泉集合」：鎮長請居民去做。
 * - 「跟小霖說明天來喝茶」：鎮長去找小霖，見面聊天時轉告。
 * - 「徵求新鄰居」：鎮長邀請一位新居民搬來。
 * - 其他的都是公告：鎮長走到噴泉旁的布告欄貼上，路過的人看到會傳開。
 * 全部是純函式，方便測試。
 */
import { apartmentFloors, apartmentUnits } from '../domain/townProject'
import type { MapProject } from '../domain/mapProject'
import { MAYOR_ID, newcomerOf } from '../simulation/residents'
import {
  applyResidentDecision, mayorTell, moveInResident, noticeBoardOf, queueMayorNotice, waitingNewcomers,
  type TownSimulationState,
} from '../simulation/townSimulation'
import { placeNames } from './personas'

interface Place {
  words: readonly string[]
  /** 場景 id；'home' 表示被點名的人自己的家，'outdoor' 表示戶外的小鎮。 */
  sceneId: string
  /** 想待在哪個家具旁（比對家具上的動作文字）。 */
  spot?: string
  action: string
  label: string
}

const PLACES: readonly Place[] = [
  { words: ['小麥咖啡館', '咖啡館', '咖啡廳', '咖啡店'], sceneId: 'cafe-interior', action: '喝杯咖啡', label: '小麥咖啡館' },
  { words: ['山谷雜貨鋪', '雜貨鋪', '雜貨店', '超市'], sceneId: 'market-interior', action: '採買東西', label: '山谷雜貨鋪' },
  { words: ['森林書屋', '書屋', '圖書館', '書店'], sceneId: 'library-interior', action: '看書', label: '森林書屋' },
  { words: ['花房工坊', '花房', '花店'], sceneId: 'florist-interior', action: '看花', label: '花房工坊' },
  { words: ['山坡小屋'], sceneId: 'home-hill', action: '去拜訪', label: '山坡小屋' },
  { words: ['溪畔小屋'], sceneId: 'home-river', action: '去拜訪', label: '溪畔小屋' },
  { words: ['松林小屋'], sceneId: 'home-pine', action: '去拜訪', label: '松林小屋' },
  { words: ['晨光大樓', '大樓', '大廳', '公寓'], sceneId: 'apartment-lobby', action: '在大廳坐坐', label: '晨光大樓大廳' },
  { words: ['星光大樓'], sceneId: 'apartment-b-lobby', action: '在大廳坐坐', label: '星光大樓大廳' },
  { words: ['晨光麵包坊', '麵包坊', '麵包店'], sceneId: 'bakery-interior', action: '買麵包', label: '晨光麵包坊' },
  { words: ['小鎮郵局', '郵局'], sceneId: 'post-office', action: '寄信', label: '小鎮郵局' },
  { words: ['布告欄', '公告欄', '佈告欄'], sceneId: 'outdoor', spot: '布告欄', action: '看布告欄', label: '布告欄前' },
  { words: ['噴泉', '水池'], sceneId: 'outdoor', spot: '噴泉', action: '欣賞噴泉', label: '噴泉邊' },
  { words: ['溪邊', '河邊', '溪畔', '釣魚'], sceneId: 'outdoor', spot: '釣魚', action: '在溪邊釣魚', label: '溪邊' },
  { words: ['長椅'], sceneId: 'outdoor', spot: '廣場', action: '在長椅休息', label: '廣場長椅' },
  { words: ['廣場', '市集', '街上', '外面', '小鎮'], sceneId: 'outdoor', action: '在廣場散步', label: '廣場' },
  { words: ['家'], sceneId: 'home', action: '回家休息', label: '家裡' },
  // 星光大樓的房號要說「星光 201」；只說「201」是晨光大樓。
  ...apartmentUnits.map((unit) => {
    const prefix = unit.tower === 'b' ? '星光' : ''
    const words = unit.tower === 'b' ? [`星光${unit.number}`, `星光大樓${unit.number}`] : [`${unit.number}室`, `${unit.number}號`, unit.number]
    return { words, sceneId: unit.sceneId, action: '去拜訪', label: `${prefix}${unit.number} 室` }
  }),
  ...apartmentFloors.filter(({ level, tower }) => level > 1 && tower === 'a').map((floor) => ({
    words: [`${floor.level}樓`, `${floor.level}F`, `${floor.level}f`], sceneId: floor.sceneId, action: '在走廊走走', label: `晨光大樓 ${floor.level} 樓`,
  })),
]

const EVERYONE = /^(大家|所有人|全部的人|全部人|每個人|全員|全鎮的人|居民們|各位)/
const VERB = /(去|到|回|前往|過來|來)/
const SELF = /^(鎮長|我|自己)/
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const NOTICE_PREFIX = /^(?:貼(?:一張)?公告|發(?:一則)?公告|公告|告訴大家|跟大家說|通知大家)\s*[:：，,]?\s*/
const MOVE_IN = /(搬來|搬進來|新鄰居|新居民|新住戶)/
const ACTION_LIMIT = 10

export type TownCommand =
  | { kind: 'request'; everyone: boolean; residentIds: string[]; place: Place; action: string; text: string }
  | { kind: 'move-in'; text: string }
  | { kind: 'tell'; residentId: string; message: string; text: string }
  | { kind: 'notice'; text: string; sceneId: string | null; at: number | null }

const clip = (text: string, limit: number) => [...text].slice(0, limit).join('')
const tidy = (text: string) => text.replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()

/** 在文字裡找最早出現的地點（同位置取最長的名字）。 */
function findPlace(text: string): { place: Place; index: number; word: string } | null {
  let best: { place: Place; index: number; word: string } | null = null
  for (const place of PLACES) {
    for (const word of place.words) {
      const index = text.indexOf(word)
      if (index < 0) continue
      if (!best || index < best.index || (index === best.index && word.length > best.word.length)) best = { place, index, word }
    }
  }
  return best
}

const CHINESE_DIGITS: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
function chineseNumber(text: string) {
  if (/^\d+$/.test(text)) return Number(text)
  if (text === '十') return 10
  if (text.startsWith('十')) return 10 + (CHINESE_DIGITS[text[1]] ?? 0)
  if (text.endsWith('十')) return (CHINESE_DIGITS[text[0]] ?? 0) * 10
  if (text.length === 2 && text[1] !== '十') return NaN
  if (text.length === 3 && text[1] === '十') return (CHINESE_DIGITS[text[0]] ?? 0) * 10 + (CHINESE_DIGITS[text[2]] ?? 0)
  return CHINESE_DIGITS[text] ?? NaN
}

/** 公告裡提到的時間（例如「下午三點」「15:30」「明天早上八點半」），換成模擬的絕對分鐘。 */
export function noticeTime(text: string, now: number): number | null {
  const match = text.match(/(明天|今天)?\s*(早上|上午|中午|下午|傍晚|晚上)?\s*(\d{1,2}|[一二兩三四五六七八九十]{1,3})\s*(?:點|:|：|時)\s*(半|\d{2})?/)
  if (!match) return null
  let hour = chineseNumber(match[3])
  if (!Number.isFinite(hour) || hour > 24) return null
  const part = match[2]
  if ((part === '下午' || part === '傍晚' || part === '晚上') && hour < 12) hour += 12
  if (part === '中午' && hour < 11) hour += 12
  const minute = match[4] === '半' ? 30 : match[4] ? Math.min(59, Number(match[4])) : 0
  const dayStart = Math.floor(now / 1440) * 1440 + (match[1] === '明天' ? 1440 : 0)
  return dayStart + (hour % 24) * 60 + minute
}

/** 把指令看懂。點名的居民只認現在住在小鎮的人；沒說是誰就是鎮長自己。 */
export function parseTownCommand(raw: string, residents: ReadonlyArray<{ id: string; name: string }>, now: number): TownCommand | null {
  const text = clip(tidy(raw), 40)
  if (!text) return null
  const body = text.replace(/^(請|叫|讓|麻煩|拜託)\s*/, '')
  const others = residents.filter(({ id }) => id !== MAYOR_ID)
  // 明白寫「貼公告」「告訴大家」的，一律是公告。
  const prefixed = body.match(NOTICE_PREFIX)
  if (prefixed && body.length > prefixed[0].length) return notice(body.slice(prefixed[0].length), now)
  // 「跟小霖說…」：鎮長去轉告。
  for (const target of others) {
    const name = escape(target.name)
    const tell = body.match(new RegExp(`^(?:(?:跟|和|對)${name}(?:說|講)|(?:告訴|轉告)${name}(?:說)?)\\s*[:：，,]?\\s*(.+)$`))
    const message = tell?.[1].replace(/[吧喔啦！!。]+$/, '').trim()
    if (message) return { kind: 'tell', residentId: target.id, message: clip(message, 40), text }
  }
  const everyone = EVERYONE.test(body)
  const named = [...others].sort((left, right) => right.name.length - left.name.length)
    .map((resident) => ({ resident, index: body.indexOf(resident.name) }))
    .filter(({ index }) => index >= 0)
  const verb = body.match(VERB)
  const verbIndex = verb?.index ?? -1
  // 點名的人要出現在動詞前面（「小霖去咖啡館」），後面的名字是要找的人（「去找小霖」）。
  const subjects = named.filter(({ index }) => verbIndex >= 0 && index < verbIndex)
  const self = verbIndex === 0 || (verbIndex > 0 && SELF.test(body) && !subjects.length)
  if (verb && (everyone || subjects.length || self)) {
    const rest = body.slice(verbIndex + verb[0].length)
    const home = verb[0] === '回' && /^家/.test(rest)
    const found = home ? { place: PLACES.find(({ sceneId }) => sceneId === 'home')!, index: 0, word: '家' } : findPlace(rest)
    if (found) {
      let action = rest.slice(found.index + found.word.length)
        .replace(/^(裡面|裡|那邊|那裡|旁邊|邊|前面|前)/, '')
        .replace(/^(去|來|做|一下)/, '')
        .replace(/[吧喔啦呀！!。.~～]+$/, '').trim()
      if (/^看看$/.test(action)) action = ''
      if (/^集合/.test(action) || action === '') action = /^集合/.test(action) ? `到${found.place.label}集合` : found.place.action
      const residentIds = everyone ? residents.map(({ id }) => id)
        : self ? [MAYOR_ID] : [...new Set(subjects.sort((left, right) => left.index - right.index).map(({ resident }) => resident.id))]
      return { kind: 'request', everyone, residentIds, place: found.place, action: clip(action, ACTION_LIMIT), text }
    }
  }
  if (MOVE_IN.test(body) && !named.length && !/(搬走|離開)/.test(body)) return { kind: 'move-in', text }
  return notice(body, now)
}

function notice(body: string, now: number): TownCommand {
  const place = findPlace(body)
  return { kind: 'notice', text: clip(body, 40), sceneId: place && place.place.sceneId !== 'home' ? place.place.sceneId : null, at: noticeTime(body, now) }
}

export interface CommandResult {
  state: TownSimulationState
  /** 顯示給玩家看的回覆。 */
  reply: string
  ok: boolean
  /** 可以點去看的居民。 */
  residentIds: string[]
}

/** 照指令做事（純函式）。 */
export function runTownCommand(state: TownSimulationState, project: MapProject, command: TownCommand): CommandResult {
  const fail = (reply: string): CommandResult => ({ state, reply, ok: false, residentIds: [] })
  const mayor = state.residents.find(({ id }) => id === MAYOR_ID)
  const mayorName = mayor?.name ?? '鎮長'
  if (command.kind === 'move-in') {
    const waiting = waitingNewcomers(state, project)
    if (!waiting.length) return fail('小鎮的房子都住滿了，暫時沒有人能搬來。')
    const chosen = waiting[(state.journalSeq + state.newsSeq) % waiting.length]
    const moved = moveInResident(state, project, chosen.id)
    if (!moved.resident) return fail('現在沒辦法搬進來，晚點再試試。')
    return { state: moved.state, reply: `${mayorName}寄出的邀請有回音了：${moved.resident.name}從${newcomerOf(chosen.id)?.origin ?? '外地'}搬來了！`, ok: true, residentIds: [chosen.id] }
  }
  if (command.kind === 'tell') {
    const target = state.residents.find(({ id }) => id === command.residentId)!
    if (!mayor) return fail('小鎮還沒有鎮長。')
    if (mayor.phase === 'night' || target.phase === 'night') return fail(`現在是晚上，${mayor.phase === 'night' ? mayorName : target.name}已經睡了，明天再說吧。`)
    const result = mayorTell(state, project, target.id, command.message)
    if (!result.ok) return fail('這句話沒辦法轉告，換個說法試試。')
    return { state: result.state, reply: `${mayorName}記下了，這就去找${target.name}，見面時會轉告：「${command.message}」`, ok: true, residentIds: [MAYOR_ID, target.id] }
  }
  if (command.kind === 'notice') {
    const board = noticeBoardOf(project)
    if (!board) return fail('這座小鎮還沒有布告欄。')
    const input = { text: command.text, sceneId: command.sceneId === 'outdoor' ? board.sceneId : command.sceneId, at: command.at }
    const result = queueMayorNotice(state, project, input)
    if (!result.ok) return fail('公告沒有寫好，換個說法試試。')
    const reply = result.posted
      ? (mayor ? `夜深了，${mayorName}順路把公告貼上了，明天路過的居民就會看到。` : '公告貼好了！路過布告欄的居民會看到。')
      : `${mayorName}拿著公告往噴泉旁的布告欄走去，貼好後路過的居民就會看到。`
    return { state: result.state, reply, ok: true, residentIds: mayor ? [MAYOR_ID] : [] }
  }
  const outdoorId = noticeBoardOf(project)?.sceneId ?? project.scenes.find(({ kind }) => kind === 'outdoor')?.id ?? ''
  let current = state
  const going: string[] = []
  const later: string[] = []
  const asleep: string[] = []
  const failed: string[] = []
  const answeredIds: string[] = []
  for (const residentId of command.residentIds) {
    const resident = current.residents.find(({ id }) => id === residentId)
    if (!resident) continue
    const sceneId = command.place.sceneId === 'home' ? resident.homeSceneId : command.place.sceneId === 'outdoor' ? outdoorId : command.place.sceneId
    if (!project.scenes.some(({ id }) => id === sceneId)) { failed.push(resident.name); continue }
    if (resident.phase === 'night') { asleep.push(resident.name); continue }
    const activity = sceneId === resident.homeSceneId ? 'resting' as const : 'visiting' as const
    const result = applyResidentDecision(current, project, residentId, {
      thought: residentId === MAYOR_ID ? `我決定：${command.text}` : `鎮長拜託我：${command.text}`, requestedBy: 'player',
      stop: { sceneId, activity, action: command.action, minutes: 45, spot: command.place.spot ?? null },
    })
    if (!result.stop) { failed.push(resident.name); continue }
    current = result.state
    answeredIds.push(residentId)
    const after = current.residents.find(({ id }) => id === residentId)!
    ;(after.nextUp === result.stop ? later : going).push(resident.name)
  }
  if (!answeredIds.length) {
    const reply = asleep.length ? `現在是晚上，${command.everyone ? '大家都' : `${asleep.join('、')}已經`}睡了，明天早上再說吧。`
      : '這個地方去不了，換個地方試試。'
    return fail(reply)
  }
  const indoor = command.place.sceneId !== 'home' && command.place.sceneId !== 'outdoor'
  const where = indoor && !command.action.includes('集合') ? `去${placeNames[command.place.sceneId] ?? command.place.label}` : ''
  const selfOnly = command.residentIds.length === 1 && command.residentIds[0] === MAYOR_ID
  const parts: string[] = []
  if (selfOnly) parts.push(`${mayorName}${later.length ? '把手上的事做完，就' : ''}要${where}${command.action}`)
  else {
    if (going.length) parts.push(`${list(going, command.everyone)}${command.everyone ? '都' : ''}答應了，要${where}${command.action}`)
    if (later.length) parts.push(`${list(later, command.everyone)}做完手上的事就去`)
  }
  if (asleep.length) parts.push(`${list(asleep, command.everyone)}已經睡了`)
  if (failed.length) parts.push(`${list(failed, command.everyone)}去不了`)
  return { state: current, reply: `${parts.join('，')}。`, ok: true, residentIds: answeredIds }
}

function list(names: string[], everyone: boolean) {
  if (everyone && names.length > 3) return `${names.length} 位居民`
  return names.join('、')
}
