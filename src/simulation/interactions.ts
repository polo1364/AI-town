import type { HalfGridPoint, MapObject } from '../domain/mapProject'
import { apartmentFloors, apartmentUnits } from '../domain/townProject'
import { newsKnownBy, shareNews, type NewsItem } from './news'
import { newcomerOf, type ResidentActivity, type ResidentDefinition, type ResidentRole, type RoutineStop } from './residents'

/**
 * 居民之間的隨機互動：偶遇閒聊、店內招呼、路過打招呼、臨時起意的拜訪，以及隨互動累積的友好度。
 * 隨機數由模擬狀態裡的種子推進，同一個種子與同樣的時間步數一定得到同樣結果。
 */

type Facing = NonNullable<MapObject['interaction']>['facing']

export interface Speech { text: string; from: number; until: number }

export interface ResidentInteraction {
  kind: 'chat'
  partnerId: string
  topic: string
  startedAt: number
  until: number
  resume: { activity: ResidentActivity; currentAction: string }
  /** 這段聊天裡傳出去的消息。 */
  newsId?: number
}

export interface ImpulseStop extends RoutineStop {
  /** 想去找的朋友；到了以後即使對方在工作也會停下來聊幾句。 */
  friendId?: string
}

export interface JournalEntry { seq: number; time: number; residentIds: string[]; text: string }

export interface SocialResident {
  id: string
  name: string
  role: ResidentRole
  homeSceneId: string
  sceneId: string
  position: HalfGridPoint
  activity: ResidentActivity
  currentAction: string
  facing: Facing
  phase: 'day' | 'night'
  activityUntil: number
  movementCredit: number
  interaction: ResidentInteraction | null
  speech: Speech | null
  impulse: ImpulseStop | null
  socialCooldownUntil: number
  /** 這一站特地想碰到的居民。 */
  seekingId?: string | null
}

export interface SocialState {
  timeMinutes: number
  rngState: number
  friendships: Record<string, number>
  pairCooldowns: Record<string, number>
  journal: JournalEntry[]
  journalSeq: number
  news: NewsItem[]
  newsSeq: number
}

export const DEFAULT_SEED = 20261204
const JOURNAL_LIMIT = 30
const RESIDENT_COOLDOWN = 25
const CHAT_COOLDOWN = 150
const SERVICE_COOLDOWN = 180
const GREETING_COOLDOWN = 90
const IMPULSE_CHANCE = 0.3

/** mulberry32：回傳 [0, 1) 的亂數並推進種子。 */
export function random(state: SocialState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0
  let t = state.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const pick = <T>(state: SocialState, items: readonly T[]): T => items[Math.floor(random(state) * items.length) % items.length]

export const pairKey = (left: string, right: string) => left < right ? `${left}:${right}` : `${right}:${left}`

export function friendshipOf(state: Pick<SocialState, 'friendships'>, left: string, right: string): number {
  return state.friendships[pairKey(left, right)] ?? 20
}

/** 同住一個屋簷下的人起點比較熟；幾組興趣相近的居民也比較常往來。 */
export function initialFriendships(definitions: readonly ResidentDefinition[]): Record<string, number> {
  const affinities: Record<string, number> = { [pairKey('yu', 'mu')]: 40, [pairKey('lin', 'xia')]: 38, [pairKey('an', 'lin')]: 32, [pairKey('chen', 'yu')]: 30 }
  const result: Record<string, number> = {}
  for (let i = 0; i < definitions.length; i += 1) {
    for (let j = i + 1; j < definitions.length; j += 1) {
      const key = pairKey(definitions[i].id, definitions[j].id)
      const housemates = definitions[i].homeSceneId === definitions[j].homeSceneId
      result[key] = Math.max(housemates ? 45 : 20, affinities[key] ?? 0)
    }
  }
  return result
}

export function friendshipLabel(value: number): string {
  if (value >= 80) return '摯友'
  if (value >= 60) return '好朋友'
  if (value >= 40) return '熟識'
  return '點頭之交'
}

const workplaces: Partial<Record<ResidentRole, string>> = {
  coffee: 'cafe-interior', florist: 'florist-interior', market: 'market-interior', librarian: 'library-interior',
  baker: 'cafe-interior', caretaker: 'apartment-lobby', postal: 'apartment-lobby',
}

const sceneActions: Record<string, readonly string[]> = {
  'cafe-interior': ['喝', '咖啡'], 'market-interior': ['採買', '貨架'], 'library-interior': ['閱讀'],
  'florist-interior': ['花'], 'home-hill': ['休息'], 'home-river': ['休息'], 'town-square': ['欣賞', '休息'],
  'home-pine': ['休息'], 'apartment-lobby': ['休息'],
  ...Object.fromEntries(apartmentUnits.map(({ sceneId }) => [sceneId, ['休息']])),
}

interface Topic { label: string; lines: [string, string]; speaker?: ResidentRole }

const roleTopics: Topic[] = [
  { speaker: 'coffee', label: '聊新的咖啡豆', lines: ['這週的豆子帶點莓果香。', '聽起來很適合配甜點！'] },
  { speaker: 'coffee', label: '聊拉花', lines: ['我最近在練葉子拉花。', '下次點拿鐵要看你的成果！'] },
  { speaker: 'florist', label: '聊院子裡的花', lines: ['院子裡的繡球開了。', '真的嗎？改天想去看看！'] },
  { speaker: 'florist', label: '聊季節的花', lines: ['再過幾週鬱金香就要開了。', '到時候想買一束放餐桌。'] },
  { speaker: 'market', label: '聊今天進的貨', lines: ['今天的番茄特別新鮮。', '那我晚點去買一些。'] },
  { speaker: 'market', label: '聊市集的新攤位', lines: ['廣場下週要多兩個攤位。', '好期待，會賣什麼呢？'] },
  { speaker: 'librarian', label: '聊最近讀的書', lines: ['最近讀了一本關於森林的書。', '好像很有趣，借我看看好嗎？'] },
  { speaker: 'librarian', label: '聊書屋的新書', lines: ['書屋剛到一批旅行散文。', '我正想找本書帶去河邊讀。'] },
  { speaker: 'artist', label: '聊新的畫作', lines: ['我想把廣場的噴泉畫下來。', '畫好了一定要給我看喔！'] },
  { speaker: 'artist', label: '聊光影', lines: ['陽光照在屋頂上的顏色好漂亮。', '你一說，我也想抬頭看看。'] },
  { speaker: 'resident', label: '分享料理心得', lines: ['昨天試做了南瓜湯。', '聽起來好好喝，教我做吧！'] },
  { speaker: 'resident', label: '聊散步路線', lines: ['沿著溪邊走到橋那裡最舒服。', '明天早上我也去走走。'] },
  { speaker: 'baker', label: '聊剛出爐的麵包', lines: ['明天想試試加了核桃的鄉村麵包。', '出爐的時候一定要叫我！'] },
  { speaker: 'baker', label: '聊港町的早晨', lines: ['以前在港町，天沒亮就聞到海和麵包的味道。', '聽起來好讓人嚮往。'] },
  { speaker: 'postal', label: '聊送信的路線', lines: ['過了橋那一區的門牌我都背起來了。', '好厲害，我到現在還會迷路。'] },
  { speaker: 'postal', label: '聊山城的雪', lines: ['山城這時候已經下雪了吧。', '這裡冬天比較溫和喔。'] },
  { speaker: 'caretaker', label: '聊修東西', lines: ['大樓三樓的窗戶我昨天修好了。', '有你在真讓人安心。'] },
  { speaker: 'caretaker', label: '聊木頭', lines: ['松木香氣好，拿來做書架最適合。', '那我也想訂一個！'] },
  { speaker: 'teacher', label: '聊一首詩', lines: ['今天讀到一首寫溪水的詩，很適合這裡。', '念給我聽好不好？'] },
  { speaker: 'teacher', label: '聊以前的學生', lines: ['我以前的學生，現在也在當老師呢。', '一定是被你影響的吧！'] },
  { speaker: 'musician', label: '聊新寫的歌', lines: ['我寫了一首關於噴泉的歌。', '晚上可以唱給大家聽嗎？'] },
  { speaker: 'musician', label: '聊海島的音樂', lines: ['島上的歌都跟著浪的節奏。', '難怪你的歌聽起來好輕快。'] },
  { speaker: 'fisher', label: '聊今天的漁獲', lines: ['今天在溪邊釣到兩條大魚。', '晚餐有口福了！'] },
  { speaker: 'fisher', label: '聊看天氣', lines: ['雲往西走，明天大概會下雨。', '那我得記得帶傘。'] },
]

function timeTopics(hour: number): Topic[] {
  if (hour < 11) return [{ label: '聊早晨的天氣', lines: ['早安！今天的陽光真舒服。', '早安～很適合出門走走。'] }]
  if (hour < 14) return [{ label: '聊午餐吃什麼', lines: ['中午想吃點什麼呢？', '聽說咖啡館的鹹派很好吃。'] }]
  if (hour < 18) return [{ label: '聊下午的安排', lines: ['下午有什麼計畫嗎？', '想去廣場坐一下，曬曬太陽。'] }]
  return [{ label: '聊晚餐要煮什麼', lines: ['今晚打算煮什麼？', '大概煮一鍋蔬菜湯吧。'] }]
}

/** 依時段、地點、職業與交情挑一個話題；回傳的 first 是先開口的人。 */
export function chooseTopic(state: SocialState, a: SocialResident, b: SocialResident): { topic: Topic; first: SocialResident; second: SocialResident } {
  const hour = Math.floor(state.timeMinutes / 60) % 24
  const options: Array<{ topic: Topic; first: SocialResident; second: SocialResident }> = []
  const add = (topic: Topic, first = a, second = b) => options.push({ topic, first, second })
  for (const topic of timeTopics(hour)) add(topic)
  add({ label: '交換小鎮近況', lines: ['最近小鎮好熱鬧呢。', '對呀，大家都忙著自己的事。'] })
  for (const topic of roleTopics) {
    if (topic.speaker === a.role) add(topic, a, b)
    else if (topic.speaker === b.role) add(topic, b, a)
  }
  if (a.sceneId === 'town-square') add({ label: '在噴泉旁閒聊', lines: ['噴泉的水聲好療癒。', '每次經過都想坐一下。'] })
  if (a.sceneId === a.homeSceneId && a.homeSceneId === b.homeSceneId && hour >= 16) {
    add({ label: '一起準備晚餐', lines: ['要不要一起煮晚餐？', '好啊，我來切菜！'] })
  }
  if (friendshipOf(state, a.id, b.id) >= 70) add({ label: '聊起往事', lines: ['還記得去年的夏日祭嗎？', '當然！那天的煙火好漂亮。'] })
  return pick(state, options)
}

const serviceLines: Record<string, { label: string; lines: [string, string] }[]> = {
  'cafe-interior': [
    { label: '點了一杯咖啡', lines: ['歡迎光臨，今天想喝點什麼？', '一杯熱拿鐵，謝謝！'] },
    { label: '買了剛出爐的可頌', lines: ['今天有剛出爐的可頌喔。', '聞起來好香，來一個！'] },
  ],
  'market-interior': [
    { label: '買了新鮮蔬菜', lines: ['需要幫忙找什麼嗎？', '我想買些新鮮蔬菜。'] },
    { label: '帶了兩顆蘋果', lines: ['蘋果今天特價喔！', '那我帶兩顆回家。'] },
  ],
  'library-interior': [
    { label: '借了一本新書', lines: ['這本新書剛整理好，推薦給你。', '謝謝，我來翻翻看。'] },
    { label: '還了上次借的書', lines: ['上次那本讀得怎麼樣？', '很好看，結局讓我想了好久。'] },
  ],
  'florist-interior': [
    { label: '挑了一束花', lines: ['這束花今天早上剛剪的。', '好香！幫我包起來吧。'] },
    { label: '買了一盆香草', lines: ['想放窗邊的話，迷迭香很好照顧。', '那就帶一盆回家吧。'] },
  ],
  'apartment-lobby': [
    { label: '領了一個包裹', lines: ['你的包裹到了，在這裡簽個名。', '謝謝！正等著它呢。'] },
    { label: '請人修東西', lines: ['需要幫忙嗎？東西壞了儘管說。', '門把有點鬆，可以幫我看看嗎？'] },
  ],
}

const sceneNames: Record<string, string> = {
  'cafe-interior': '小麥咖啡館', 'market-interior': '山谷雜貨鋪', 'library-interior': '森林書屋',
  'florist-interior': '花房工坊', 'home-hill': '山坡小屋', 'home-river': '溪畔小屋', 'town-square': '廣場',
  'home-pine': '松林小屋', 'apartment-lobby': '晨光大樓大廳',
  ...Object.fromEntries(apartmentFloors.filter(({ level }) => level > 1).map(({ sceneId, level }) => [sceneId, `晨光大樓 ${level} 樓走廊`])),
  ...Object.fromEntries(apartmentUnits.map(({ sceneId, name }) => [sceneId, name])),
}

/** 還沒認識（友好度不到 3）的兩人裡，有一位是新搬來的：先自我介紹。 */
function introduction(state: SocialState, a: SocialResident, b: SocialResident) {
  if (friendshipOf(state, a.id, b.id) >= 3) return null
  const newcomer = newcomerOf(a.id) ? a : newcomerOf(b.id) ? b : null
  if (!newcomer) return null
  const other = newcomer === a ? b : a
  const reply = newcomerOf(other.id) ? '我也是剛搬來的，以後一起熟悉這裡吧！' : '歡迎搬來晨光小鎮！有空常來走走。'
  return { topic: { label: '第一次見面，互相自我介紹', lines: [newcomerOf(newcomer.id)!.hello, reply] as [string, string] }, first: newcomer, second: other }
}

function facingToward(from: HalfGridPoint, to: HalfGridPoint, fallback: Facing): Facing {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dx === 0 && dy === 0) return fallback
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down')
}

export function logJournal(state: SocialState, residentIds: string[], text: string) {
  state.journalSeq += 1
  state.journal = [{ seq: state.journalSeq, time: state.timeMinutes, residentIds, text }, ...state.journal].slice(0, JOURNAL_LIMIT)
}

function befriend(state: SocialState, left: string, right: string, amount: number) {
  const key = pairKey(left, right)
  state.friendships = { ...state.friendships, [key]: Math.min(100, friendshipOf(state, left, right) + amount) }
}

const sleeping = (resident: SocialResident) => resident.phase === 'night' && resident.activity === 'resting'
const available = (resident: SocialResident, now: number) => !resident.interaction && now >= resident.socialCooldownUntil && !sleeping(resident)
const distance = (a: HalfGridPoint, b: HalfGridPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const workingAtShop = (resident: SocialResident) => resident.activity === 'working' && workplaces[resident.role] === resident.sceneId

function startChat(state: SocialState, a: SocialResident, b: SocialResident, now: number) {
  const intro = introduction(state, a, b)
  let { topic, first, second } = intro ?? chooseTopic(state, a, b)
  // 有對方還不知道的消息，就先講消息；第一次見面則自我介紹時順便說。
  let teller = a
  let told = shareNews(state, a.id, b.id)
  if (!told) { teller = b; told = shareNews(state, b.id, a.id) }
  if (told) {
    first = teller
    second = teller === a ? b : a
    topic = intro
      ? { label: intro.topic.label, lines: [`初次見面！對了，你聽說了嗎？${told.text}`, '謝謝你告訴我，以後請多指教！'] }
      : { label: '聊到最近的消息', lines: [`你聽說了嗎？${told.text}`, told.sceneId || told.at !== null ? '真的嗎？我也想去看看！' : '真的嗎？好有趣！'] }
  }
  const duration = 8 + Math.floor(random(state) * 7)
  const half = duration / 2
  for (const [self, partner] of [[a, b], [b, a]] as const) {
    self.interaction = {
      kind: 'chat', partnerId: partner.id, topic: topic.label, startedAt: now, until: now + duration,
      resume: { activity: self.activity, currentAction: self.currentAction },
      ...(told ? { newsId: told.id } : {}),
    }
    self.activity = 'chatting'
    self.currentAction = `和${partner.name}${topic.label}`
    self.facing = facingToward(self.position, partner.position, self.facing)
    self.movementCredit = 0
  }
  first.speech = { text: topic.lines[0], from: now, until: now + half }
  second.speech = { text: topic.lines[1], from: now + half, until: now + duration }
  befriend(state, a.id, b.id, 3 + Math.floor(random(state) * 4))
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(a.id, b.id)]: now + CHAT_COOLDOWN }
  if (told) logJournal(state, [first.id, second.id], `${first.name}告訴${second.name}：「${told.text}」`)
  else logJournal(state, [first.id, second.id], `${first.name}和${second.name}${topic.label}：「${topic.lines[0]}」`)
}

function startService(state: SocialState, worker: SocialResident, customer: SocialResident, now: number) {
  const exchange = pick(state, serviceLines[worker.sceneId] ?? [])
  if (!exchange) return
  worker.speech = { text: exchange.lines[0], from: now, until: now + 4 }
  customer.speech = { text: exchange.lines[1], from: now + 4, until: now + 8 }
  befriend(state, worker.id, customer.id, 2)
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(worker.id, customer.id)]: now + SERVICE_COOLDOWN }
  logJournal(state, [customer.id, worker.id], `${customer.name}在${sceneNames[worker.sceneId] ?? '店裡'}${exchange.label}，${worker.name}：「${exchange.lines[0]}」`)
}

function startGreeting(state: SocialState, a: SocialResident, b: SocialResident, now: number) {
  const hour = Math.floor(now / 60) % 24
  const hello = hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安'
  a.speech = { text: `${hello}，${b.name}！`, from: now, until: now + 2 }
  b.speech = { text: pick(state, ['你好呀～', '嗨！今天也加油！', '要去哪裡呀？']), from: now + 1, until: now + 3 }
  befriend(state, a.id, b.id, 1)
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(a.id, b.id)]: now + GREETING_COOLDOWN }
  logJournal(state, [a.id, b.id], `${a.name}路過時向${b.name}打招呼`)
}

/** 聊完後回到原本在做的事；原本的定點活動順延聊天花掉的時間。 */
export function finishInteractions(residents: SocialResident[], now: number) {
  for (const resident of residents) {
    const interaction = resident.interaction
    if (!interaction || now < interaction.until) continue
    resident.activity = interaction.resume.activity
    resident.currentAction = interaction.resume.currentAction
    if (resident.activity === 'working' || resident.activity === 'resting' || resident.activity === 'visiting') {
      resident.activityUntil += interaction.until - interaction.startedAt
    }
    resident.movementCredit = 0
    resident.interaction = null
    resident.socialCooldownUntil = now + RESIDENT_COOLDOWN
  }
}

/** 每個時間步檢查同場景的居民兩兩之間是否發生互動。 */
export function startInteractions(state: SocialState, residents: SocialResident[], now: number, outdoorId: string) {
  const busy = new Set<string>()
  for (let i = 0; i < residents.length; i += 1) {
    for (let j = i + 1; j < residents.length; j += 1) {
      const a = residents[i]
      const b = residents[j]
      if (busy.has(a.id) || busy.has(b.id) || a.sceneId !== b.sceneId) continue
      if (!available(a, now) || !available(b, now)) continue
      if ((state.pairCooldowns[pairKey(a.id, b.id)] ?? -Infinity) > now) continue
      const gap = distance(a.position, b.position)
      const friendship = friendshipOf(state, a.id, b.id)
      const visitingFriend = (visitor: SocialResident, host: SocialResident) => (visitor.seekingId ?? visitor.impulse?.friendId) === host.id && visitor.activity === 'visiting'
      const seeking = a.seekingId === b.id || b.seekingId === a.id
      const worker = workingAtShop(a) ? a : workingAtShop(b) ? b : null
      const customer = worker === a ? b : worker === b ? a : null
      if (worker && customer && visitingFriend(customer, worker)) {
        if (random(state) < 0.5) { startChat(state, customer, worker, now); busy.add(a.id).add(b.id) }
        continue
      }
      if (worker && customer && customer.activity === 'visiting') {
        if (random(state) < 0.35) { startService(state, worker, customer, now); busy.add(a.id).add(b.id) }
        continue
      }
      if (a.activity === 'working' || b.activity === 'working') continue
      const passing = a.activity === 'walking' || b.activity === 'walking'
      const reach = passing ? (seeking ? 4 : 2) : a.sceneId === 'town-square' ? (seeking ? 12 : 6) : 10
      if (gap > reach) continue
      const roll = random(state)
      // 特地來找對方的話，碰面時多半會停下來聊。
      const chatChance = seeking ? 0.3 : (passing ? 0.05 : 0.02) * (0.5 + friendship / 100)
      if (roll < chatChance) { startChat(state, a, b, now); busy.add(a.id).add(b.id) }
      else if (passing && a.sceneId === outdoorId && roll < chatChance + 0.08) { startGreeting(state, a, b, now); busy.add(a.id).add(b.id) }
    }
  }
}

/** 完成一個行程後，有機會臨時起意：去找朋友、到廣場散步，或買杯外帶咖啡。 */
export function rollImpulse(state: SocialState, resident: SocialResident, residents: readonly SocialResident[], sceneIds: ReadonlySet<string>, outdoorId: string): ImpulseStop | null {
  if (resident.phase !== 'day') return null
  // 聽說有新鄰居搬來、還沒見過面：有一半的機會特地去打招呼。
  const newcomer = newsKnownBy(state, resident.id, state.timeMinutes)
    .map(({ aboutId }) => aboutId && aboutId !== resident.id ? residents.find(({ id }) => id === aboutId) : undefined)
    .find((other) => other && friendshipOf(state, resident.id, other.id) < 3 && other.activity !== 'walking' && sceneIds.has(other.sceneId))
  if (newcomer && random(state) < 0.5) {
    const duration = 20 + Math.floor(random(state) * 10)
    logJournal(state, [resident.id, newcomer.id], `${resident.name}聽說${newcomer.name}剛搬來，想去${sceneNames[newcomer.sceneId] ?? '那裡'}打個招呼`)
    return { sceneId: newcomer.sceneId, activity: 'visiting', action: `去跟新鄰居${newcomer.name}打招呼`, preferredActions: sceneActions[newcomer.sceneId] ?? ['休息'], durationMinutes: duration, friendId: newcomer.id }
  }
  if (random(state) >= IMPULSE_CHANCE) return null
  const friends = residents
    .filter((other) => other.id !== resident.id && other.sceneId !== resident.sceneId && other.sceneId !== outdoorId
      && (other.activity === 'working' || other.activity === 'visiting') && sceneIds.has(other.sceneId)
      && friendshipOf(state, resident.id, other.id) >= 30)
  const duration = 18 + Math.floor(random(state) * 15)
  if (friends.length && random(state) < 0.5) {
    const total = friends.reduce((sum, friend) => sum + friendshipOf(state, resident.id, friend.id), 0)
    let roll = random(state) * total
    const friend = friends.find((candidate) => (roll -= friendshipOf(state, resident.id, candidate.id)) < 0) ?? friends[0]
    logJournal(state, [resident.id, friend.id], `${resident.name}突然想去${sceneNames[friend.sceneId] ?? '那裡'}找${friend.name}`)
    return { sceneId: friend.sceneId, activity: 'visiting', action: `去找${friend.name}`, preferredActions: sceneActions[friend.sceneId] ?? ['休息'], durationMinutes: duration, friendId: friend.id }
  }
  const options: ImpulseStop[] = [{ sceneId: outdoorId, activity: 'visiting', action: '在廣場散步', preferredActions: sceneActions['town-square'], durationMinutes: duration }]
  if (resident.role !== 'coffee' && sceneIds.has('cafe-interior')) {
    options.push({ sceneId: 'cafe-interior', activity: 'visiting', action: '買杯外帶咖啡', preferredActions: sceneActions['cafe-interior'], durationMinutes: duration })
  }
  if (resident.role !== 'florist' && sceneIds.has('florist-interior')) {
    options.push({ sceneId: 'florist-interior', activity: 'visiting', action: '順路看看花', preferredActions: sceneActions['florist-interior'], durationMinutes: duration })
  }
  const choice = pick(state, options)
  logJournal(state, [resident.id], `${resident.name}臨時起意，決定${choice.action}`)
  return choice
}

/** 目前時間正在說的話；沒有就回傳 null。 */
export function activeSpeech(speech: Speech | null, now: number): string | null {
  return speech && now >= speech.from && now < speech.until ? speech.text : null
}
