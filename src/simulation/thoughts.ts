/**
 * 沒有 AI 時的內心獨白，盡量照人真的會怎麼想來寫：
 * 先有「觸發」——剛剛親身經歷的事、眼前看到的人、接下來的打算、身體的感覺——
 * 再依性格產生不同的「反應」。同一件事，外向的人想再多聊一點，內向的人擔心自己說錯話。
 * 剛發生的事最容易浮上心頭，所以分量最重；沒什麼事的時候才會想到天氣、時間或口頭禪。
 *
 * 為了盡量不重複：每種情況都有好幾種說法；居民記得最近想過的「句子」和「句型」，
 * 換了名字的同一種句型（例如「不知道某某現在在做什麼？」）短時間內也不會再出現。
 * 全是確定性的規則（不擲骰子）。
 */
import type { Traits } from './personalities'
import type { WeatherKind } from './weather'
import { fitsWeather } from './weatherSense'

/** 最近親身經歷的一件事。seq 是日誌的流水號，想過的事不會再想第二次。 */
export type Experience = { seq: number } & (
  /** said：聊天時說出口的那句話；mine：那句話是不是自己說的。 */
  | { kind: 'chat'; with: string; topic: string; closeness: number; said?: string; mine?: boolean }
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
  /** 這場主題讓人常想到的事。 */
  themeThoughts?: readonly string[]
}

/** key 是句型：同一種句型換了名字、地點，key 還是一樣。 */
export interface Thought { text: string; weight: number; key: string; seq?: number }

/** 記得最近想過的幾句話，這段時間內一字不差的不會再想。 */
export const THOUGHT_MEMORY = 80
/** 記得最近用過的幾種句型，換了名字也先不用。 */
export const PATTERN_MEMORY = 30

const high = (value: number) => value >= 1
const low = (value: number) => value <= -1
const trim = (text: string) => text.replace(/[。！？!?…，、\s]+$/, '')

type Add = (key: string, weight: number, texts: readonly string[], seq?: number) => void

/** 剛經歷的事，依性格會怎麼想。 */
function aboutExperience(event: Experience, traits: Traits, add: (key: string, texts: readonly string[]) => void) {
  switch (event.kind) {
    case 'chat': {
      const { with: who, topic } = event
      if (high(traits.social)) add('chat-out', [`剛剛跟${who}${topic}，聊得真開心，還想再多聊一點。`, `跟${who}一聊就停不下來，時間怎麼過這麼快。`, `下次要找${who}坐下來，好好聊個夠。`])
      else if (low(traits.social)) add('chat-in', [`剛剛跟${who}${topic}……我說的話會不會很奇怪？`, `跟${who}講了好多話，想一個人靜一靜。`, `${who}沒有覺得我很悶吧……`])
      else add('chat', [`剛剛跟${who}${topic}，下次再接著聊。`, `跟${who}說說話，心情輕鬆了一點。`, `${who}懂的事情還真不少。`])
      if (event.said) {
        const said = trim(event.said)
        if (event.mine) add('chat-said', [`剛才跟${who}說『${said}』，不知道聽進去了沒。`, `我那句『${said}』，會不會說得太多了？`])
        else add('chat-heard', [`${who}說『${said}』……還在腦子裡轉。`, `『${said}』——${who}這麼一說，我也有點在意了。`, `${who}那句『${said}』，改天再問清楚一點。`])
      }
      if (event.closeness >= 60) add('chat-close', [`跟${who}真的越來越聊得來了。`, `有${who}這個朋友，真好。`])
      else if (event.closeness < 30) add('chat-new', [`跟${who}還不太熟，不過感覺是個好人。`, `原來${who}是這樣的人，以前都不知道。`])
      if (high(traits.warmth)) add('chat-warm', [`${who}今天看起來精神不錯，那就好。`, `希望${who}今天也過得順利。`])
      return
    }
    case 'quarrel': {
      const who = event.with
      if (high(traits.temper)) add('quarrel-hot', [`${who}剛才那是什麼態度！越想越氣。`, `明明是${who}不對，為什麼要我讓步！`, `不想了不想了，再想又要生${who}的氣。`])
      else if (high(traits.warmth) || low(traits.temper)) add('quarrel-soft', [`剛才對${who}說得太重了……等一下去道個歉吧。`, `${who}現在一定也不好受。`, `跟${who}吵完，自己心裡最難過。`])
      else add('quarrel', [`跟${who}吵了一架，心裡悶悶的。`, '剛才要是少說一句就好了。', `我跟${who}到底是哪裡說不通？`])
      add('quarrel-next', [`下次見到${who}，該怎麼開口才好？`, `要是等一下又遇到${who}，會很尷尬吧。`])
      return
    }
    case 'heard': {
      const { from, text } = event
      if (high(traits.gossip)) add('heard-tell', [`${from}說的那件事——${text}，得趕快告訴別人！`, `${text}？這麼大的消息，憋著太難受了。`])
      else if (low(traits.gossip)) add('heard-keep', [`${text}……這是${from}告訴我的，先放在心裡就好。`, `${from}特地告訴我這件事，還是別到處說。`])
      else add('heard', [`${from}說${text}，是真的嗎？`, `${text}……${from}是從哪裡聽來的呢？`])
      if (high(traits.energy)) add('heard-go', [`${text}？聽起來很有意思，一定要去看看！`, `光聽${from}說不過癮，我要自己去瞧瞧。`])
      else if (high(traits.homebody)) add('heard-stay', [`${text}……還得特地出門，再想想吧。`, `這種事，聽${from}說說就夠了。`])
      else add('heard-maybe', [`${text}……到時候要不要去呢？`, `${from}都這麼說了，去看一下也好。`])
      return
    }
    case 'notice': {
      const { text } = event
      if (high(traits.energy) || high(traits.social)) add('notice-go', [`公告上寫${text}，一定要去湊個熱鬧！`, `${text}？太好了，正想找點事做。`])
      else if (high(traits.homebody)) add('notice-stay', [`公告上寫${text}……要不要去呢，有點懶得出門。`, `${text}……人一定很多吧。`])
      else add('notice', [`公告上寫${text}，先記下來。`, `${text}……鎮長想得還真周到。`])
      add('notice-town', high(traits.gossip) ? ['布告欄有新公告，得趕快去告訴大家！', '這張公告，不知道還有誰沒看到？'] : ['鎮長又貼新公告了，最近鎮上事情真不少。', '還好有路過布告欄，不然就錯過了。'])
      return
    }
    case 'told':
      add('told', high(traits.gossip)
        ? [`又多一個人知道了，${event.to}一定也會說出去吧。`, `${event.to}聽到的時候那個表情，真有趣。`]
        : [`把那件事告訴${event.to}了，不知道會怎麼想。`, `${event.to}聽完好像很在意的樣子。`])
      return
    case 'greet': {
      const who = event.with
      add('greet', high(traits.social) ? [`剛剛遇到${who}，應該停下來多聊兩句的。`, `${who}走得好急，是要去哪裡呢？`]
        : low(traits.social) ? [`${who}跟我打招呼了……我有好好回應嗎？`, `幸好${who}只是打個招呼，沒有要多聊。`]
          : [`路上遇到${who}，打了聲招呼，心情不錯。`, `${who}今天也是老樣子，真讓人安心。`])
      return
    }
    case 'served':
      add('served', [`${event.by}招呼得真周到，下次還要再來。`, `${event.by}每天這樣忙，真辛苦。`, `每次來找${event.by}，都不會空手回去。`])
      return
    case 'serving':
      add('serving', high(traits.diligence)
        ? [`${event.customer}看起來很滿意，這樣忙也值得。`, `下次${event.customer}來，要準備得更周全。`]
        : [`招呼完${event.customer}，可以喘口氣了。`, `${event.customer}還真會挑，花了好一番功夫。`])
      return
    case 'slandered':
      add('slandered', high(traits.temper)
        ? ['要是讓我知道是誰在亂傳，絕對不放過！', '背後說人壞話，算什麼本事！']
        : ['到底是誰在亂說我的事……大家會相信嗎？', '我做錯了什麼，要被這樣說呢？', '清者自清，可是心裡還是好悶。'])
      return
    case 'victim':
      add('victim', ['剛才那件事……到底是誰做的？', '遇到這種事，現在心裡還有點亂。', '幸好有人來幫忙，不然真不知道怎麼辦。'])
      return
    case 'responder':
      add('responder', [`${event.title}——得查個清楚才行。`, '但願鎮上平平安安的。', '這種事要是再發生，大家會不安的。'])
  }
}

/** 把一件經歷寫成一句話，交給 AI 當作「剛剛發生的事」。 */
export function describeExperience(event: Experience): string {
  switch (event.kind) {
    case 'chat': return `剛剛和${event.with}${event.topic}${event.said ? `，${event.mine ? '我' : event.with}說：${trim(event.said)}` : ''}`
    case 'quarrel': return `剛剛和${event.with}吵了一架`
    case 'heard': return `${event.from}告訴我：${event.text}`
    case 'told': return `我把聽到的消息告訴了${event.to}`
    case 'notice': return `在布告欄看到公告：${event.text}`
    case 'greet': return `路上遇到${event.with}，互相打了招呼`
    case 'served': return `剛剛讓${event.by}招呼了一下`
    case 'serving': return `剛剛招呼了客人${event.customer}`
    case 'slandered': return '聽到有人在背後造謠我'
    case 'victim': return '剛才自己遇上了一件麻煩事'
    case 'responder': return `剛去處理了一件事：${event.title}`
  }
}

/** 看到身邊的人會怎麼想。 */
function aboutNearby(person: { name: string; friendship: number }, place: string, traits: Traits, add: Add) {
  const { name } = person
  if (person.friendship < 10) add('near-rival', 5, [`${name}怎麼也在${place}……先裝作沒看到好了。`, `偏偏在這裡遇到${name}，真不巧。`, `${name}應該沒注意到我吧。`])
  else if (person.friendship >= 45) add('near-friend', 5, [`${name}也在${place}，等一下過去說說話。`, `看到${name}在，就覺得安心。`, `${name}在忙嗎？晚點再去打擾好了。`])
  else if (person.friendship < 25) {
    add('near-new', 5, high(traits.social) ? [`那不是${name}嗎？正好趁機認識一下。`, `${name}一個人啊，過去搭個話吧。`]
      : low(traits.social) ? [`${name}也在這裡……要不要打招呼呢，好猶豫。`, `${name}要是看過來怎麼辦，先低頭好了。`]
        : [`${name}也在這裡，還沒好好說過話呢。`, `${name}平常都在做些什麼呢？`])
  } else add('near', 5, [`${name}也在${place}啊，在忙什麼呢？`, `最近常在${place}碰到${name}。`, `${name}看起來心情不錯的樣子。`])
}

const byWeather: Record<WeatherKind, (traits: Traits) => readonly string[]> = {
  sunny: (traits) => high(traits.homebody) ? ['太陽好大，還是屋裡涼快。', '這麼曬，走幾步就流汗了。'] : ['太陽曬得暖暖的，真舒服。', '天這麼藍，心情都跟著亮起來。', '這種天氣最適合把被子拿出來曬。'],
  cloudy: () => ['雲好多，不知道會不會下雨。', '陰陰的天，倒是涼快。', '雲走得好快，等一下會變天嗎？'],
  drizzle: (traits) => high(traits.homebody) ? ['下雨了，正好有理由待在屋裡。', '聽著雨聲，最適合窩著。'] : high(traits.energy) ? ['這點小雨不算什麼，照樣出門！', '淋一點雨也挺痛快的。'] : ['毛毛雨下個不停，早知道帶把傘。', '雨絲細細的，空氣聞起來好清新。', '鞋子有點濕了，回去要晾一晾。'],
  storm: (traits) => high(traits.temper) ? ['這雨也下太大了吧，真煩！', '打什麼雷，嚇人一跳！'] : ['雷打得好響，還是別在外面逗留。', '雨這麼大，晾的衣服收了沒？', '溪水應該漲起來了吧。'],
  fog: () => ['霧好濃，連對面都看不清楚。', '起霧的小鎮，看起來像另一個地方。', '霧裡走路要小心一點。'],
}

/** 身體和時間的感覺。 */
function byBody(minute: number, traits: Traits): readonly string[] {
  if (minute < 510) return low(traits.energy) ? ['好睏……還沒完全醒過來。', '再五分鐘就好，真想這麼說。'] : ['早晨的空氣真好，今天會遇到誰呢？', '新的一天，從哪件事開始好？', '早餐吃得飽飽的，有精神了。']
  if (minute < 660) return ['上午過得好快。', '趁現在腦袋清楚，多做一點事。', '有點渴了，等一下喝杯東西。']
  if (minute < 810) return ['肚子有點餓了，中午吃什麼好呢？', '聞到飯菜香了，是哪一家的？', '吃飽了，有點想睡。']
  if (minute < 930) return high(traits.diligence) ? ['下午了，今天該做的還剩多少？', '午後最容易分心，得撐住。'] : ['下午的風吹得人想打瞌睡。', '這時候來點甜的就好了。', '伸個懶腰，肩膀好僵。']
  if (minute < 1050) return ['太陽開始偏西了。', '一天又過了大半，時間真快。', '走了不少路，腳有點痠。']
  if (minute < 1170) return low(traits.energy) || high(traits.homebody) ? ['走了一天，好想回家躺著。', '今天差不多了，剩下的明天再說。'] : ['天色暗下來了，今天過得還不錯。', '晚餐想吃點熱的。', '傍晚的小鎮特別安靜。']
  return ['燈都亮起來了。', '回想起來，今天發生了不少事。', '晚上的風涼涼的，該回家了。']
}

/** 對手上正在做的事的感覺。 */
function byDoing(context: ThoughtContext): readonly string[] {
  const { traits, action, place } = context
  if (context.home) {
    return high(traits.homebody) ? ['果然還是家裡最好，真不想出門。', '窩在家裡，時間都慢下來了。', '家裡的味道最讓人放鬆。']
      : low(traits.homebody) ? ['在家待不住，等一下出去走走。', '屋裡太安靜了，外面有什麼新鮮事嗎？']
        : ['回到家，總算可以放鬆一下。', '家裡好像該整理一下了。', '窗外的光照進來，剛剛好。']
  }
  if (context.activity === 'working') {
    return high(traits.diligence) ? [`${action}，還可以做得更仔細一點。`, `把${place}顧好，是我的責任。`, '這個步驟要是再快一點就好了。']
      : low(traits.diligence) ? [`${action}……差不多就好了吧。`, '什麼時候才能休息呢？', `${place}今天要是沒什麼人就好了。`]
        : [`專心${action}，時間過得特別快。`, `${place}今天的客人不知道多不多。`, '手上的事做完，要去哪裡走走呢？']
  }
  if (context.activity === 'resting') return [`在${place}歇一會兒，腦袋也跟著空下來。`, '坐下來才發現腳有點痠。', '什麼都不做的時間，也是需要的。']
  return high(traits.social) ? [`${place}今天有誰在呢？`, `來${place}總會遇到認識的人。`]
    : [`${place}的氣氛，待著挺舒服的。`, `每次來${place}，都會發現一點新東西。`, `${place}還是老樣子，真好。`]
}

/** 性格讓人平常會冒出來的念頭。 */
function byNature(traits: Traits, add: Add) {
  if (high(traits.social)) add('nature-social', 1, ['一個人太安靜了，找誰說說話呢？', '今天要跟三個人以上說到話才行。', '鎮上的人我都想多認識一點。'])
  if (low(traits.social)) add('nature-quiet', 1, ['人少的地方比較自在。', '今天說的話已經夠多了。', '安安靜靜地待著就很好。'])
  if (high(traits.warmth)) add('nature-warm', 1, ['大家今天都還好嗎？', '有誰需要幫忙的話，希望會來找我。', '能讓誰笑一下，今天就值得了。'])
  if (low(traits.warmth)) add('nature-cool', 1, ['別人的事，還是少管比較好。', '客套話說多了真累。'])
  if (high(traits.temper)) add('nature-temper', 1, ['冷靜冷靜，別又為小事發火。', '有些人做事真的讓人看不下去。'])
  if (low(traits.temper)) add('nature-calm', 1, ['急也沒用，慢慢來吧。', '沒什麼事值得生氣的。'])
  if (high(traits.gossip)) add('nature-gossip', 1, ['最近鎮上有沒有什麼新鮮事？', '好久沒聽到有趣的消息了。', '誰跟誰最近走得很近呢？'])
  if (low(traits.gossip)) add('nature-discreet', 1, ['有些話，聽過就算了。', '別人的事不該由我來說。'])
  if (high(traits.energy)) add('nature-energy', 1, ['坐不住，想出去動一動。', '還有哪裡沒去過呢？', '今天精神特別好！'])
  if (low(traits.energy)) add('nature-slow', 1, ['不急不急，慢慢走就好。', '能坐著就不要站著。', '今天也省著點力氣用。'])
  if (high(traits.diligence)) add('nature-diligent', 1, ['事情不做完，心裡不踏實。', '今天的進度還算可以。', '偷懶的話，明天會更累。'])
  if (low(traits.diligence)) add('nature-idle', 1, ['事情放著，又不會跑掉。', '認真就輸了。'])
  if (high(traits.homebody)) add('nature-home', 1, ['不知道家裡的窗戶關了沒。', '好想早點回家。', '外面再好，也沒有家裡舒服。'])
  if (low(traits.homebody)) add('nature-roam', 1, ['今天要不要繞遠一點的路？', '鎮外面是什麼樣子呢？'])
}

/** 當下所有想得到的事，連同多容易浮上心頭。 */
export function thoughtCandidates(context: ThoughtContext): Thought[] {
  const { traits } = context
  const thoughts: Thought[] = []
  const add: Add = (key, weight, texts, seq) => texts.forEach((text, index) => thoughts.push({ text, weight, key: `${key}#${index}`, ...(seq === undefined ? {} : { seq }) }))
  // 剛發生的事最佔心思，越新的越重。
  context.experiences.forEach((event, index) => aboutExperience(event, traits, (key, texts) => add(key, Math.max(4, 9 - index * 2), texts, event.seq)))
  for (const person of context.nearby.slice(0, 2)) aboutNearby(person, context.place, traits, add)
  if (context.upcoming) {
    const { text, inMinutes } = context.upcoming
    add(inMinutes <= 60 ? 'upcoming-now' : 'upcoming', 6, inMinutes <= 60
      ? [`${text}——時間快到了，該準備過去了。`, `${text}，再不出發就要遲到了。`]
      : [`${text}，別忘了，還有一點時間。`, `${text}……在那之前先把手上的事做完。`])
  }
  if (context.nextPlace) {
    const next = context.nextPlace
    add('next', 3, high(traits.diligence) ? [`動作快一點，接下來還要去${next}。`, `照這個速度，到${next}剛剛好。`]
      : low(traits.energy) ? [`等一下還要去${next}……有點懶得動。`, `${next}可不可以明天再去啊。`]
        : [`這邊結束以後，就去${next}。`, `待會到${next}，要先做什麼呢？`, `差不多該往${next}走了。`])
  }
  add('doing', 3, byDoing(context))
  add('body', 2, byBody(context.minuteOfDay, traits))
  if (context.weather && (context.outdoors || context.weather === 'drizzle' || context.weather === 'storm')) add(`weather-${context.weather}`, 2, byWeather[context.weather](traits))
  if (context.friend && !context.nearby.some(({ name }) => name === context.friend)) {
    const friend = context.friend
    add('friend', 2, [`不知道${friend}現在在做什麼？`, `好久沒跟${friend}好好聊聊了。`, `這件事，${friend}會怎麼看呢？`, `下次要帶點什麼給${friend}才好。`])
  }
  if (context.rival) add('rival', 1, high(traits.warmth) ? [`跟${context.rival}是不是該好好談一談？`, `${context.rival}其實也沒那麼壞吧。`] : [`希望今天別遇到${context.rival}。`, `想到${context.rival}就頭痛。`])
  if (context.news) add('news', 2, [`${context.news}……這件事一直在腦子裡轉。`, `${context.news}，大家都知道了嗎？`])
  // 這場的主題一直在大家心上。
  if (context.themeThoughts?.length) add('theme', 3, context.themeThoughts)
  byNature(traits, add)
  context.own.forEach((text, index) => thoughts.push({ text, weight: 2, key: `own#${index}` }))
  // 想的事要和天氣、時間對得上（陰天不會想「曬太陽真舒服」）。
  return thoughts.filter(({ text }) => fitsWeather(text, context.weather, context.minuteOfDay))
}

/**
 * 挑一件事來想：分量越重越容易被挑到。
 * 先找「句子」和「句型」最近都沒用過的；找不到就只要求句子沒用過；再找不到才從頭再來。
 */
export function pickThought(context: ThoughtContext, recent: readonly string[], roll: number, recentKeys: readonly string[] = []): Thought | null {
  const all = thoughtCandidates(context)
  const unsaid = all.filter(({ text }) => !recent.includes(text))
  const novel = unsaid.filter(({ key }) => !recentKeys.includes(key))
  const list = novel.length ? novel : unsaid.length ? unsaid : all
  const total = list.reduce((sum, { weight }) => sum + weight, 0)
  if (!total) return null
  let rest = roll % total
  for (const thought of list) {
    if (rest < thought.weight) return thought
    rest -= thought.weight
  }
  return list[list.length - 1]
}
