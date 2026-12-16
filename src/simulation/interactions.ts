import type { HalfGridPoint, MapObject, MapScene } from '../domain/mapProject'
import { approach, bondOf, memoryLine, pairKey, remember, type Relationships } from './relationshipMemory'
export { pairKey } from './relationshipMemory'
import { apartmentFloors, apartmentUnits, eastActivities, leisureSpots } from '../domain/townProject'
import { createNews, newsKnownBy, newsTextAt, shareNews, type NewsItem } from './news'
import { maliceOf, NEUTRAL_TRAITS, personalityFor, type Traits } from './personalities'
import { isRainy, type WeatherKind } from './weather'
import { fitsWeather } from './weatherSense'
import type { RepairJob } from './repairs'
import { HALF_GRID_STEPS_PER_MINUTE } from './vehicles'
import { themeRules } from './themes'
import { newcomerOf, renameText, type ResidentActivity, type ResidentDefinition, type ResidentRole, type RoutineStop } from './residents'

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
  /** 聊完要回去做的事；facing 是聊天前面向哪裡（聊天時轉身面對對方，聊完要轉回去，例如繼續看布告欄）。 */
  resume: { activity: ResidentActivity; currentAction: string; facing?: Facing }
  /** 這段聊天裡傳出去的消息。 */
  newsId?: number
  /** 對話開始前的共同經歷，避免把這次談話當成上次的回憶。 */
  sharedHistory?: string
}

export interface ImpulseStop extends RoutineStop {
  /** 自己臨時決定的休閒或拜訪才會因滿位、朋友離開而改變。 */
  flexible?: true
  waitingSince?: number
  /** 想去找的朋友；到了以後即使對方在工作也會停下來聊幾句。 */
  friendId?: string
  /** 這一站是去處理哪一件事件（事件的編號）。 */
  incidentId?: number
  /** 小偷趁人不在溜進別人家：不敲門。 */
  sneak?: boolean
  /** 維修師這一站要修的東西。 */
  repair?: RepairJob
  /** 直接走到這個點做事（例如租借站的車位、警車的車門旁），不挑家具。 */
  standAt?: HalfGridPoint
  /** 多人邀約按發起人、受邀者排列。雙人沿用原本的 partner，舊存檔也能繼續赴約。 */
  outing?: { partner: string; members?: string[]; venue: string; deadline: number; started?: number; anchor: HalfGridPoint }
  facing?: 'up' | 'down' | 'left' | 'right'
}

/** 日誌的種類，給日誌畫面分類與加圖示用。 */
export type JournalKind = 'chat' | 'news' | 'service' | 'greet' | 'impulse' | 'quarrel' | 'thought' | 'decision' | 'board' | 'move' | 'event' | 'weather' | 'incident' | 'leisure' | 'scheme'
export interface JournalEntry { seq: number; time: number; residentIds: string[]; text: string; kind?: JournalKind; /** 同一件事的幾則（例如事件的通報、到場、解決）共用一個 ref，日誌畫面會合成一則。 */ ref?: string }

/** 每位居民這場遊戲做過的事，結局會用到。 */
export interface ResidentStats {
  chats: number; quarrels: number; told: number; greetings: number; impulses: number
  /** 造謠、惡作劇、偷東西的次數（舊存檔沒有）。 */
  schemes?: number
}

export interface SocialResident {
  destination?: { kind: string; objectId?: string | null } | null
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
  /** 騎腳踏車、開車中（不會停下來聊天）。 */
  travel?: { stage: string }
}

export interface SocialState {
  relationships?: Relationships
  timeMinutes: number
  rngState: number
  friendships: Record<string, number>
  pairCooldowns: Record<string, number>
  journal: JournalEntry[]
  journalSeq: number
  news: NewsItem[]
  newsSeq: number
  /** 這場遊戲每位居民挑的性格（沒有就是原本的個性、一般的特質）。 */
  personalities?: Record<string, string>
  traits?: Record<string, Traits>
  stats?: Record<string, ResidentStats>
  /** 開了天氣以後才有天氣和南邊的休閒活動（測試預設關閉，原本的亂數順序不變）。 */
  weatherEnabled?: boolean
  weather?: WeatherKind
  /** 這場的主題（預設主題會調整聊天、交情、臨時起意和話題）。 */
  theme?: { id: string }
  /** 跟主題有關的事發生了幾次（結局評主題用）：talks 聊到主題、errands 為主題跑腿、cases 失竊類事件、solved 破案、caught 抓到犯人、errand:<居民 id> 每個人各跑了幾趟。 */
  themeProgress?: Record<string, number>
}

/** 記一次跟主題有關的事。 */
export function bumpTheme(state: Pick<SocialState, 'theme' | 'themeProgress'>, key: string) {
  if (!state.theme) return
  state.themeProgress = { ...state.themeProgress, [key]: (state.themeProgress?.[key] ?? 0) + 1 }
}

export const DEFAULT_SEED = 20261204
/** 日誌最多留幾則（日誌分頁可以往回看）。 */
export const JOURNAL_LIMIT = 200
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

export const traitsOf = (state: Pick<SocialState, 'traits'>, id: string): Traits => state.traits?.[id] ?? NEUTRAL_TRAITS
/** 外向程度換成機率倍數：-2 → 0.3、0 → 1、2 → 1.7。 */
const socialFactor = (state: SocialState, id: string) => 1 + 0.35 * traitsOf(state, id).social

export function countStat(state: SocialState, id: string, key: keyof ResidentStats) {
  if (!state.stats) return
  const current = state.stats[id] ?? { chats: 0, quarrels: 0, told: 0, greetings: 0, impulses: 0 }
  state.stats = { ...state.stats, [id]: { ...current, [key]: (current[key] ?? 0) + 1 } }
}

/** 兩個人吵起來的機會：脾氣越大越容易，兩個都暴躁、或本來就不熟時更容易；壞心眼的人也愛找碴。 */
export function quarrelChance(state: SocialState, a: string, b: string): number {
  const ta = traitsOf(state, a).temper, tb = traitsOf(state, b).temper
  const heat = Math.max(0, ta) + Math.max(0, tb)
  const spite = Math.max(0, maliceOf(traitsOf(state, a))) + Math.max(0, maliceOf(traitsOf(state, b)))
  if (!heat && !spite) return 0
  const both = ta > 0 && tb > 0 ? 0.1 : 0
  const cold = friendshipOf(state, a, b) < 30 ? 0.06 : 0
  const calm = Math.max(0, -Math.min(ta, tb)) * 0.04
  return Math.min(0.55, Math.max(0, (0.08 * heat + 0.05 * spite + both + cold - calm) * (themeRules(state.theme)?.quarrel ?? 1)))
}

/** 壞心眼的人編的謠言：「（某人）＿＿＿」。 */
export const RUMORS: readonly string[] = [
  '偷吃市集街的試吃品還不付錢', '其實很討厭鎮上的每個人', '在背後說大家的壞話', '把撿到的錢包占為己有',
  '偷偷把垃圾丟進溪裡', '欠了雜貨鋪一大筆錢', '晚上會偷翻別人家的信箱', '說咖啡館的咖啡難喝死了',
  '借東西從來不還', '是被以前住的小鎮趕出來的', '偷摘花房的花拿去賣', '在湖邊亂丟菸蒂',
]
const believedLines = ['真的假的？看不出來耶……', '原來他是這種人……', '好吧，我以後會小心一點。', '難怪我總覺得怪怪的。']
const doubtLines = ['別亂說，我不相信。', '你有證據嗎？不要隨便講人家。', '我認識的他才不是那樣。']

/**
 * 壞心眼的人有時候不好好聊天，而是說第三個人的壞話（多半挑自己最不熟的人）。
 * 聽的人相信的話，對那個人的印象會變差，謠言也會跟著消息傳開；不信的話，反而看不起說壞話的人。
 * 只有壞心眼的人才會擲這次骰子，沒有反派的小鎮亂數順序完全不變。
 */
function rumorFrom(state: SocialState, a: SocialResident, b: SocialResident, everyone: readonly SocialResident[]) {
  const [schemer, listener] = maliceOf(traitsOf(state, a.id)) >= maliceOf(traitsOf(state, b.id)) ? [a, b] : [b, a]
  const malice = maliceOf(traitsOf(state, schemer.id))
  if (malice <= 0 || random(state) >= 0.16 * malice) return null
  const victims = everyone.filter(({ id }) => id !== a.id && id !== b.id)
    .sort((left, right) => friendshipOf(state, schemer.id, left.id) - friendshipOf(state, schemer.id, right.id))
    .slice(0, 3)
  if (!victims.length) return null
  const victim = pick(state, victims)
  const rumor = pick(state, RUMORS)
  const traits = traitsOf(state, listener.id)
  // 心地善良、或跟被說壞話的人很要好的人，比較不會信。
  const doubt = 0.2 + 0.1 * Math.max(0, traits.warmth) + 0.1 * Math.max(0, -maliceOf(traits)) + (friendshipOf(state, listener.id, victim.id) >= 60 ? 0.3 : 0)
  const believed = maliceOf(traits) > 0 || random(state) >= doubt
  return { schemer, listener, victim, rumor, believed, reply: pick(state, believed ? believedLines : doubtLines) }
}

/** 原創的吵架台詞：[先開口的, 回嘴的]。 */
const quarrelLines: ReadonlyArray<readonly [string, string]> = [
  ['你上次說好要來，結果又沒來！', '我很忙嘛，你幹嘛這麼兇？'],
  ['那件事你怎麼可以跟別人說？', '我又不是故意的……'],
  ['你擋到我了啦。', '路這麼大，你繞一下會怎樣？'],
  ['可以小聲一點嗎？吵死了。', '我覺得剛剛好啊，哼。'],
  ['又遲到了，每次都這樣。', '才晚五分鐘而已，別計較了。'],
  ['這明明是我先看到的！', '先看到又不代表是你的。'],
  ['你剛剛那句話是什麼意思？', '沒什麼意思，是你想太多了。'],
  ['我不想再聽你抱怨了。', '好啊，那我不說了總行了吧。'],
  ['你借的東西什麼時候要還？', '我不是說過下次了嗎！'],
  ['你每次都只想到自己。', '你才是吧！'],
]

export function friendshipOf(state: Pick<SocialState, 'friendships'>, left: string, right: string): number {
  return state.friendships[pairKey(left, right)] ?? 20
}

/** 同住一個屋簷下的人起點比較熟；幾組興趣相近的居民也比較常往來。 */
/** 以前同住一個屋簷下的人：現在各有各的家，交情還是比較好。 */
const OLD_HOUSEMATES: readonly (readonly string[])[] = [['yu', 'an', 'mu'], ['lin', 'chen', 'xia'], ['bo', 'hai', 'mi'], ['mei', 'wei'], ['qin', 'lun'], ['le', 'bao']]

export function initialFriendships(definitions: readonly ResidentDefinition[]): Record<string, number> {
  const affinities: Record<string, number> = { [pairKey('yu', 'mu')]: 40, [pairKey('lin', 'xia')]: 38, [pairKey('an', 'lin')]: 32, [pairKey('chen', 'yu')]: 30 }
  const result: Record<string, number> = {}
  for (let i = 0; i < definitions.length; i += 1) {
    for (let j = i + 1; j < definitions.length; j += 1) {
      const key = pairKey(definitions[i].id, definitions[j].id)
      const housemates = OLD_HOUSEMATES.some((group) => group.includes(definitions[i].id) && group.includes(definitions[j].id))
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
  baker: 'bakery-interior', caretaker: 'apartment-lobby', postal: 'post-office',
  police: 'police-station', firefighter: 'fire-station', pastry: 'bakery-interior',
}

const sceneActions: Record<string, readonly string[]> = {
  'cafe-interior': ['喝', '咖啡'], 'market-interior': ['採買', '貨架'], 'library-interior': ['閱讀'],
  'florist-interior': ['花'], 'home-hill': ['休息'], 'home-river': ['休息'], 'town-square': ['欣賞', '休息'],
  'home-pine': ['休息'], 'apartment-lobby': ['休息'], 'police-station': ['值勤', '休息'], 'fire-station': ['裝備', '用餐'],
  'apartment-b-lobby': ['休息'], 'bakery-interior': ['麵包', '甜點'], 'post-office': ['寄信', '包裹'],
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
  { speaker: 'police', label: '聊巡邏', lines: ['市集街人多，記得把錢包收好。', '好，謝謝你提醒！'] },
  { speaker: 'police', label: '聊失物招領', lines: ['失物招領架上又多了一隻手套。', '說不定是我的，我去看看。'] },
  { speaker: 'firefighter', label: '聊防火', lines: ['煮飯的時候別離開廚房喔。', '知道了，我會小心。'] },
  { speaker: 'firefighter', label: '聊體能訓練', lines: ['我每天繞鏡湖跑五圈。', '難怪你力氣那麼大！'] },
  { speaker: 'crafter', label: '聊手作', lines: ['這個陶杯燒了三次才成功。', '難怪顏色這麼漂亮。'] },
  { speaker: 'crafter', label: '聊配色', lines: ['秋天的山是橘色配墨綠色。', '你一說我也想去看了。'] },
  { speaker: 'ranger', label: '聊山上的鳥', lines: ['今天在山頂聽到藍鵲在叫。', '好想親耳聽聽看！'] },
  { speaker: 'ranger', label: '聊步道安全', lines: ['下過雨的步道很滑，爬山要穿好鞋。', '我下次會注意的。'] },
  { speaker: 'dealer', label: '推銷古董', lines: ['這只懷錶有百年歷史，算你便宜。', '……錶背怎麼寫著去年出廠？'] },
  { speaker: 'dealer', label: '打聽祕密', lines: ['最近鎮上有什麼新鮮事？說來聽聽。', '你怎麼對大家的事那麼有興趣？'] },
  { speaker: 'drifter', label: '找麻煩', lines: ['喂，你擋到我曬太陽了。', '這裡這麼大，你換個位子嘛。'] },
  { speaker: 'drifter', label: '討點心', lines: ['那個看起來很好吃，分我一口。', '……好啦，只能一口喔。'] },
  { speaker: 'blogger', label: '拉人拍照', lines: ['來，一起拍一張！我要放上部落格。', '要先讓我整理一下頭髮！'] },
  { speaker: 'blogger', label: '聊點閱率', lines: ['我昨天那篇文章有一千個讚喔！', '你寫的那些都是真的嗎？'] },
  { speaker: 'pastry', label: '分甜點', lines: ['今天的草莓塔多做了一個，給你。', '哇，好漂亮，捨不得吃！'] },
  { speaker: 'pastry', label: '聊烘焙', lines: ['奶油要退冰到剛好，塔皮才會酥。', '原來做甜點這麼講究。'] },
]

function timeTopics(hour: number, weather?: WeatherKind): Topic[] {
  // 半夜還醒著的人碰到面。
  if (weather && (hour >= 21 || hour < 5)) return [{ label: '聊怎麼還沒睡', lines: ['這麼晚了，你也睡不著嗎？', '是啊，夜裡的小鎮好安靜。'] }]
  if (hour < 11) {
    if (weather === 'storm') return [{ label: '聊早晨的大雨', lines: ['早安！雨下得好大，你有帶傘嗎？', '有啦，鞋子還是濕了一半。'] }]
    if (weather === 'drizzle') return [{ label: '聊早晨的小雨', lines: ['早安！又在飄毛毛雨了。', '早安～出門記得帶把傘。'] }]
    if (weather === 'fog') return [{ label: '聊早晨的霧', lines: ['早安！今天霧好濃，都看不清楚對面。', '早安～走路要小心喔。'] }]
    if (weather === 'cloudy') return [{ label: '聊早晨的天氣', lines: ['早安！今天天空陰陰的。', '早安～不過涼涼的很舒服。'] }]
    return [{ label: '聊早晨的天氣', lines: ['早安！今天的陽光真舒服。', '早安～很適合出門走走。'] }]
  }
  if (hour < 14) return [{ label: '聊午餐吃什麼', lines: ['中午想吃點什麼呢？', '聽說咖啡館的鹹派很好吃。'] }]
  if (hour < 16) return [weather && weather !== 'sunny'
    ? { label: '聊下午的安排', lines: ['下午有什麼計畫嗎？', isRainy(weather) ? '雨這麼大，想待在室內看看書。' : '想去咖啡館坐一下。'] }
    : { label: '聊下午的安排', lines: ['下午有什麼計畫嗎？', '想去廣場坐一下，曬曬太陽。'] }]
  // 傍晚：太陽快下山、店也快關了，不再說要去曬太陽、去咖啡館坐。
  if (hour < 18) return [{ label: '聊傍晚的安排', lines: ['等一下有什麼打算？', isRainy(weather) ? '雨這麼大，早點回家好了。' : weather && weather !== 'sunny' ? '在廣場走走，再回家煮飯。' : '想去湖邊散散步，看看夕陽。'] }]
  return [{ label: '聊晚餐要煮什麼', lines: ['今晚打算煮什麼？', '大概煮一鍋蔬菜湯吧。'] }]
}

/** 依時段、地點、職業與交情挑一個話題；回傳的 first 是先開口的人。 */
export function chooseTopic(state: SocialState, a: SocialResident, b: SocialResident): { topic: Topic; first: SocialResident; second: SocialResident } {
  // 這場有主題的話，常會聊到它（沒有主題時不多擲骰子，原本的聊天順序不變）。
  const rules = themeRules(state.theme)
  if (rules?.topics?.length && random(state) < (rules.topicChance ?? 0.3)) {
    bumpTheme(state, 'talks')
    const topic = pick(state, rules.topics)
    return { topic: { label: topic.label, lines: [topic.lines[0], topic.lines[1]] }, first: a, second: b }
  }
  const hour = Math.floor(state.timeMinutes / 60) % 24
  const options: Array<{ topic: Topic; first: SocialResident; second: SocialResident }> = []
  const add = (topic: Topic, first = a, second = b) => options.push({ topic, first, second })
  for (const topic of timeTopics(hour, state.weather)) add(topic)
  add({ label: '交換小鎮近況', lines: ['最近小鎮好熱鬧呢。', '對呀，大家都忙著自己的事。'] })
  for (const topic of roleTopics) {
    if (topic.speaker === a.role) add(topic, a, b)
    else if (topic.speaker === b.role) add(topic, b, a)
  }
  if (a.sceneId === 'town-square') add({ label: '在噴泉旁閒聊', lines: ['噴泉的水聲好療癒。', '每次經過都想坐一下。'] })
  // 在其中一人的家裡（另一位是按了門鈴進來的客人）。
  if (a.sceneId === b.sceneId && (a.sceneId === a.homeSceneId || b.sceneId === b.homeSceneId) && hour >= 16) {
    add({ label: '一起準備晚餐', lines: ['要不要一起煮晚餐？', '好啊，我來切菜！'] })
  }
  const past = bondOf(state, a.id, b.id)
  if (past?.lastChat !== undefined && state.timeMinutes - past.lastChat >= 1440) {
    add({ label: '久別重逢', lines: ['好一陣子沒坐下來聊了，最近過得怎麼樣？', '正想找你呢，我們慢慢聊。'] })
  }
  // 這場遊戲挑了性格的話，各自的性格也會帶出自己的話題。
  if (state.personalities) {
    for (const [self, other] of [[a, b], [b, a]] as const) {
      for (const lines of personalityFor(self.id, state.personalities[self.id]).lines) add({ label: '聊起心裡話', lines: [renameText(lines[0]), renameText(lines[1])] }, self, other)
    }
  }
  // 說的話要和天氣、時間對得上（下大雨不說「天氣這麼好」）。沒開天氣時不擋。
  const fitting = options.filter(({ topic }) => topic.lines.every((line) => fitsWeather(line, state.weather, state.timeMinutes)))
  return pick(state, fitting.length ? fitting : options)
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

export const sceneNames: Record<string, string> = {
  'cafe-interior': '小麥咖啡館', 'market-interior': '山谷雜貨鋪', 'library-interior': '森林書屋',
  'florist-interior': '花房工坊', 'home-hill': '山坡小屋', 'home-river': '溪畔小屋', 'town-square': '廣場',
  'home-pine': '松林小屋', 'apartment-lobby': '晨光大樓大廳', 'police-station': '湖畔警察局', 'fire-station': '湖畔消防局',
  ...Object.fromEntries(apartmentFloors.filter(({ level }) => level > 1).map(({ sceneId, level, towerName }) => [sceneId, `${towerName} ${level} 樓走廊`])),
  'apartment-b-lobby': '星光大樓大廳', 'bakery-interior': '晨光麵包坊', 'post-office': '小鎮郵局',
  ...Object.fromEntries(apartmentUnits.map(({ sceneId, name }) => [sceneId, name])),
}

/** 還沒認識（友好度不到 3）的兩人裡，有一位是新搬來的：先自我介紹。 */
function introduction(state: SocialState, a: SocialResident, b: SocialResident) {
  if (friendshipOf(state, a.id, b.id) >= 3 || bondOf(state, a.id, b.id)?.chats) return null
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

export function logJournal(state: SocialState, residentIds: string[], text: string, kind: JournalKind = 'event', ref?: string) {
  state.journalSeq += 1
  state.journal = [{ seq: state.journalSeq, time: state.timeMinutes, residentIds, text, kind, ...(ref ? { ref } : {}) }, ...state.journal].slice(0, JOURNAL_LIMIT)
}

export function befriend(state: SocialState, left: string, right: string, amount: number) {
  const key = pairKey(left, right)
  state.friendships = { ...state.friendships, [key]: Math.max(0, Math.min(100, friendshipOf(state, left, right) + amount)) }
}

const sleeping = (resident: SocialResident) => resident.phase === 'night' && resident.activity === 'resting'
const available = (resident: SocialResident, now: number) => !resident.interaction && !resident.impulse?.outing && now >= resident.socialCooldownUntil && !sleeping(resident) && !['boarding', 'riding', 'alighting'].includes(resident.travel?.stage ?? '')
const distance = (a: HalfGridPoint, b: HalfGridPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
/** 室內聊天最遠隔幾格：一張桌子、一個櫃檯的距離，不會隔著整間店聊。 */
const INDOOR_CHAT_REACH = 6
const workingAtShop = (resident: SocialResident) => resident.activity === 'working' && workplaces[resident.role] === resident.sceneId

function startChat(state: SocialState, a: SocialResident, b: SocialResident, now: number, everyone: readonly SocialResident[] = []) {
  const past = bondOf(state, a.id, b.id)
  // 先處理兩人的心事，避免新消息一直搶走話題，也不要把沒說出口的消息標記成已知。
  const reconcile = past?.conflict && now - past.conflict.at >= 360
  const thanks = !past?.conflict && past?.help && !past.help.thanked
  const personal = reconcile || thanks
  const intro = introduction(state, a, b)
  let { topic, first, second } = intro ?? chooseTopic(state, a, b)
  // 有對方還不知道的消息，就先講消息；第一次見面則自我介紹時順便說。
  let teller = a
  // 不愛傳話的人，聽到的消息常常藏在心裡。
  const keeps = (id: string) => traitsOf(state, id).gossip < 0 && random(state) < 0.3 * -traitsOf(state, id).gossip
  let told = personal || keeps(a.id) ? null : shareNews(state, a.id, b.id)
  if (!personal && !told) { teller = b; told = keeps(b.id) ? null : shareNews(state, b.id, a.id) }
  // 聽到的是說自己壞話的謠言。
  let slandered = false
  // 轉述時照今天的日子說（昨天聽到的「明天」，今天要說成「今天」）。
  const toldText = told ? newsTextAt(told, state.timeMinutes) : ''
  if (told) {
    first = teller
    second = teller === a ? b : a
    slandered = !!told.rumor && told.aboutId === second.id
    topic = intro
      ? { label: intro.topic.label, lines: [`初次見面！對了，你聽說了嗎？${toldText}`, '謝謝你告訴我，以後請多指教！'] }
      : slandered
        ? { label: '聽到關於自己的謠言', lines: [`你聽說了嗎？${toldText}`, '什麼？！這是誰亂傳的，太過分了！'] }
        : { label: '聊到最近的消息', lines: [`你聽說了嗎？${toldText}`, told.sceneId || told.at !== null ? '真的嗎？我也想去看看！' : '真的嗎？好有趣！'] }
  }
  const duration = 8 + Math.floor(random(state) * 7)
  const half = duration / 2
  const mood = random(state)
  const rumor = !personal && !told && !intro ? rumorFrom(state, a, b, everyone) : null
  if (rumor) {
    first = rumor.schemer
    second = rumor.listener
    topic = { label: `說${rumor.victim.name}的壞話`, lines: [`偷偷跟你說，${rumor.victim.name}${rumor.rumor}。`, rumor.reply] }
  }
  const quarrel = !personal && !told && !intro && !rumor ? quarrelChance(state, a.id, b.id) : 0
  const fight = mood < quarrel
  if (fight) {
    topic = { label: '吵了一架', lines: [...pick(state, quarrelLines)] as [string, string] }
    first = traitsOf(state, a.id).temper >= traitsOf(state, b.id).temper ? a : b
    second = first === a ? b : a
  } else if (reconcile) {
    first = past.conflict?.offender === b.id ? b : a
    second = first === a ? b : a
    topic = { label: '把話說開，握手言和', lines: ['上次的事我想了很久，對不起。', '謝謝你願意說開，我們和好吧。'] }
  } else if (thanks) {
    second = past.help?.helper === a.id ? a : b
    first = second === a ? b : a
    topic = { label: '為上次的幫忙道謝', lines: ['那次多虧有你幫忙，我一直記得。', '別客氣，下次換我找你幫忙！'] }
  }
  for (const [self, partner] of [[a, b], [b, a]] as const) {
    self.interaction = {
      kind: 'chat', partnerId: partner.id, topic: topic.label, startedAt: now, until: now + duration,
      resume: { activity: self.activity, currentAction: self.currentAction, facing: self.facing },
      ...(told ? { newsId: told.id } : {}),
      ...(past && { sharedHistory: memoryLine(state, self.id, partner) }),
    }
    self.activity = 'chatting'
    self.currentAction = `和${partner.name}${topic.label}`
    // 兩人站在同一格（例如都在看同一個貨架）時，畫面上會照 id 順序左右排開：左邊的朝右、右邊的朝左，才是面對面聊天。
    const sameSpot = self.position.x === partner.position.x && self.position.y === partner.position.y
    self.facing = sameSpot ? (self.id < partner.id ? 'right' : 'left') : facingToward(self.position, partner.position, self.facing)
    self.movementCredit = 0
  }
  remember(state, a.id, b.id, fight ? 'quarrel' : reconcile ? 'reconcile' : thanks ? 'thanks' : 'chat', topic.label)
  first.speech = { text: topic.lines[0], from: now, until: now + half }
  second.speech = { text: topic.lines[1], from: now + half, until: now + duration }
  if (rumor) {
    if (rumor.believed) {
      befriend(state, rumor.listener.id, rumor.victim.id, -4)
      befriend(state, rumor.schemer.id, rumor.listener.id, 1)
      createNews(state, { text: `聽說${rumor.victim.name}${rumor.rumor}`, origin: rumor.schemer.id, tellIds: [rumor.schemer.id, rumor.listener.id], aboutId: rumor.victim.id, rumor: true })
    } else befriend(state, rumor.schemer.id, rumor.listener.id, -4)
    countStat(state, rumor.schemer.id, 'schemes')
  } else if (fight) {
    befriend(state, a.id, b.id, -(3 + Math.floor((mood / quarrel) * 5)))
    countStat(state, a.id, 'quarrels'); countStat(state, b.id, 'quarrels')
  } else {
    // 親切的人聊起天來，交情長得比較快；冷淡的人比較慢。
    const warmth = 1 + 0.12 * (traitsOf(state, a.id).warmth + traitsOf(state, b.id).warmth)
    befriend(state, a.id, b.id, Math.max(1, Math.round((3 + Math.floor(mood * 4)) * warmth * (themeRules(state.theme)?.warmth ?? 1))))
    countStat(state, a.id, 'chats'); countStat(state, b.id, 'chats')
  }
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(a.id, b.id)]: now + CHAT_COOLDOWN }
  if (told) {
    countStat(state, first.id, 'told')
    logJournal(state, [first.id, second.id], `${first.name}告訴${second.name}：「${toldText}」`, 'news')
    if (told.rumor && told.aboutId) {
      const origin = everyone.find(({ id }) => id === told.origin)
      if (slandered) {
        // 被造謠的人聽到了：氣的是最早亂傳的那個人。
        if (origin) {
          befriend(state, second.id, origin.id, -8)
          remember(state, origin.id, second.id, 'slander')
        }
        logJournal(state, [second.id, ...(origin ? [origin.id] : [])], `${second.name}聽到有人在造謠自己，氣得說：「${origin ? `一定是${origin.name}亂傳的！` : '到底是誰亂傳的！'}」`, 'scheme')
      } else if (told.aboutId !== first.id) befriend(state, second.id, told.aboutId, -2)
    }
  } else if (rumor) logJournal(state, [rumor.schemer.id, rumor.listener.id, rumor.victim.id], `${rumor.schemer.name}跟${rumor.listener.name}說${rumor.victim.name}的壞話：「${topic.lines[0]}」${rumor.believed ? '' : `，${rumor.listener.name}不相信`}`, 'scheme')
  else if (fight) logJournal(state, [first.id, second.id], `${first.name}和${second.name}吵了一架：「${topic.lines[0]}」「${topic.lines[1]}」`, 'quarrel')
  else logJournal(state, [first.id, second.id], `${first.name}和${second.name}${topic.label}：「${topic.lines[0]}」`, 'chat')
}

function startService(state: SocialState, worker: SocialResident, customer: SocialResident, now: number) {
  // 警察局、消防局沒有店內台詞：不擲骰子，也不算互動過。
  const options = serviceLines[worker.sceneId]
  if (!options?.length) return false
  const exchange = pick(state, options)
  if (!exchange) return false
  worker.speech = { text: exchange.lines[0], from: now, until: now + 4 }
  customer.speech = { text: exchange.lines[1], from: now + 4, until: now + 8 }
  befriend(state, worker.id, customer.id, 2)
  remember(state, worker.id, customer.id, 'service')
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(worker.id, customer.id)]: now + SERVICE_COOLDOWN }
  logJournal(state, [customer.id, worker.id], `${customer.name}在${sceneNames[worker.sceneId] ?? '店裡'}${exchange.label}，${worker.name}：「${exchange.lines[0]}」`, 'service')
  return true
}

function startGreeting(state: SocialState, a: SocialResident, b: SocialResident, now: number) {
  const hour = Math.floor(now / 60) % 24
  // 晚安是睡前說的：傍晚說「晚上好」，九點以後到天亮前才說晚安。
  const hello = hour < 5 || hour >= 21 ? '晚安' : hour < 11 ? '早安' : hour < 18 ? '午安' : '晚上好'
  a.speech = { text: `${hello}，${b.name}！`, from: now, until: now + 2 }
  b.speech = { text: pick(state, ['你好呀～', '嗨！今天也加油！', '要去哪裡呀？']), from: now + 1, until: now + 3 }
  befriend(state, a.id, b.id, 1)
  remember(state, a.id, b.id, 'greeting')
  state.pairCooldowns = { ...state.pairCooldowns, [pairKey(a.id, b.id)]: now + GREETING_COOLDOWN }
  countStat(state, a.id, 'greetings')
  logJournal(state, [a.id, b.id], `${a.name}路過時向${b.name}打招呼`, 'greet')
}

/** 聊完後回到原本在做的事；原本的定點活動順延聊天花掉的時間。 */
export function finishInteractions(residents: SocialResident[], now: number) {
  for (const resident of residents) {
    const interaction = resident.interaction
    if (!interaction || now < interaction.until) continue
    resident.activity = interaction.resume.activity
    resident.currentAction = interaction.resume.currentAction
    // 轉回聊天前面向的地方（看布告欄的人繼續面對布告欄，不會一直朝著聊天時轉過去的方向）。
    if (interaction.resume.facing) resident.facing = interaction.resume.facing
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
      const past = bondOf(state, a.id, b.id)
      const wantsToThank = !past?.conflict && past?.help && !past.help.thanked
      const seeking = a.seekingId === b.id || b.seekingId === a.id
      const worker = workingAtShop(a) ? a : workingAtShop(b) ? b : null
      const customer = worker === a ? b : worker === b ? a : null
      // 店員和客人要站得夠近才聊得起來（隔著整間店喊話不算）；招呼客人的一兩句不用。
      const near = gap <= INDOOR_CHAT_REACH
      if (worker && customer && (visitingFriend(customer, worker) || (wantsToThank && near && customer.activity === 'visiting'))) {
        if (!near) continue
        if (random(state) < 0.5 * socialFactor(state, customer.id)) { startChat(state, customer, worker, now, residents); busy.add(a.id).add(b.id) }
        continue
      }
      if (worker && customer && customer.activity === 'visiting') {
        // 這場有主題：店員整天顧店，消息都是客人帶來的——客人來了有時會停下來聊幾句（沒有主題時不多擲骰子）。
        const rules = themeRules(state.theme)
        if (near && rules?.topics?.length && random(state) < 0.12 * socialFactor(state, customer.id) * (rules.chat ?? 1)) {
          startChat(state, customer, worker, now, residents)
          busy.add(a.id).add(b.id)
          continue
        }
        if (random(state) < 0.35 * socialFactor(state, customer.id)) { if (startService(state, worker, customer, now)) busy.add(a.id).add(b.id) }
        continue
      }
      if (a.activity === 'working' || b.activity === 'working') continue
      const passing = a.activity === 'walking' || b.activity === 'walking'
      const reach = passing ? (seeking ? 4 : 2) : a.sceneId === 'town-square' ? (seeking ? 12 : 6) : INDOOR_CHAT_REACH
      if (gap > reach) continue
      const roll = random(state)
      // 特地來找對方的話，碰面時多半會停下來聊。
      // 兩個人越外向越常停下來聊；內向的人多半只點個頭。
      // 下雨天在外面大家都急著躲雨，比較少停下來。
      const outgoing = socialFactor(state, a.id) * socialFactor(state, b.id) * (a.sceneId === outdoorId && isRainy(state.weather) ? 0.35 : 1) * (themeRules(state.theme)?.chat ?? 1)
      // 室內要站近才聊（見 INDOOR_CHAT_REACH），站近了就比較容易聊起來。
      // 擦身而過的機率照走路速度算：走得快，兩人碰在一起的時間就短（原本每分鐘走 2 個半格時是 5%）。
      const willingness = Math.sqrt(approach(state, a.id, b.id) * approach(state, b.id, a.id))
      const chatChance = (seeking || wantsToThank ? 0.3 : (passing ? 0.025 * HALF_GRID_STEPS_PER_MINUTE : a.sceneId === 'town-square' ? 0.02 : 0.035) * (0.5 + friendship / 100) * willingness) * outgoing
      if (roll < chatChance) { startChat(state, a, b, now, residents); busy.add(a.id).add(b.id) }
      else if (passing && a.sceneId === outdoorId && roll < chatChance + 0.04 * HALF_GRID_STEPS_PER_MINUTE * Math.sqrt(outgoing)) { startGreeting(state, a, b, now); busy.add(a.id).add(b.id) }
    }
  }
}

/** 完成一個行程後，有機會臨時起意：去找朋友、到廣場散步，或買杯外帶咖啡。 */
/**
 * 為這場的主題去跑一趟（例如去雜貨鋪捧場、到湖邊試放風箏）：擲一次骰子，中了就記進主題的進度並回傳那一站。
 * 沒有主題、這個人不用跑、已經在那裡、過了期限或下雨去不了，就沒有。
 */
/** 沒有東區的自訂地圖照舊。電影與夜市傍晚開場，運動場、花園白天開放。 */
function eastOptions(state: SocialState, outdoor: MapScene) {
  const minute = state.timeMinutes % 1440
  if (isRainy(state.weather) || minute < 480 || minute >= 1260) return []
  return eastActivities.filter(({ id, action }) => {
    if ((id === 'cinema' || id === 'snack') && minute < 960) return false
    if ((id === 'flowers' || id === 'sprint') && minute >= 1080) return false
    return outdoor.objects.some((o) => o.visible && o.interaction?.action === action)
  })
}

export function themeErrand(state: SocialState, resident: SocialResident, sceneIds: ReadonlySet<string>, outdoor: MapScene, lead = ''): ImpulseStop | null {
  const outdoorId = outdoor.id
  const errand = themeRules(state.theme)?.errand
  const errandScene = errand?.sceneId === 'outdoor' ? outdoorId : errand?.sceneId
  if (!errand || !errandScene || !sceneIds.has(errandScene) || errand.skipRoles?.includes(resident.role) || resident.sceneId === errandScene) return null
  if (errand.untilDay !== undefined && Math.floor(state.timeMinutes / 1440) >= errand.untilDay) return null
  if ((errandScene === outdoorId && isRainy(state.weather)) || random(state) >= errand.chance) return null
  bumpTheme(state, 'errands')
  bumpTheme(state, `errand:${resident.id}`)
  // 在主題準備工作和親自參加活動之間輪替。
  const show = eastOptions(state, outdoor).find(({ themes }) => themes.some((id) => id === state.theme?.id))
  if (show && (state.themeProgress?.[`errand:${resident.id}`] ?? 0) % 2 === 1) {
    logJournal(state, [resident.id], `${resident.name}${lead}決定${show.action}`, 'impulse')
    return { sceneId: outdoorId, activity: 'visiting', action: show.action, preferredActions: [show.action], durationMinutes: 30 }
  }
  logJournal(state, [resident.id], `${resident.name}${lead}${errand.journal}`, 'impulse')
  // 街上的事有指定地點（湖邊、溪邊、山頂）就去那裡，不會全擠在噴泉旁「到湖邊搭帳篷」。
  const words = errand.sceneId === 'outdoor' ? [...(errand.words ?? []), ...sceneActions['town-square']] : sceneActions[errandScene] ?? ['休息']
  return { sceneId: errandScene, activity: 'visiting', action: errand.action, preferredActions: words, durationMinutes: 20 + Math.floor(random(state) * 15), keepAction: true }
}

// 包括已經在路上、還沒抵達的人。聊天暫停動作時，原本的座位仍保留。
function visitorsFor(residents: readonly SocialResident[], resident: SocialResident, outdoor: MapScene, action: string, ids: Set<string>) {
  return residents.filter(other => other.id !== resident.id &&
    (other.impulse?.action === action || (other.sceneId === outdoor.id && other.destination?.objectId && ids.has(other.destination.objectId))))
}

export function eastOuting(state: SocialState, resident: SocialResident, residents: readonly SocialResident[], outdoor: MapScene, exclude?: string): ImpulseStop | null {
  const traits = traitsOf(state, resident.id)
  const today = Math.floor(state.timeMinutes / 1440) * 1440
  let best = -Infinity
  let choice: ImpulseStop | null = null
  for (const { id, action, themes } of eastOptions(state, outdoor)) {
    if (action === exclude) continue
    const spots = outdoor.objects.filter(o => o.visible && o.interaction?.action === action)
    const visitors = visitorsFor(residents, resident, outdoor, action, new Set(spots.map(o => o.id)))
    if (visitors.length >= spots.length) continue
    const affinity = id === 'sprint' ? traits.energy : id === 'sing' ? traits.social
      : id === 'flowers' ? traits.warmth : id === 'cinema' ? -traits.energy : 0
    const friend = visitors.some(other => friendshipOf(state, resident.id, other.id) >= 30 && approach(state, resident.id, other.id) >= 1)
    const repeated = state.journal.some(entry => entry.time >= today && entry.residentIds[0] === resident.id
      && (entry.kind === 'impulse' || entry.kind === 'leisure') && entry.text.endsWith(action))
    const distance = resident.sceneId !== outdoor.id ? 0 : Math.min(...spots.map(({ interaction }) =>
      Math.abs(interaction!.standAt.x - resident.position.x) + Math.abs(interaction!.standAt.y - resident.position.y)))
    // 同分時保留一點變化，沿用小鎮的種子，讀檔後仍可重現。
    const score = affinity + (themes.some(theme => theme === state.theme?.id) ? 2 : 0)
      + (friend ? 1.5 : -visitors.length) - (repeated ? 4 : 0) - distance / 60 + random(state)
    if (score > best) {
      best = score
      choice = { sceneId: outdoor.id, activity: 'visiting', action, preferredActions: [action], durationMinutes: 30, flexible: true }
    }
  }
  return choice
}

export function rollImpulse(state: SocialState, resident: SocialResident, residents: readonly SocialResident[], sceneIds: ReadonlySet<string>, outdoor: MapScene): ImpulseStop | null {
  const outdoorId = outdoor.id
  if (resident.phase !== 'day') return null
  // 聽說有新鄰居搬來、還沒見過面：有一半的機會特地去打招呼。
  const newcomer = newsKnownBy(state, resident.id, state.timeMinutes)
    // 只認「某人搬來了」的消息（當事人自己傳出來的）；謠言、被警察抓到的消息也帶 aboutId，但那不是新鄰居。
    .map(({ aboutId, origin, rumor }) => aboutId && aboutId === origin && !rumor && aboutId !== resident.id ? residents.find(({ id }) => id === aboutId) : undefined)
    .find((other) => other && friendshipOf(state, resident.id, other.id) < 3 && other.activity !== 'walking'
      && other.activityUntil > state.timeMinutes + 10 && sceneIds.has(other.sceneId))
  if (newcomer && random(state) < 0.5) {
    const duration = 20 + Math.floor(random(state) * 10)
    logJournal(state, [resident.id, newcomer.id], `${resident.name}聽說${newcomer.name}剛搬來，想去${sceneNames[newcomer.sceneId] ?? '那裡'}打個招呼`, 'impulse')
    return { sceneId: newcomer.sceneId, activity: 'visiting', action: `去跟新鄰居${newcomer.name}打招呼`, preferredActions: sceneActions[newcomer.sceneId] ?? ['休息'], durationMinutes: duration, friendId: newcomer.id, flexible: true }
  }
  // 有活力的人常臨時起意出門，戀家的人比較少。
  const traits = traitsOf(state, resident.id)
  const impulseChance = Math.min(0.8, Math.max(0.05, IMPULSE_CHANCE * (1 + 0.3 * traits.energy - 0.2 * traits.homebody)))
  if (random(state) >= impulseChance) return null
  countStat(state, resident.id, 'impulses')
  // 這場的主題：有機會去做跟主題有關的事（例如去雜貨鋪捧場、到廣場幫忙布置祭典）。
  const errand = themeErrand(state, resident, sceneIds, outdoor)
  if (errand) return errand
  const friends = residents
    .filter((other) => other.id !== resident.id && other.sceneId !== resident.sceneId && other.sceneId !== outdoorId
      && (other.activity === 'working' || other.activity === 'visiting'
        // 朋友白天待在自己家：可以去按門鈴找他（屋主在家才會開門）。
        || (other.activity === 'resting' && other.sceneId === other.homeSceneId && other.phase === 'day'))
      && sceneIds.has(other.sceneId) && other.activityUntil > state.timeMinutes + 10
      && (friendshipOf(state, resident.id, other.id) >= 30 || bondOf(state, resident.id, other.id)?.help?.helper === other.id))
  const duration = 18 + Math.floor(random(state) * 15)
  const visitWeight = (other: SocialResident) => approach(state, resident.id, other.id) * Math.max(10, friendshipOf(state, resident.id, other.id))
  if (friends.length && random(state) < Math.min(0.85, 0.5 * Math.max(...friends.map(friend => approach(state, resident.id, friend.id))))) {
    const total = friends.reduce((sum, friend) => sum + visitWeight(friend), 0)
    let roll = random(state) * total
    const friend = friends.find((candidate) => (roll -= visitWeight(candidate)) < 0) ?? friends[0]
    const atHome = friend.sceneId === friend.homeSceneId
    logJournal(state, [resident.id, friend.id], atHome ? `${resident.name}突然想去${friend.name}家坐坐` : `${resident.name}突然想去${sceneNames[friend.sceneId] ?? '那裡'}找${friend.name}`, 'impulse')
    return { sceneId: friend.sceneId, activity: 'visiting', action: atHome ? `去${friend.name}家作客` : `去找${friend.name}`, preferredActions: sceneActions[friend.sceneId] ?? ['休息'], durationMinutes: duration, friendId: friend.id, flexible: true }
  }
  const options: ImpulseStop[] = [{ sceneId: outdoorId, activity: 'visiting', action: '在廣場散步', preferredActions: sceneActions['town-square'], durationMinutes: duration }]
  // 遠程娛樂和廣場散步共用戶外出遊的機會，保留拜訪店家、朋友的比重。
  if (state.timeMinutes % 1440 >= 720 && duration >= 25) {
    options[0] = eastOuting(state, resident, residents, outdoor) ?? options[0]
  }
  if (resident.role !== 'coffee' && sceneIds.has('cafe-interior')) {
    options.push({ sceneId: 'cafe-interior', activity: 'visiting', action: '買杯外帶咖啡', preferredActions: sceneActions['cafe-interior'], durationMinutes: duration })
  }
  if (resident.role !== 'florist' && sceneIds.has('florist-interior')) {
    options.push({ sceneId: 'florist-interior', activity: 'visiting', action: '順路看看花', preferredActions: sceneActions['florist-interior'], durationMinutes: duration })
  }
  if (state.weatherEnabled) return leisureImpulse(state, resident, residents, options, outdoor, sceneIds)
  const choice = pick(state, options)
  logJournal(state, [resident.id], `${resident.name}臨時起意，決定${choice.action}`, 'impulse')
  return choice
}

/** 開了天氣以後：天氣好時會去爬山、釣魚、逛市集、野餐；下雨就只往室內跑。 */
function leisureImpulse(state: SocialState, resident: SocialResident, residents: readonly SocialResident[], options: ImpulseStop[], outdoor: MapScene, sceneIds: ReadonlySet<string>): ImpulseStop | null {
  const outdoorId = outdoor.id
  const traits = traitsOf(state, resident.id)
  const weather = state.weather ?? 'sunny'
  const rainy = isRainy(weather)
  const weighted: Array<{ stop: ImpulseStop; weight: number; leisure?: string }> = options
    .filter(({ sceneId }) => !rainy || sceneId !== outdoorId)
    .map((stop) => ({ stop, weight: 1 }))
  if (rainy && sceneIds.has('library-interior')) {
    weighted.push({ stop: { sceneId: 'library-interior', activity: 'visiting', action: '到書屋躲雨看書', preferredActions: sceneActions['library-interior'], durationMinutes: 40 }, weight: 1 })
  }
  // 今天已經去過的休閒地點，同一天就比較不會再去一次。
  const dayStart = Math.floor(state.timeMinutes / 1440) * 1440
  const doneToday = new Set(state.journal.filter(({ kind, time, residentIds }) => kind === 'leisure' && time >= dayStart && residentIds[0] === resident.id).map(({ text }) => text))
  if (!rainy) {
    for (const spot of leisureSpots) {
      if (spot.id === 'fish' || spot.id === 'row') {
        const spots = outdoor.objects.filter(o => o.visible && o.interaction && (spot.id === 'fish'
          ? /鏡湖|湖邊/.test(o.interaction.action) && o.interaction.action.includes('釣魚') : o.interaction.action.includes('划船')))
        const ids = new Set(spots.map(o => o.id))
        const capacity = ids.size + Number(ids.has('lake-boat-rental'))
        if (visitorsFor(residents, resident, outdoor, spot.action, ids).length >= capacity) continue
      }
      // 起霧時看不到風景、也釣不到魚，只會在湖邊散步、逛市集。
      if (weather === 'fog' && (spot.id === 'hike' || spot.id === 'fish' || spot.id === 'picnic' || spot.id === 'row')) continue
      // 傍晚六點以後不會再上山、野餐或釣魚，只在湖邊散步、逛市集。
      if (state.timeMinutes % 1440 >= 1080 && (spot.id === 'hike' || spot.id === 'fish' || spot.id === 'picnic' || spot.id === 'row')) continue
      const sunny = weather === 'sunny' ? 1.3 : 1
      const weight = spot.id === 'hike' ? (0.6 + 0.5 * traits.energy) * sunny
        : spot.id === 'fish' ? 0.9 - 0.2 * traits.energy
          : spot.id === 'shop' ? 0.8 + 0.4 * traits.social
            : spot.id === 'picnic' ? (0.6 + 0.3 * traits.social) * sunny
              : spot.id === 'row' ? (0.5 + 0.4 * traits.energy) * sunny
                : 0.8
      const [low, high] = spot.minutes
      // 隔天換到南岸野餐，舊地圖或沒有南岸的地圖仍可用原來的野餐墊。
      const words = spot.id === 'picnic' && dayStart % 2880 !== 0 ? ['南岸野餐', ...spot.words] : spot.words
      weighted.push({
        stop: { sceneId: outdoorId, activity: 'visiting', action: spot.action, preferredActions: words, durationMinutes: low + Math.floor(random(state) * (high - low + 1)) },
        weight: Math.max(0.1, weight) * ([...doneToday].some((text) => text.endsWith(spot.action)) ? 0.08 : 1), leisure: spot.id,
      })
    }
  }
  // 雨天又沒有任何室內去處（地圖被改過）：就不出門了。
  if (!weighted.length) return null
  const total = weighted.reduce((sum, { weight }) => sum + weight, 0)
  let roll = random(state) * total
  const choice = weighted.find(({ weight }) => (roll -= weight) < 0) ?? weighted[0]
  logJournal(state, [resident.id], choice.leisure ? `${resident.name}${weather === 'sunny' ? '趁著天氣不錯，' : ''}決定${choice.stop.action}` : `${resident.name}臨時起意，決定${choice.stop.action}`, choice.leisure ? 'leisure' : 'impulse')
  return choice.leisure ? { ...choice.stop, flexible: true } : choice.stop
}

/** 目前時間正在說的話；沒有就回傳 null。 */
export function activeSpeech(speech: Speech | null, now: number): string | null {
  return speech && now >= speech.from && now < speech.until ? speech.text : null
}
