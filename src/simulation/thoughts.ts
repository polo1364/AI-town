/**
 * 沒有 AI 時的內心獨白，盡量照人真的會怎麼想來寫：
 * 先有「觸發」——剛剛親身經歷的事、眼前看到的人、接下來的打算、身體的感覺——
 * 再依性格產生不同的「反應」。同一件事，外向的人想再多聊一點，內向的人擔心自己說錯話。
 * 剛發生的事最容易浮上心頭，所以分量最重；沒什麼事的時候才會想到天氣、時間或口頭禪。
 * 全是確定性的規則（不擲骰子）。
 */
import type { Traits } from './personalities'
import type { WeatherKind } from './weather'

/** 最近親身經歷的一件事。seq 是日誌的流水號，想過的事不會再想第二次。 */
export type Experience = { seq: number } & (
  | { kind: 'chat'; with: string; topic: string; closeness: number }
  | { kind: 'quarrel'; with: string }
  | { kind: 'heard'; from: string; text: string }
  | { kind: 'told'; to: string }
  | { kind: 'notice'; text: string }
  | { kind: 'greet'; with: string }
  | { kind: 'served'; by: string }
  | { kind: 'serving'; customer: string }
  | { kind: 'slandered' }
  | { kind: 'victim' }
  | { kind: 'responder'; title: string }
)

export interface ThoughtContext {
  /** 一天中的第幾分鐘（0～1439）。 */
  minuteOfDay: number
  activity: string
  /** 正在做的事（例如「整理書架」）。 */
  action: string
  /** 人在哪裡（場景名稱）。 */
  place: string
  /** 人在戶外（在屋裡不會想到太陽、雲和霧，只聽得到雨聲）。 */
  outdoors?: boolean
  /** 是不是在自己家。 */
  home: boolean
  weather?: WeatherKind
  traits: Traits
  /** 這種性格的口頭禪。 */
  own: readonly string[]
  /** 最近親身經歷、還沒想過的事。 */
  experiences: readonly Experience[]
  /** 就在身邊的人，和跟他們的交情。 */
  nearby: readonly { name: string; friendship: number }[]
  /** 接下來要去的地方。 */
  nextPlace?: string
  /** 快到時間的消息（幾分鐘後）。 */
  upcoming?: { text: string; inMinutes: number }
  /** 最要好的朋友的名字。 */
  friend?: string
  /** 最合不來的人的名字。 */
  rival?: string
  /** 最近聽到的一則消息。 */
  news?: string
}

export interface Thought { text: string; weight: number; seq?: number }

/** 記得最近想過的幾句，短時間內不再想一樣的。 */
export const THOUGHT_MEMORY = 12

const high = (value: number) => value >= 1
const low = (value: number) => value <= -1

/** 剛經歷的事，依性格會怎麼想。 */
function aboutExperience(event: Experience, traits: Traits): string[] {
  switch (event.kind) {
    case 'chat': {
      const lines = high(traits.social) ? [`剛剛跟${event.with}${event.topic}，聊得真開心，還想再多聊一點。`]
        : low(traits.social) ? [`剛剛跟${event.with}${event.topic}……我說的話會不會很奇怪？`, `跟${event.with}講了好多話，想一個人靜一靜。`]
          : [`剛剛跟${event.with}${event.topic}，下次再接著聊。`]
      if (event.closeness >= 60) lines.push(`跟${event.with}真的越來越聊得來了。`)
      else if (event.closeness < 30) lines.push(`跟${event.with}還不太熟，不過感覺是個好人。`)
      if (high(traits.warmth)) lines.push(`${event.with}今天看起來精神不錯，那就好。`)
      return lines
    }
    case 'quarrel':
      return [
        high(traits.temper) ? `${event.with}剛才那是什麼態度！越想越氣。`
          : high(traits.warmth) || low(traits.temper) ? `剛才對${event.with}說得太重了……等一下去道個歉吧。`
            : `跟${event.with}吵了一架，心裡悶悶的。`,
        `下次見到${event.with}，該怎麼開口才好？`,
      ]
    case 'heard':
      return [
        high(traits.gossip) ? `${event.from}說的那件事——${event.text}，得趕快告訴別人！`
          : low(traits.gossip) ? `${event.text}……這是${event.from}告訴我的，先放在心裡就好。`
            : `${event.from}說${event.text}，是真的嗎？`,
        high(traits.energy) ? `${event.text}？聽起來很有意思，一定要去看看！`
          : high(traits.homebody) ? `${event.text}……還得特地出門，再想想吧。`
            : `${event.text}……到時候要不要去呢？`,
      ]
    case 'notice':
      return [
        high(traits.energy) || high(traits.social) ? `公告上寫${event.text}，一定要去湊個熱鬧！`
          : high(traits.homebody) ? `公告上寫${event.text}……要不要去呢，有點懶得出門。`
            : `公告上寫${event.text}，先記下來。`,
        high(traits.gossip) ? '布告欄有新公告，得趕快去告訴大家！' : '鎮長又貼新公告了，最近鎮上事情真不少。',
      ]
    case 'told':
      return [high(traits.gossip) ? `又多一個人知道了，${event.to}一定也會說出去吧。` : `把那件事告訴${event.to}了，不知道會怎麼想。`]
    case 'greet':
      return [high(traits.social) ? `剛剛遇到${event.with}，應該停下來多聊兩句的。`
        : low(traits.social) ? `${event.with}跟我打招呼了……我有好好回應嗎？`
          : `路上遇到${event.with}，打了聲招呼，心情不錯。`]
    case 'served':
      return [`${event.by}招呼得真周到，下次還要再來。`]
    case 'serving':
      return [high(traits.diligence) ? `${event.customer}看起來很滿意，這樣忙也值得。` : `招呼完${event.customer}，可以喘口氣了。`]
    case 'slandered':
      return [high(traits.temper) ? '要是讓我知道是誰在亂傳，絕對不放過！' : '到底是誰在亂說我的事……大家會相信嗎？']
    case 'victim':
      return ['剛才那件事……到底是誰做的？', '遇到這種事，現在心裡還有點亂。']
    case 'responder':
      return [`${event.title}——得查個清楚才行。`, '但願鎮上平平安安的。']
  }
}

/** 看到身邊的人會怎麼想。 */
function aboutNearby(person: { name: string; friendship: number }, place: string, traits: Traits): string {
  if (person.friendship < 10) return `${person.name}怎麼也在${place}……先裝作沒看到好了。`
  if (person.friendship >= 45) return `${person.name}也在${place}，等一下過去說說話。`
  if (person.friendship < 25) {
    return high(traits.social) ? `那不是${person.name}嗎？正好趁機認識一下。`
      : low(traits.social) ? `${person.name}也在這裡……要不要打招呼呢，好猶豫。`
        : `${person.name}也在這裡，還沒好好說過話呢。`
  }
  return `${person.name}也在${place}啊，在忙什麼呢？`
}

const byWeather: Record<WeatherKind, (traits: Traits) => string> = {
  sunny: (traits) => high(traits.homebody) ? '太陽好大，還是屋裡涼快。' : '太陽曬得暖暖的，真舒服。',
  cloudy: () => '雲好多，不知道會不會下雨。',
  drizzle: (traits) => high(traits.homebody) ? '下雨了，正好有理由待在屋裡。' : high(traits.energy) ? '這點小雨不算什麼，照樣出門！' : '毛毛雨下個不停，早知道帶把傘。',
  storm: (traits) => high(traits.temper) ? '這雨也下太大了吧，真煩！' : '雷打得好響，還是別在外面逗留。',
  fog: () => '霧好濃，連對面都看不清楚。',
}

/** 身體和時間的感覺。 */
function byBody(minute: number, traits: Traits): string {
  if (minute < 600) return low(traits.energy) ? '好睏……還沒完全醒過來。' : '早晨的空氣真好，今天會遇到誰呢？'
  if (minute < 810) return '肚子有點餓了，中午吃什麼好呢？'
  if (minute < 1020) return high(traits.diligence) ? '下午了，今天該做的還剩多少？' : '下午的風吹得人想打瞌睡。'
  return low(traits.energy) || high(traits.homebody) ? '走了一天，好想回家躺著。' : '天色暗下來了，今天過得還不錯。'
}

/** 對手上正在做的事的感覺。 */
function byDoing(context: ThoughtContext): string {
  const { traits, action, place } = context
  if (context.home) return high(traits.homebody) ? '果然還是家裡最好，真不想出門。' : low(traits.homebody) ? '在家待不住，等一下出去走走。' : '回到家，總算可以放鬆一下。'
  if (context.activity === 'working') return high(traits.diligence) ? `${action}，還可以做得更仔細一點。` : low(traits.diligence) ? `${action}……差不多就好了吧。` : `專心${action}，時間過得特別快。`
  if (context.activity === 'resting') return `在${place}歇一會兒，腦袋也跟著空下來。`
  return high(traits.social) ? `${place}今天有誰在呢？` : `${place}的氣氛，待著挺舒服的。`
}

/** 當下所有想得到的事，連同多容易浮上心頭。 */
export function thoughtCandidates(context: ThoughtContext): Thought[] {
  const { traits } = context
  const thoughts: Thought[] = []
  // 剛發生的事最佔心思，越新的越重。
  context.experiences.forEach((event, index) => {
    for (const text of aboutExperience(event, traits)) thoughts.push({ text, weight: Math.max(4, 9 - index * 2), seq: event.seq })
  })
  for (const person of context.nearby.slice(0, 2)) thoughts.push({ text: aboutNearby(person, context.place, traits), weight: 5 })
  if (context.upcoming) {
    const { text, inMinutes } = context.upcoming
    thoughts.push({ text: inMinutes <= 60 ? `${text}——時間快到了，該準備過去了。` : `${text}，別忘了，還有一點時間。`, weight: 6 })
  }
  if (context.nextPlace) {
    thoughts.push({
      text: high(traits.diligence) ? `動作快一點，接下來還要去${context.nextPlace}。`
        : low(traits.energy) ? `等一下還要去${context.nextPlace}……有點懶得動。`
          : `這邊結束以後，就去${context.nextPlace}。`,
      weight: 3,
    })
  }
  thoughts.push({ text: byDoing(context), weight: 3 })
  thoughts.push({ text: byBody(context.minuteOfDay, traits), weight: 2 })
  if (context.weather && (context.outdoors || context.weather === 'drizzle' || context.weather === 'storm')) thoughts.push({ text: byWeather[context.weather](traits), weight: 2 })
  if (context.friend && !context.nearby.some(({ name }) => name === context.friend)) {
    thoughts.push({ text: `不知道${context.friend}現在在做什麼？`, weight: 2 }, { text: `好久沒跟${context.friend}好好聊聊了。`, weight: 1 })
  }
  if (context.rival) thoughts.push({ text: high(traits.warmth) ? `跟${context.rival}是不是該好好談一談？` : `希望今天別遇到${context.rival}。`, weight: 1 })
  if (context.news) thoughts.push({ text: `${context.news}……這件事一直在腦子裡轉。`, weight: 2 })
  for (const text of context.own) thoughts.push({ text, weight: 2 })
  return thoughts
}

/** 挑一件最近沒想過的事：分量越重越容易被挑到；全都想過了就從頭再來。 */
export function pickThought(context: ThoughtContext, recent: readonly string[], roll: number): Thought | null {
  const all = thoughtCandidates(context)
  const fresh = all.filter(({ text }) => !recent.includes(text))
  const list = fresh.length ? fresh : all
  const total = list.reduce((sum, { weight }) => sum + weight, 0)
  if (!total) return null
  let rest = roll % total
  for (const thought of list) {
    if (rest < thought.weight) return thought
    rest -= thought.weight
  }
  return list[list.length - 1]
}
