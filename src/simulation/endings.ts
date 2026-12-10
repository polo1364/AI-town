import { friendshipOf, initialFriendships, type ResidentStats } from './interactions'
import { NEUTRAL_TRAITS, type Traits } from './personalities'
import { dayOf } from './plans'
import { allResidentDefinitions, MAYOR_ID, renameText } from './residents'
import { TIERED_ENDINGS } from './themeEndings'
import type { TownSimulationState } from './townSimulation'

/**
 * 小鎮的結局：一場有天數的遊戲，在最後一天晚上 22:00 看看小鎮變成什麼樣子。
 * 居民的性格組合不同，聊天、吵架、傳消息的多寡就不同，結局也就不同。
 */

/** 最後一天幾點結算（一天中的分鐘數）。 */
export const ENDING_MINUTE = 1320
export const GAME_LENGTHS = [3, 5, 7, 14] as const

export interface TownMetrics {
  days: number
  residents: number
  /** 小鎮居民彼此交情的平均。 */
  averageFriendship: number
  chats: number
  quarrels: number
  told: number
  greetings: number
  impulses: number
  /** 造謠、惡作劇、偷東西的次數。 */
  schemes: number
  bestPair: { ids: [string, string]; value: number } | null
  worstPair: { ids: [string, string]; value: number } | null
  /** 最孤單的人：和誰都不熟（只看至少住了兩天的人）。 */
  loneliest: { id: string; best: number } | null
  mostChats: { id: string; count: number } | null
  mostQuarrels: { id: string; count: number } | null
  mostTold: { id: string; count: number } | null
  /** 最常使壞的人。 */
  mostSchemes: { id: string; count: number } | null
  /** 小鎮居民特質的平均。 */
  traits: Traits
}

export interface TownEnding {
  id: string
  emoji: string
  title: string
  text: string
}

/** 這場遊戲是不是該結算了。 */
export function endingDue(state: Pick<TownSimulationState, 'gameDays' | 'timeMinutes'>): boolean {
  if (!state.gameDays) return false
  const lastDay = state.gameDays - 1
  const day = dayOf(state.timeMinutes)
  return day > lastDay || (day === lastDay && state.timeMinutes % 1440 >= ENDING_MINUTE)
}

const top = (stats: Record<string, ResidentStats>, ids: string[], key: keyof ResidentStats) => {
  let best: { id: string; count: number } | null = null
  for (const id of ids) {
    const count = stats[id]?.[key] ?? 0
    if (count > 0 && (!best || count > best.count)) best = { id, count }
  }
  return best
}

export function townMetrics(state: TownSimulationState): TownMetrics {
  const ids = state.residents.filter(({ id }) => id !== MAYOR_ID).map(({ id }) => id)
  const stats = state.stats ?? {}
  let total = 0, pairs = 0
  let bestPair: TownMetrics['bestPair'] = null, worstPair: TownMetrics['worstPair'] = null
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const value = friendshipOf(state, ids[i], ids[j])
      total += value; pairs += 1
      if (!bestPair || value > bestPair.value) bestPair = { ids: [ids[i], ids[j]], value }
      if (!worstPair || value < worstPair.value) worstPair = { ids: [ids[i], ids[j]], value }
    }
  }
  let loneliest: TownMetrics['loneliest'] = null
  for (const resident of state.residents) {
    if (resident.id === MAYOR_ID) continue
    if (resident.arrivedAt !== undefined && state.timeMinutes - resident.arrivedAt < 2880) continue
    const best = Math.max(0, ...ids.filter((other) => other !== resident.id).map((other) => friendshipOf(state, resident.id, other)))
    if (!loneliest || best < loneliest.best) loneliest = { id: resident.id, best }
  }
  const sum = (key: keyof ResidentStats) => ids.reduce((count, id) => count + (stats[id]?.[key] ?? 0), 0)
  const traits = { ...NEUTRAL_TRAITS }
  for (const id of ids) for (const key of Object.keys(traits) as Array<keyof Traits>) traits[key] += (state.traits?.[id]?.[key] ?? 0) / Math.max(1, ids.length)
  return {
    days: Math.max(1, state.gameDays ?? dayOf(state.timeMinutes) + 1),
    residents: ids.length,
    averageFriendship: pairs ? total / pairs : 0,
    // 聊天、吵架每次兩個人各記一次。
    chats: Math.round(sum('chats') / 2), quarrels: Math.round(sum('quarrels') / 2),
    told: sum('told'), greetings: sum('greetings'), impulses: sum('impulses'), schemes: sum('schemes'),
    bestPair, worstPair, loneliest,
    mostChats: top(stats, ids, 'chats'), mostQuarrels: top(stats, ids, 'quarrels'), mostTold: top(stats, ids, 'told'), mostSchemes: top(stats, ids, 'schemes'),
    traits,
  }
}

/** 依小鎮的樣子挑一個結局；越特別的結局越先檢查。 */
export function townEnding(metrics: TownMetrics, nameOf: (id: string) => string = (id) => id): TownEnding {
  const perDay = (count: number) => count / metrics.days
  const { averageFriendship: average, traits } = metrics
  if (perDay(metrics.quarrels) >= 1.5) return {
    id: 'feud', emoji: '⚡', title: '吵吵鬧鬧的小鎮',
    text: `這幾天小鎮一共吵了 ${metrics.quarrels} 次架。街上常聽到拌嘴聲，大家見了面都有點尷尬……不過吵完了，日子還是要過下去。`,
  }
  if (metrics.mostSchemes && (perDay(metrics.schemes) >= 1.5 || (traits.malice >= 0.5 && metrics.schemes >= 2))) return average < 35 ? {
    id: 'shadow', emoji: '🦹', title: '壞人當道的小鎮',
    text: `這幾天鎮上一共發生了 ${metrics.schemes} 次造謠、惡作劇和偷竊，帶頭的就是${nameOf(metrics.mostSchemes.id)}。大家開始互相猜疑，晚上家家戶戶都把門鎖得緊緊的。`,
  } : {
    id: 'united', emoji: '🛡️', title: '壞人也拆不散的小鎮',
    text: `${nameOf(metrics.mostSchemes.id)}三番兩次造謠、使壞，但大家感情好，謠言傳不了多遠。到最後，反而沒人再理會那些壞話了。`,
  }
  if (average >= 42 && perDay(metrics.quarrels) <= 0.5) return {
    id: 'family', emoji: '🏡', title: '像一家人的小鎮',
    text: '大家越來越熟，見面就停下來聊天，誰家有事全鎮都會來幫忙。晨光小鎮成了一個大家庭。',
  }
  if (average < 27 && perDay(metrics.chats) < 10) return {
    id: 'lonely', emoji: '🍂', title: '冷清的小鎮',
    text: '每個人都過著自己的日子，很少停下來說話。街上安安靜靜的，好像少了點什麼。',
  }
  if (metrics.loneliest && metrics.loneliest.best < 18) return {
    id: 'leaving', emoji: '🧳', title: '有人收拾了行李',
    text: `${nameOf(metrics.loneliest.id)}在鎮上始終交不到朋友，最後一晚默默收拾了行李，說想去別的地方看看。`,
  }
  if (traits.gossip >= 0.8 || perDay(metrics.told) >= 4) return {
    id: 'gossip', emoji: '📢', title: '消息滿天飛',
    text: '鎮上沒有祕密：早上發生的事，中午全鎮都知道了，晚上還多了三個版本。',
  }
  if (traits.diligence >= 0.7) return {
    id: 'thriving', emoji: '🌾', title: '興旺的小鎮',
    text: '每間店都準時開門、忙到很晚。小鎮的生意越來越好，連外地人都聽說了晨光小鎮。',
  }
  if (traits.energy + traits.diligence <= -1) return {
    id: 'slow', emoji: '☕', title: '慢活小鎮',
    text: '店常常晚開、早關，大家寧可在噴泉邊曬太陽。日子過得很慢，但每個人都很自在。',
  }
  if (perDay(metrics.chats) >= 24) return {
    id: 'lively', emoji: '🎉', title: '熱熱鬧鬧的小鎮',
    text: `這幾天大家一共聊了 ${metrics.chats} 次天，街上總是有說有笑，連路過的小鳥都覺得熱鬧。`,
  }
  if (metrics.bestPair && metrics.bestPair.value >= 95) return {
    id: 'pair', emoji: '💞', title: '形影不離的兩個人',
    text: `小鎮平平靜靜，倒是${nameOf(metrics.bestPair.ids[0])}和${nameOf(metrics.bestPair.ids[1])}好得形影不離，走到哪都看得到他們一起。`,
  }
  return {
    id: 'calm', emoji: '🌤️', title: '平凡安穩的日子',
    text: '沒有什麼大事發生，大家照自己的步調過日子。平凡，就是晨光小鎮最好的樣子。',
  }
}

/** 這場主題的結果（結局畫面上多一段）。 */
export interface ThemeOutcome { emoji: string; title: string; text: string }

/**
 * 照這幾天實際發生的事評主題的結果。分數用「每人每天」算，人多人少、玩幾天都比得起來。
 * 沒有主題就回傳 null。
 */
export function themeOutcome(state: TownSimulationState, metrics: TownMetrics, nameOf: (id: string) => string = (id) => id): ThemeOutcome | null {
  // 小說劇場：不評分，告訴大家這齣戲演完了（劇中名字不能被換掉，所以不走 renameText）。
  if (state.story) {
    const { pack } = state.story
    return { emoji: pack.emoji, title: `《${pack.title}》全劇終`, text: `${pack.cast.map(({ name }) => name).join('、')}這 ${pack.chapters.length} 天演完了第 ${pack.source.volume} 集的 ${pack.chapters.length} 章，一路上聊了 ${metrics.chats} 次。和原著比起來演得像不像，就交給你來評斷了。` }
  }
  const outcome = rawThemeOutcome(state, metrics, nameOf)
  // 結局裡寫死的「阿正」「阿辰」換成這場遊戲做那個職業的人。
  return outcome && { ...outcome, title: renameText(outcome.title), text: renameText(outcome.text) }
}

function rawThemeOutcome(state: TownSimulationState, metrics: TownMetrics, nameOf: (id: string) => string): ThemeOutcome | null {
  const theme = state.theme
  if (!theme) return null
  const progress = state.themeProgress ?? {}
  const count = (key: string) => progress[key] ?? 0
  const perResidentDay = (value: number) => value / Math.max(1, metrics.residents) / Math.max(1, metrics.days)
  const ids = state.residents.filter(({ id }) => id !== MAYOR_ID).map(({ id }) => id)
  /** 為主題跑最多趟的人。 */
  const champion = () => ids.map((id) => ({ id, count: count(`errand:${id}`) })).sort((left, right) => right.count - left.count)[0] as { id: string; count: number } | undefined
  switch (theme.id) {
    case 'festival': {
      const score = perResidentDay(count('talks') + 2 * count('errands'))
      if (score >= 2) return { emoji: '🎆', title: '祭典辦得熱鬧非凡', text: `大家這幾天聊了 ${count('talks')} 次祭典、跑去幫忙 ${count('errands')} 趟。祭典那晚噴泉廣場擠滿了人，燈籠一路亮到深夜。` }
      if (score >= 1.2) return { emoji: '🏮', title: '溫馨的小祭典', text: `雖然人手不多，大家還是湊出了一場小小的祭典（聊了 ${count('talks')} 次、幫忙 ${count('errands')} 趟）。不算盛大，但每個人都玩得很開心。` }
      return { emoji: '🌧️', title: '祭典延期了', text: `大家各忙各的，祭典的事一直沒人接手（只幫忙了 ${count('errands')} 趟）。鎮長嘆了口氣，貼出公告：祭典改到明年再辦。` }
    }
    case 'romance': {
      const pairs = Object.entries(state.friendships).filter(([key, value]) => value >= 70 && key.split(':').every((id) => ids.includes(id))).length
      // 看這個春天「變得最親近」的一對，而不是本來就是老朋友的那對。
      const start = initialFriendships(allResidentDefinitions)
      let best: { ids: [string, string]; grown: number; value: number } | null = null
      for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
          const value = friendshipOf(state, ids[i], ids[j])
          const grown = value - friendshipOf({ friendships: start }, ids[i], ids[j])
          if (!best || grown > best.grown) best = { ids: [ids[i], ids[j]], grown, value }
        }
      }
      if (best && best.value >= 85 && best.grown >= 45) return { emoji: '💑', title: `${nameOf(best.ids[0])}和${nameOf(best.ids[1])}在一起了`, text: `這個春天，${nameOf(best.ids[0])}和${nameOf(best.ids[1])}從普通鄰居變得形影不離，最後終於有人鼓起勇氣說出心裡的話。${pairs >= 6 ? `鎮上還有 ${pairs} 對越走越近，整個小鎮都是甜甜的味道。` : '大家都說早就看出來了。'}` }
      if (pairs >= 3) return { emoji: '💐', title: '曖昧的春天', text: `鎮上有 ${pairs} 對越來越要好，卻沒有人先開口。也許，下一個春天就會有好消息。` }
      return { emoji: '🍃', title: '春天過去了', text: '大家忙著過日子，春天就這樣過去了。戀愛沒有發生，但友情還在。' }
    }
    case 'mystery': {
      const culprit = metrics.mostSchemes
      if (count('caught') >= 3 && culprit) return { emoji: '🕵️', title: `真相大白：是${nameOf(culprit.id)}`, text: `這幾天一共發生 ${count('cases')} 起失竊和惡作劇，阿正破了 ${count('solved')} 件，抓到犯人 ${count('caught')} 次。帶頭的${nameOf(culprit.id)}再也藏不住了。` }
      if (count('caught') > 0 && culprit) return { emoji: '🧩', title: '抓到了一些，但還沒完', text: `${count('cases')} 起案子裡，阿正抓到犯人 ${count('caught')} 次，大家開始懷疑${nameOf(culprit.id)}。不過證據還不夠，鎮上還是有點不安。` }
      if (count('cases') > 0 && count('solved') / count('cases') >= 0.7) return { emoji: '🔎', title: '案子大多破了', text: `${count('cases')} 起案子破了 ${count('solved')} 件，東西大多找了回來。只是，到底有沒有幕後的人，始終沒有答案。` }
      return { emoji: '❓', title: '成了懸案', text: `${count('cases')} 起案子只破了 ${count('solved')} 件。到現在，大家晚上還是會多檢查一次門窗。` }
    }
    case 'shop': {
      const score = perResidentDay(count('errands'))
      if (score >= 0.8) return { emoji: '🎊', title: '雜貨鋪撐下來了', text: `大家這幾天去雜貨鋪捧場 ${count('errands')} 趟，阿辰的店重新熱鬧起來，門口還多了一張「謝謝大家」的手寫紙條。` }
      if (score >= 0.4) return { emoji: '🧺', title: '雜貨鋪勉強撐著', text: `雜貨鋪多了一些客人（捧場 ${count('errands')} 趟），暫時不用關門。不過阿辰說，還得再想想辦法。` }
      return { emoji: '🔒', title: '雜貨鋪拉下了鐵門', text: `只有 ${count('errands')} 趟捧場，雜貨鋪終究撐不下去。最後一天，阿辰把招牌拆下來，大家才發覺少了什麼。` }
    }
    case 'election': {
      const popularity = ids.map((id) => ({ id, value: ids.filter((other) => other !== id).reduce((sum, other) => sum + friendshipOf(state, id, other), 0) / Math.max(1, ids.length - 1) }))
        .sort((left, right) => right.value - left.value)
      const [winner, runner] = popularity
      if (!winner) return null
      const close = runner && winner.value - runner.value < 3
      return { emoji: '🗳️', title: `${nameOf(winner.id)}當選新鎮長`, text: `${nameOf(winner.id)}靠著和大家最好的交情當選了${runner ? close ? `，和${nameOf(runner.id)}只差一點點，開票時大家都捏了一把冷汗` : `，${nameOf(runner.id)}拿下第二` : ''}。卸任的鎮長笑著把圓框眼鏡擦了擦，說小鎮交給你了。` }
    }
    case 'storm': {
      const handled = Object.values(state.incidentsHandled ?? {}).reduce((sum, value) => sum + value, 0)
      if (metrics.averageFriendship >= 22) return { emoji: '🌈', title: '大家一起平安度過', text: `暴風雨那天，鄰居們互相照應，消防員和警察處理了 ${handled} 件事。雨停之後，天邊掛起了一道彩虹。` }
      return { emoji: '🪵', title: '暴風雨留下了傷痕', text: `暴風雨過後，有些人家還在收拾（一共處理了 ${handled} 件事）。大家各自躲在家裡，誰也沒顧上誰。` }
    }
    case 'cooking': {
      const best = champion()
      if (best && best.count >= 5 && perResidentDay(count('errands')) >= 0.6) return { emoji: '🏆', title: `${nameOf(best.id)}奪下美食大賽冠軍`, text: `大家為了比賽跑了 ${count('errands')} 趟雜貨鋪，${nameOf(best.id)}最拚，前前後後挑了 ${best.count} 次食材。端上桌的那道菜，評審吃完只說了一句：「再來一盤。」` }
      if (count('errands') > 0) return { emoji: '🍲', title: '一場溫馨的家常菜大會', text: `參賽的人不多（只跑了 ${count('errands')} 趟買食材），比賽最後變成大家把家常菜端出來分著吃。沒有冠軍，但每一盤都被吃光了。` }
      return { emoji: '🥡', title: '比賽變成了便當聚餐', text: '大家忙到沒空準備，比賽那天每個人都帶了便當來。鎮長笑著宣布：明年再比。' }
    }
    case 'sports': {
      const best = champion()
      if (best && best.count >= 5) return { emoji: '🥇', title: `${nameOf(best.id)}拿下運動會總冠軍`, text: `這幾天大家一共練了 ${count('errands')} 次跑，${nameOf(best.id)}練得最勤（${best.count} 次），賽跑一路領先衝過終點。${metrics.quarrels >= metrics.residents ? '拔河時有人吵了起來，不過比完大家還是握了手。' : '拔河拉到最後，所有人一起跌坐在地上大笑。'}` }
      if (count('errands') > 0) return { emoji: '🎽', title: '熱熱鬧鬧的運動會', text: `練習的人不多（${count('errands')} 次），比賽成績也普普通通，但加油聲比誰都大。` }
      return { emoji: '🛋️', title: '運動會沒人報名', text: '大家都說「下次再練」，結果運動會那天只來了裁判。' }
    }
    case 'fishing': {
      const best = champion()
      if (best && best.count >= 5) return { emoji: '🐟', title: `${nameOf(best.id)}釣到了最大的魚`, text: `大家一共跑了 ${count('errands')} 趟溪邊，${nameOf(best.id)}去了 ${best.count} 次，最後拉起一條大到要兩個人抱的魚。阿海看了直說：「這條我釣了十年都沒釣到。」` }
      if (count('errands') > 0) return { emoji: '🎣', title: '魚都太聰明了', text: `溪邊來了 ${count('errands')} 趟人，釣上來的都是小魚。大家說好，明年再來雪恥。` }
      return { emoji: '🌊', title: '溪邊空蕩蕩', text: '沒什麼人去溪邊，釣魚大賽就這樣靜靜結束了，只有魚很開心。' }
    }
    case 'art': {
      const score = perResidentDay(count('talks') + 2 * count('errands'))
      const best = champion()
      const fan = best && best.count >= 2 ? `最常跑去看展的是${nameOf(best.id)}。` : ''
      if (score >= 2) return { emoji: '🖼️', title: '藝術展擠滿了人', text: `大家聊了 ${count('talks')} 次作品、跑了 ${count('errands')} 趟咖啡館。開展那天牆上掛滿了畫、手作和照片，連平常說自己不懂藝術的人都站了好久。${fan}` }
      if (score >= 1.2) return { emoji: '🎨', title: '小而美的藝術展', text: `作品不多，但每一件都很用心（聊了 ${count('talks')} 次、去看了 ${count('errands')} 趟）。${fan}` }
      return { emoji: '🧺', title: '展場只掛了幾幅畫', text: '大家都說「還沒準備好」，最後只有小沐的畫孤零零地掛在牆上。' }
    }
    case 'tourist': {
      const score = perResidentDay(count('talks') + 2 * count('errands'))
      if (score >= 1.5) return { emoji: '📰', title: '小鎮登上了雜誌封面', text: `大家整理了 ${count('errands')} 趟門面、聊了 ${count('talks')} 次要推薦哪裡。記者寫道：「這是一座人和人之間很溫暖的小鎮。」` }
      if (score >= 1) return { emoji: '🗞️', title: '雜誌登了一小篇', text: `小鎮出現在雜誌的角落，配了一張湖邊的照片。不算大紅，但大家都買了一本收著。` }
      return { emoji: '📭', title: '記者沒寫小鎮', text: '記者繞了一圈就走了，雜誌上一個字也沒提。不過也有人鬆了一口氣：小鎮還是原本的樣子。' }
    }
    case 'feud': {
      const fights = perResidentDay(metrics.quarrels)
      if (metrics.averageFriendship >= 40 && fights < 0.03) return { emoji: '🤝', title: '吵完架，橋也蓋好了', text: `大家為了橋聊了 ${count('talks')} 次，吵了 ${metrics.quarrels} 架，最後各退一步：橋蓋得小一點，旁邊留一片看風景的空地。` }
      if (fights < 0.12) return { emoji: '🪧', title: '蓋橋的事先擱著', text: `吵了 ${metrics.quarrels} 架還是沒有結論，鎮長決定先擱著，等大家冷靜一點再說。` }
      return { emoji: '💢', title: '小鎮分裂成兩派', text: `這幾天一共吵了 ${metrics.quarrels} 架，贊成和反對的人見面都不打招呼了。橋還沒蓋，鄰居之間倒是先多了一道牆。` }
    }
    case 'rumor': {
      const source = metrics.mostSchemes
      if (source && source.count >= 3) return { emoji: '🔦', title: `謠言的源頭是${nameOf(source.id)}`, text: `大家追根究柢，發現好幾個謠言都是從${nameOf(source.id)}那裡傳出來的（使壞了 ${source.count} 次）。真相大白以後，大家說話都小心多了。` }
      if (perResidentDay(metrics.told) >= 1.2) return { emoji: '📢', title: '謠言傳遍了全鎮', text: `消息一共被轉述了 ${metrics.told} 次，到最後已經沒人記得最初的版本是什麼。` }
      return { emoji: '🍵', title: '謠言慢慢平息了', text: '大家聽到消息會先問一句「真的嗎？」，謠言傳不下去，自己就淡了。' }
    }
    case 'ghost': {
      const prankster = metrics.mostSchemes
      if (count('caught') > 0 && prankster) return { emoji: '🎭', title: `鬼是假的：是${nameOf(prankster.id)}`, text: `阿正抓到惡作劇的人 ${count('caught')} 次，原來半夜的怪聲都是${nameOf(prankster.id)}在搞鬼。大家鬆了一口氣，又有點失望。` }
      if (perResidentDay(count('errands')) >= 0.5) return { emoji: '🐈', title: '原來是一隻貓', text: `大家壯著膽子去了圖書館 ${count('errands')} 趟，最後在書架頂上發現一隻白貓，正瞇著眼睛看大家。` }
      return { emoji: '👻', title: '鬧鬼成了小鎮的新傳說', text: '沒有人敢去查個清楚。從此以後，晚上經過圖書館的人都會走快一點。' }
    }
    case 'treasure': {
      const best = champion()
      if (best && best.count >= 5) return { emoji: '💎', title: `${nameOf(best.id)}找到了寶藏`, text: `大家一共找了 ${count('errands')} 趟，${nameOf(best.id)}最執著（${best.count} 趟），終於在噴泉底下挖出一只鐵盒。裡面不是金幣，而是開拓者寫給未來鎮民的一封信。` }
      if (count('errands') > 0) return { emoji: '🗺️', title: '寶藏還沒找到', text: `找了 ${count('errands')} 趟，只挖到幾個瓶蓋。藏寶圖被貼在布告欄上，等下一個有緣人。` }
      return { emoji: '📜', title: '藏寶圖被遺忘了', text: '大家說說笑笑，沒人真的去找。藏寶圖又回到舊書裡，靜靜等著。' }
    }
    case 'lostcat': {
      const best = champion()
      if (best && best.count >= 5 && perResidentDay(count('errands')) >= 0.5) return { emoji: '🐈', title: `${nameOf(best.id)}找到了麻糬`, text: `大家一共出門找了 ${count('errands')} 趟，${nameOf(best.id)}最後在一條小巷的紙箱裡找到麻糬——牠生了三隻小貓。` }
      if (count('errands') > 0) return { emoji: '🐾', title: '麻糬自己回家了', text: `大家找了 ${count('errands')} 趟都沒找到，最後一天傍晚，麻糬自己慢慢走回噴泉邊，好像什麼事都沒發生。` }
      return { emoji: '🌙', title: '麻糬還沒回來', text: '噴泉邊的老位置空著。有人在那裡放了一小碗水，等牠回來。' }
    }
    case 'heatwave': {
      const fights = perResidentDay(metrics.quarrels)
      if (metrics.averageFriendship >= 40 && fights < 0.03) return { emoji: '🍧', title: '一起熬過了熱浪', text: `熱浪這幾天，大家去咖啡館避暑 ${count('errands')} 趟，互相送冰、輪流照顧怕熱的人。最後一場午後雷陣雨落下時，大家都跑到街上淋雨。` }
      if (fights >= 0.1) return { emoji: '🥵', title: '熱到大家都吵起來了', text: `天氣太熱，脾氣也跟著上來，這幾天吵了 ${metrics.quarrels} 架。等涼下來，大家才不好意思地互相道歉。` }
      return { emoji: '🌡️', title: '熱浪總算過去了', text: '大家各自躲在家裡吹電扇，熬過了最熱的幾天。' }
    }
    case 'cleanup': {
      const score = perResidentDay(count('errands'))
      const best = champion()
      const hero = best && best.count >= 2 ? `最勤快的是${nameOf(best.id)}，一個人就掃了 ${best.count} 趟。` : ''
      if (score >= 0.7) return { emoji: '✨', title: '小鎮煥然一新', text: `大家一共出動 ${count('errands')} 趟，街道、溪邊和公園都乾乾淨淨。${hero}` }
      if (score >= 0.4) return { emoji: '🧹', title: '掃了一大半', text: `出動了 ${count('errands')} 趟，主要的街道都乾淨了，只剩幾個角落還沒人去。${hero}` }
      return { emoji: '🗑️', title: '垃圾還堆在角落', text: `只有 ${count('errands')} 趟有人出來掃，大掃除草草結束。鎮長默默拿起掃把，自己掃了起來。` }
    }
    default: {
      const tiered = TIERED_ENDINGS[theme.id]
      if (tiered) {
        const score = perResidentDay(tiered.by === 'errands' ? count('errands') : count('talks') + 2 * count('errands'))
        const [high, mid] = tiered.by === 'errands' ? [0.7, 0.35] : [2, 1.2]
        const best = champion()
        const hero = best && best.count >= 2 ? `最投入的是${nameOf(best.id)}，一個人就跑了 ${best.count} 趟。` : ''
        const [emoji, title, text] = tiered.tiers[score >= high ? 0 : score >= mid ? 1 : 2]
        return { emoji, title, text: text.replaceAll('{errands}', String(count('errands'))).replaceAll('{talks}', String(count('talks'))).replaceAll('{hero}', hero) }
      }
      return { emoji: theme.emoji, title: `「${theme.name}」`, text: `這幾天鎮上大家都在意「${theme.name}」，一共聊了 ${metrics.chats} 次天，每個人都有自己的看法。至於結果好不好，就交給你來評斷了。` }
    }
  }
}
