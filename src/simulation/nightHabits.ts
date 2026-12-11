/**
 * 晚上不睡的人：小鎮大多數人 21:00 回家睡、07:00 起床，但有些性格的人有自己的作息——
 * 夜貓子熬夜追劇、觀星迷到廣場看星星、工作狂回店裡加班、早起的人天沒亮就出門散步。
 * 平常人也偶爾會失眠，起來在家裡晃一晃。
 *
 * 失眠用居民 id 和日期算雜湊決定，不擲模擬的骰子：原本的隨機順序完全不變。
 */
import type { ResidentActivity } from './residents'

/** 大家的作息：21:00 睡、07:00 起（一天中的分鐘數）。 */
export const DEFAULT_BEDTIME = 21 * 60
export const DEFAULT_WAKE = 7 * 60

/** 晚上醒著時做的事；where 是在自己家、外面的街上，還是自己工作的地方。 */
export interface NightStop {
  where: 'home' | 'outdoor' | 'work'
  activity: Extract<ResidentActivity, 'resting' | 'visiting' | 'working'>
  action: string
  /** 挑哪件家具（同日間行程的關鍵字）。 */
  preferredActions: readonly string[]
  minutes: number
}

export interface NightHabit {
  /** 幾點睡、幾點起（一天中的分鐘數；睡的時間可以過午夜）。 */
  bedtime: number
  wake: number
  /** 大家睡了（21:00 以後）還醒著會做的事，輪流做。 */
  late: readonly NightStop[]
  /** 天還沒亮（07:00 以前）就起床會做的事；沒寫的話在家簡單梳洗。 */
  dawn?: readonly NightStop[]
  /** 生活紀錄：「小霖還不想睡，熬夜追劇」裡的前半句。 */
  note: string
}

const at = (hour: number, minute = 0) => hour * 60 + minute
const home = (action: string, minutes: number, ...words: string[]): NightStop => ({ where: 'home', activity: 'resting', action, preferredActions: words.length ? words : ['休息'], minutes })
const outside = (action: string, minutes: number, ...words: string[]): NightStop => ({ where: 'outdoor', activity: 'visiting', action, preferredActions: words.length ? words : ['欣賞', '休息'], minutes })
const work = (action: string, minutes: number): NightStop => ({ where: 'work', activity: 'working', action, preferredActions: [], minutes })

/** 有自己作息的性格（性格 id → 作息）。 */
export const NIGHT_HABITS: Readonly<Record<string, NightHabit>> = {
  nightowl: { bedtime: at(2), wake: at(10), note: '還不想睡', late: [home('熬夜追劇', 70), outside('深夜散步', 40), home('打電動到半夜', 60), home('煮泡麵當宵夜', 25)] },
  stargazer: { bedtime: at(1), wake: at(9), note: '等天黑等了一整天', late: [outside('看星星', 90), home('整理觀星筆記', 40), outside('等流星', 60)] },
  partyanimal: { bedtime: at(0, 30), wake: at(9), note: '覺得夜才剛開始', late: [outside('在廣場找人續攤', 50), outside('在噴泉邊跳舞', 30), home('在家放音樂', 40)] },
  workaholic: { bedtime: at(23, 30), wake: at(6, 30), note: '放不下手邊的工作', late: [work('回去加班', 80), home('在家整理帳本', 50)], dawn: [work('一大早就到店裡準備', 30)] },
  entrepreneur: { bedtime: at(0), wake: at(6, 30), note: '腦袋停不下來', late: [home('熬夜寫企劃', 70), outside('邊散步邊想點子', 35)], dawn: [home('一早起來列今天的計畫', 30)] },
  inventor: { bedtime: at(1, 30), wake: at(9), note: '靈感來了', late: [home('熬夜做發明', 90), outside('到街上測試新發明', 30)] },
  artsy: { bedtime: at(0, 30), wake: at(8, 30), note: '夜深了才寫得出東西', late: [home('在燈下寫作', 70), outside('夜裡散步找靈感', 35), home('窗邊讀詩', 40)] },
  dreamer: { bedtime: at(0), wake: at(8, 30), note: '睡不著，腦中都是故事', late: [outside('看著月亮發呆', 50), home('寫下夢到的故事', 40)] },
  sentimental: { bedtime: at(0), wake: at(8), note: '想著心事睡不著', late: [home('想著心事睡不著', 50), outside('一個人出門吹吹風', 30)] },
  detective: { bedtime: at(0, 30), wake: at(8), note: '覺得夜裡才有線索', late: [outside('夜間巡視找線索', 45), home('整理推理筆記', 45)] },
  mysterious: { bedtime: at(1), wake: at(9), note: '不知道在忙什麼', late: [outside('在夜裡的街上遊蕩', 50), home('點著蠟燭不知道在做什麼', 40)] },
  foodie: { bedtime: at(23, 30), wake: at(7, 30), note: '肚子又餓了', late: [home('煮宵夜', 35), outside('出門找宵夜', 30)] },
  paranoid: { bedtime: at(0), wake: at(7), note: '總覺得外面有動靜', late: [home('半夜檢查門窗', 30), outside('出門看看有沒有人', 20)] },
  romantic: { bedtime: at(23, 30), wake: at(8), note: '想著喜歡的人', late: [home('寫情書', 40), outside('在噴泉邊許願', 25)] },
  // 早睡早起的人：天還沒亮就起床。
  early: { bedtime: at(20, 30), wake: at(5, 30), note: '天還沒亮就起床', late: [], dawn: [outside('晨間散步', 40), home('泡早茶', 40)] },
  sporty: { bedtime: at(21), wake: at(5, 30), note: '天還沒亮就起床', late: [], dawn: [outside('繞小鎮晨跑', 45), home('做伸展操', 25)] },
}

/** 平常人偶爾失眠：熬到 23:30 才睡。 */
export const INSOMNIA: NightHabit = { bedtime: at(23, 30), wake: DEFAULT_WAKE, note: '翻來覆去睡不著', late: [home('起來喝杯熱牛奶', 30), home('在窗邊發呆', 40), outside('睡不著出門走走', 30)] }
/** 每晚每個人失眠的機會（百分比）。 */
export const INSOMNIA_PERCENT = 6

/** 現在是不是大家該睡的時間（21:00–07:00）。 */
export const quietHours = (minutes: number) => {
  const minute = ((minutes % 1440) + 1440) % 1440
  return minute < DEFAULT_WAKE || minute >= DEFAULT_BEDTIME
}

/** 第幾個晚上（21:00 到隔天 21:00 算同一晚；早上醒著的人也算前一晚）。 */
export const nightOf = (minutes: number) => Math.floor((minutes - DEFAULT_BEDTIME) / 1440)

/** 這個人今晚會不會失眠（同一個人同一晚結果固定）。 */
export function sleeplessTonight(residentId: string, night: number): boolean {
  let hash = 0x811c9dc5
  for (const char of `${residentId}:${night}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193)
  return (hash >>> 0) % 100 < INSOMNIA_PERCENT
}

/** 這個人今晚的作息：性格有自己的作息就照性格，不然看今晚會不會失眠；都不是就照大家的作息（null）。 */
export function nightHabitOf(residentId: string, personalityId: string | undefined, minutes: number): NightHabit | null {
  const own = personalityId ? NIGHT_HABITS[personalityId] : undefined
  if (own) return own
  return sleeplessTonight(residentId, nightOf(minutes)) ? INSOMNIA : null
}

/** 照這份作息，現在是不是在睡覺。 */
export function asleepAt(minutes: number, habit: Pick<NightHabit, 'bedtime' | 'wake'> | null): boolean {
  const bedtime = habit?.bedtime ?? DEFAULT_BEDTIME
  const wake = habit?.wake ?? DEFAULT_WAKE
  const minute = ((minutes % 1440) + 1440) % 1440
  return bedtime < wake ? minute >= bedtime && minute < wake : minute >= bedtime || minute < wake
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** 性格卡上的作息標籤：晚睡的寫「晚睡 02:00」，早起的寫「早起 05:30」；照大家作息的沒有標籤。 */
export function sleepTag(personalityId: string): string | null {
  const habit = NIGHT_HABITS[personalityId]
  if (!habit) return null
  return habit.wake < DEFAULT_WAKE ? `早起 ${clock(habit.wake)}` : `晚睡 ${clock(habit.bedtime)}`
}

/** 要看得到天空才做的事。 */
export const SKY = /星星|流星|月亮/

/** 天沒亮就起床、還沒有自己的清晨習慣時做的事。 */
const EARLY_DEFAULT: readonly NightStop[] = [home('早起梳洗', 30)]

/** 現在醒著該做哪一組事：07:00 以前是清晨的事，其他時候是熬夜的事（下雨或沒有街道時只挑室內的）。 */
export function nightStopsAt(habit: NightHabit, minutes: number, canGoOut: boolean, clearSky = true): readonly NightStop[] {
  const minute = ((minutes % 1440) + 1440) % 1440
  const dawn = minute < DEFAULT_WAKE
  const all = dawn ? (habit.dawn?.length ? habit.dawn : EARLY_DEFAULT) : habit.late.length ? habit.late : EARLY_DEFAULT
  const indoor = all.filter(({ where }) => where !== 'outdoor')
  // 陰天、起霧看不到星星和月亮：不出去看天空。
  const fitting = clearSky ? all : all.filter(({ where, action }) => where !== 'outdoor' || !SKY.test(action))
  return canGoOut ? (fitting.length ? fitting : indoor.length ? indoor : all) : indoor.length ? indoor : all
}
