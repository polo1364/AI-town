/**
 * 這場遊戲的主題：開新遊戲時選一種（或自己打一句話），讓居民這幾天繞著這件事過日子。
 *
 * 主題會：
 * - 寫進每一次 AI 思考和說話的提示（排行程、改主意、內心話、聊天、睡前回想）；
 * - 開場時由鎮長貼成第一張公告；
 * - 給每位居民一個跟主題有關的小目標。
 */
import { castVersion, renameText, type ResidentRole } from './residents'

export interface ThemeChoice {
  /** 預設主題的 id，或 CUSTOM_THEME_ID（用 text）。 */
  id: string
  /** 自己輸入的主題（只有 id 是自訂時才用）。 */
  text?: string
}

/** 存進模擬裡的主題（跟著存檔走，接著玩也記得）。 */
export interface TownTheme {
  id: string
  name: string
  emoji: string
  /** 給 AI 看的描述。 */
  prompt: string
  /** 開場鎮長貼的公告。 */
  notice: string
  /** 每位居民一開始的小目標。 */
  goals: Record<string, string>
}

interface ThemePreset {
  id: string
  name: string
  emoji: string
  /** 選單上的一句話介紹。 */
  summary: string
  prompt: string
  notice: string
  /** 依身分給的目標；沒列到的身分從 generic 輪流挑。 */
  roles: Partial<Record<ResidentRole, string>>
  generic: readonly string[]
}

export const CUSTOM_THEME_ID = 'custom'
/** 自己輸入的主題最多幾個字。 */
export const CUSTOM_THEME_LIMIT = 30

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'festival', name: '籌備小鎮祭典', emoji: '🏮', summary: '週末要在噴泉廣場辦祭典，大家各自想幫忙、出點子，也有人覺得麻煩。',
    prompt: '週末要在噴泉廣場辦一場小鎮祭典。大家忙著準備：有人出點子、有人搶著幫忙、有人想在祭典上表現，也有人覺得太麻煩只想湊熱鬧。',
    notice: '週末要在噴泉廣場辦小鎮祭典，歡迎大家一起幫忙！',
    roles: {
      coffee: '祭典那天推出特製飲料', florist: '用花把祭典會場布置起來', market: '替祭典準備攤位和食材', librarian: '在祭典上辦說故事時間',
      artist: '畫一張祭典的海報', musician: '練一首祭典上要唱的歌', baker: '烤祭典要分給大家的點心', pastry: '做祭典限定的甜點',
      teacher: '帶大家一起排練祭典的節目', mayor: '把祭典辦得熱熱鬧鬧', police: '祭典那天維持好秩序', firefighter: '檢查祭典會場的安全',
      caretaker: '搭好祭典的舞台', crafter: '做祭典要用的燈籠', fisher: '釣幾條魚給祭典烤', blogger: '把祭典的準備過程記錄下來',
    },
    generic: ['找件能替祭典幫忙的事', '約好朋友一起逛祭典', '想想祭典上能表演什麼'],
  },
  {
    id: 'romance', name: '戀愛的季節', emoji: '💕', summary: '春天到了，有人暗戀、有人想告白、有人熱心牽線，也有人覺得大家太誇張。',
    prompt: '春天到了，小鎮瀰漫著戀愛的氣氛：有人偷偷喜歡上某位鄰居、有人想告白、有人熱心幫人牽線、有人在吃醋，也有人覺得大家太誇張。',
    notice: '春天到了！想認識新朋友的人，週末來噴泉邊喝杯茶吧。',
    roles: { mayor: '幫鎮上的有情人牽牽線', florist: '替想告白的人準備花束', coffee: '在咖啡館辦一場相親下午茶', blogger: '打聽鎮上誰喜歡誰' },
    generic: ['多跟在意的那個人說說話', '找機會約喜歡的人散步', '鼓起勇氣說出心裡的話', '幫好朋友打聽一下對方的心意'],
  },
  {
    id: 'mystery', name: '神秘的失竊案', emoji: '🔍', summary: '鎮上接連有東西不見，有人當起偵探、有人互相懷疑。',
    prompt: '鎮上最近接連有東西不見，大家都在猜是誰做的：有人當起偵探到處問、有人互相懷疑、有人怕自己被冤枉，真正的犯人則想辦法不被發現。',
    notice: '最近鎮上常有東西不見，請留意門窗，有線索請告訴阿正！',
    roles: { police: '查出到底是誰在偷東西', mayor: '讓大家安心、早日破案', blogger: '整理失竊案的所有線索', dealer: '別讓人發現自己的祕密', drifter: '弄清楚大家為什麼懷疑我' },
    generic: ['留意鎮上可疑的人', '問問鄰居有沒有看到什麼', '把自己的東西收好', '幫阿正找找線索'],
  },
  {
    id: 'shop', name: '雜貨鋪快倒了', emoji: '🏪', summary: '阿辰的雜貨鋪生意越來越差，大家想辦法幫忙，也有人覺得該順其自然。',
    prompt: '阿辰的山谷雜貨鋪生意越來越差，快撐不下去了。鎮上的人各有想法：有人想辦法幫忙、有人出主意、有人覺得該順其自然，也有人擔心自己的店也會這樣。',
    notice: '山谷雜貨鋪最近生意不好，大家有空多去逛逛，一起想想辦法！',
    roles: { market: '想辦法讓雜貨鋪撐下去', mayor: '找大家一起幫雜貨鋪', coffee: '跟雜貨鋪合作推新品', baker: '把麵包放到雜貨鋪寄賣', artist: '幫雜貨鋪畫新招牌', blogger: '替雜貨鋪寫一篇推薦' },
    generic: ['多去雜貨鋪買點東西', '替雜貨鋪想個好點子', '找阿辰聊聊他的打算'],
  },
  {
    id: 'election', name: '選新鎮長', emoji: '🗳️', summary: '鎮長任期快到了，有人想參選、有人在拉票，也有人完全不想管。',
    prompt: '鎮長的任期快到了，要由大家選出下一任鎮長。有人想參選、有人在拉票、有人在比較誰比較適合，也有人完全不想管。',
    notice: '我的任期快到了，下一任鎮長由大家選，想參選的請告訴我！',
    roles: { mayor: '把小鎮好好交給下一任', teacher: '想想自己要不要參選', police: '讓選舉公平順利', blogger: '訪問每位想參選的人' },
    generic: ['想清楚要選誰當鎮長', '跟鄰居聊聊想要什麼樣的鎮長', '考慮自己要不要出來參選', '問問大家心目中的人選'],
  },
  {
    id: 'storm', name: '暴風雨要來了', emoji: '🌀', summary: '聽說幾天後有大暴風雨，大家忙著準備、互相照應。',
    prompt: '聽說幾天後會有一場大暴風雨，大家忙著準備：補屋頂、囤糧食、互相照應。有人很緊張、有人不以為意，也有人趁機想幫助別人。',
    notice: '幾天後會有大暴風雨，請大家檢查門窗、備好糧食，互相照應！',
    roles: { firefighter: '幫大家檢查房子和避難路線', police: '確認每戶人家都準備好了', caretaker: '幫鄰居補好屋頂和窗戶', market: '替大家準備足夠的存糧', mayor: '讓每個人都平安度過暴風雨', fisher: '把船和漁具收好' },
    generic: ['把家裡的門窗補一補', '去雜貨鋪囤點糧食', '問問獨居的鄰居需不需要幫忙'],
  },
  {
    id: 'cooking', name: '美食大賽', emoji: '🍳', summary: '週末要辦廚藝比賽，大家搶著研究食譜、買食材，也有人只想當評審。',
    prompt: '週末要在噴泉廣場辦一場美食大賽，每個人都能端出一道拿手菜。大家忙著研究食譜、搶食材、偷看別人做什麼，也有人只想當評審吃免費的。',
    notice: '週末噴泉廣場美食大賽！帶一道拿手菜來比一比吧！',
    roles: {
      coffee: '端出一杯能得獎的特調', market: '替參賽的人準備最新鮮的食材', baker: '烤出一條冠軍麵包', pastry: '做一道讓評審驚豔的甜點',
      fisher: '用自己釣的魚做一道菜', mayor: '當個公正的評審', blogger: '幫每道菜拍美美的照片', florist: '用花做一道漂亮的料理', resident: '練好自己的拿手菜',
    },
    generic: ['想一道能參賽的拿手菜', '去雜貨鋪買比賽要用的食材', '偷偷看看別人準備了什麼'],
  },
  {
    id: 'sports', name: '小鎮運動會', emoji: '🏅', summary: '要辦運動會了，有人天天練跑、有人組隊，也有人只想在旁邊加油。',
    prompt: '小鎮要辦一場運動會，有賽跑、拔河和接力。有人天天練習、有人到處找隊友、有人好勝心大爆發，也有人只想在旁邊加油吃點心。',
    notice: '運動會要來了！想參加賽跑和拔河的，快找隊友練習！',
    roles: {
      ranger: '帶大家去山上練腳力', firefighter: '在運動會上拿下拔河冠軍', police: '當運動會的裁判', teacher: '幫大家安排比賽項目',
      mayor: '在運動會上好好致詞', drifter: '在賽跑上贏過所有人', postal: '靠送信練出的腳程拿第一', pastry: '替選手準備補充體力的點心',
    },
    generic: ['每天練習跑步', '找好拔河的隊友', '替朋友加油打氣'],
  },
  {
    id: 'fishing', name: '釣魚大賽', emoji: '🎣', summary: '溪邊要辦釣魚大賽，大家搶著找好釣點，比誰釣得大。',
    prompt: '這週溪邊要辦釣魚大賽，比誰釣到的魚最大。大家搶著找好釣點、跟阿海請教訣竅、互相吹噓，也有人根本不敢摸魚。',
    notice: '溪邊釣魚大賽開跑！比比看誰釣到的魚最大！',
    roles: { fisher: '守住釣魚冠軍的頭銜', ranger: '帶大家找溪邊的好釣點', market: '收購大賽釣到的魚', baker: '替釣魚的人準備便當', blogger: '幫最大的魚拍照' },
    generic: ['去溪邊試試手氣', '跟阿海請教釣魚的訣竅', '釣一條比別人大的魚'],
  },
  {
    id: 'art', name: '小鎮藝術展', emoji: '🎨', summary: '咖啡館要辦藝術展，人人都想展出一件作品，也有人覺得自己不懂藝術。',
    prompt: '咖啡館要辦一場小鎮藝術展，每個人都可以展出一件作品：畫、手作、照片、詩都行。有人靈感爆發、有人不敢拿出來、有人偷偷較勁，也有人覺得自己不懂藝術。',
    notice: '咖啡館要辦小鎮藝術展！畫、手作、照片都歡迎投稿！',
    roles: {
      artist: '畫出這輩子最好的一幅畫', crafter: '做一件能展出的手作', coffee: '把咖啡館布置成展場', librarian: '幫每件作品寫介紹',
      blogger: '替藝術展拍宣傳照', musician: '在開幕時演奏一曲', florist: '用花藝做一件作品',
    },
    generic: ['想想自己能展出什麼', '去咖啡館看看展場', '鼓起勇氣拿出自己的作品'],
  },
  {
    id: 'tourist', name: '雜誌要來採訪', emoji: '📸', summary: '城裡的雜誌要來採訪小鎮，大家忙著把最好的一面拿出來。',
    prompt: '城裡的旅遊雜誌下週要來採訪小鎮。大家忙著打掃門面、想推薦的景點、練習在鏡頭前說話，也有人擔心小鎮出名後就不再寧靜。',
    notice: '旅遊雜誌下週要來採訪！一起把小鎮最美的一面拿出來！',
    roles: {
      mayor: '讓雜誌看到小鎮最好的一面', blogger: '搶在雜誌前先發一篇介紹', coffee: '準備一杯招牌咖啡給記者', florist: '用花把街道布置起來',
      artist: '畫一張小鎮的風景給雜誌', caretaker: '把公寓大廳整理得亮晶晶', ranger: '推薦松風山的步道',
    },
    generic: ['想想要推薦小鎮的哪裡', '把家門口整理乾淨', '練習在鏡頭前怎麼說話'],
  },
  {
    id: 'feud', name: '為了蓋橋吵翻天', emoji: '🌉', summary: '要不要在溪上蓋新橋，鎮上分成兩派吵個不停。',
    prompt: '鎮上正在討論要不要在溪上蓋一座新橋：贊成的人說方便，反對的人說會破壞風景。大家分成兩派，有人據理力爭、有人兩邊討好、有人想辦法讓大家和好。',
    notice: '溪上要不要蓋新橋？歡迎大家說說自己的想法。',
    roles: {
      mayor: '讓兩派好好坐下來談', ranger: '保護溪邊的風景', fisher: '別讓新橋嚇跑溪裡的魚', market: '爭取蓋橋讓客人多一點',
      caretaker: '算算蓋橋要花多少', postal: '爭取一條送信的捷徑', teacher: '當兩派之間的和事佬',
    },
    generic: ['想清楚自己贊不贊成蓋橋', '說服朋友站到自己這邊', '想辦法讓吵架的人和好'],
  },
  {
    id: 'rumor', name: '謠言滿天飛', emoji: '🗣️', summary: '不知道誰開始傳的，鎮上流言四起，大家都在猜真假。',
    prompt: '最近鎮上謠言滿天飛：誰欠了錢、誰說了誰的壞話、誰其實是從別的地方逃來的。大家都在猜哪句是真的，有人愛傳、有人想澄清、有人想抓出是誰在造謠。',
    notice: '最近謠言很多，聽到的事請先求證，別再亂傳了！',
    roles: { police: '查出謠言是從誰開始的', mayor: '讓大家別再亂傳話', blogger: '搶先爆料最新的八卦', librarian: '把每個謠言的真假查清楚' },
    generic: ['別讓自己被謠言牽著走', '問清楚聽到的事是真是假', '安慰被謠言傷到的人'],
  },
  {
    id: 'ghost', name: '圖書館鬧鬼', emoji: '👻', summary: '有人說半夜在圖書館看到白影，膽小的不敢出門，好奇的想去探險。',
    prompt: '最近有人說半夜在圖書館看到白色的影子、聽到奇怪的聲音。膽小的人晚上不敢出門，好奇的人想去探險，有人說是惡作劇，也有人信誓旦旦說自己真的看到了。',
    notice: '近日傳出圖書館鬧鬼，請大家別自己嚇自己，晚上早點回家。',
    roles: { librarian: '查清楚圖書館到底發生什麼事', police: '揪出裝神弄鬼的人', blogger: '寫一篇鬧鬼的獨家報導', teacher: '告訴大家世上沒有鬼', caretaker: '檢查圖書館的門窗和電線' },
    generic: ['晚上早點回家', '找朋友一起去圖書館壯膽', '弄清楚到底有沒有鬼'],
  },
  {
    id: 'treasure', name: '傳說的寶藏', emoji: '🗺️', summary: '有人在舊書裡找到藏寶圖，全鎮都在找寶藏。',
    prompt: '有人在圖書館的舊書裡發現一張藏寶圖，傳說小鎮的開拓者把寶藏埋在鎮上某處。大家都在找：有人組隊、有人偷偷行動、有人想獨吞，也有人覺得只是個玩笑。',
    notice: '聽說有藏寶圖！找寶藏請注意安全，別挖壞別人的花圃。',
    roles: { librarian: '查出藏寶圖是誰留下的', ranger: '在山上找寶藏的線索', dealer: '搶先把寶藏弄到手', mayor: '別讓找寶藏變成吵架', fisher: '在溪邊找找看', florist: '別讓人挖壞花圃' },
    generic: ['找出藏寶圖上的線索', '約朋友一起去找寶藏', '想想找到寶藏要做什麼'],
  },
  {
    id: 'lostcat', name: '走失的貓', emoji: '🐈', summary: '大家都認識的橘貓麻糬不見了，全鎮一起幫忙找。',
    prompt: '常在噴泉邊曬太陽、大家都認識的橘貓「麻糬」不見好幾天了。大家到處幫忙找：有人貼尋貓啟事、有人帶著零食四處叫，有人擔心得睡不著，也有人說貓自己會回來。',
    notice: '橘貓麻糬走失了！看到牠的人請告訴鎮長，謝謝大家！',
    roles: { mayor: '把麻糬平安找回來', florist: '看看麻糬有沒有躲在花房', fisher: '帶小魚乾到處找麻糬', postal: '送信時順便留意麻糬', blogger: '發一篇尋貓啟事', ranger: '到山上找找麻糬' },
    generic: ['帶點零食到處找麻糬', '問問鄰居有沒有看到麻糬', '在家門口放一碗水給麻糬'],
  },
  {
    id: 'heatwave', name: '熱浪來襲', emoji: '☀️', summary: '連續好幾天熱得不得了，大家躲進室內，脾氣也變差了。',
    prompt: '小鎮遇上了好幾天的熱浪，太陽毒辣、熱到受不了。大家想辦法消暑：躲進咖啡館、互相送冰飲、擔心老人家中暑，也有人熱得脾氣變得很差。',
    notice: '熱浪來襲！記得多喝水、少在大太陽下走動，互相關心喔！',
    roles: { coffee: '推出消暑的冰飲', firefighter: '提醒大家小心中暑', pastry: '做清涼的冰甜點', caretaker: '修好大樓的電風扇', mayor: '照顧好怕熱的老人家', fisher: '一大早趁涼去釣魚' },
    generic: ['找個涼快的地方待著', '送一杯冰飲給鄰居', '關心一下怕熱的人'],
  },
  {
    id: 'cleanup', name: '小鎮大掃除', emoji: '🧹', summary: '鎮長號召大掃除，有人拚命掃、有人邊掃邊聊，也有人偷懶躲起來。',
    prompt: '鎮長號召全鎮大掃除，要把街道、公園和溪邊打掃得乾乾淨淨。有人捲起袖子拚命掃、有人一邊掃一邊聊天、有人偷懶躲起來，也有人趁機把家裡的舊東西都清出來。',
    notice: '本週全鎮大掃除！一起把小鎮打掃得乾乾淨淨吧！',
    roles: {
      caretaker: '帶大家把公寓整理乾淨', ranger: '把山上步道的垃圾撿乾淨', fisher: '清乾淨溪邊的垃圾', florist: '把公園的花圃整理好',
      mayor: '帶頭拿起掃把', police: '抓亂丟垃圾的人', firefighter: '清出消防通道',
    },
    generic: ['把家門口掃乾淨', '幫鄰居搬走大型垃圾', '把家裡不要的東西整理出來'],
  },
  {
    id: 'concert', name: '露天音樂會', emoji: '🎶', summary: '週末廣場要辦露天音樂會，有人搶著上台、有人忙著搭台，也有人只想聽。',
    prompt: '週末噴泉廣場要辦一場露天音樂會，誰都可以上台。有人每天練歌、有人組臨時樂隊、有人忙著搭舞台和排座位，也有人怕吵只想躲遠一點。',
    notice: '週末廣場露天音樂會！想上台表演的快來報名！',
    roles: {
      musician: '在音樂會上壓軸演出', caretaker: '搭好音樂會的舞台', coffee: '在會場賣熱飲', mayor: '當音樂會的主持人',
      blogger: '錄下每一段表演', teacher: '帶學生上台合唱', crafter: '做會場的彩旗',
    },
    generic: ['練一首能上台的歌', '約朋友一起去聽音樂會', '幫忙搬椅子排座位'],
  },
  {
    id: 'fleamarket', name: '跳蚤市集', emoji: '🧺', summary: '廣場要辦跳蚤市集，大家翻出家裡的舊東西，想賣、想換，又捨不得。',
    prompt: '週末廣場要辦跳蚤市集，每個人都能擺攤賣舊東西。大家忙著翻箱倒櫃、討價還價、換到想要的寶貝，也有人每樣東西都捨不得賣。',
    notice: '週末廣場跳蚤市集！把用不到的東西帶來交換吧！',
    roles: { market: '教大家怎麼擺攤', crafter: '把舊東西改造成新作品', librarian: '把舊書整理出來賣', dealer: '在市集上撿到便宜', mayor: '讓市集熱熱鬧鬧', blogger: '介紹市集上最怪的東西' },
    generic: ['把家裡用不到的東西整理出來', '在市集上換到一件寶貝', '跟鄰居討價還價'],
  },
  {
    id: 'movienight', name: '廣場電影夜', emoji: '🎬', summary: '廣場要放露天電影，大家吵著要看哪一部，還有人忙著準備爆米花。',
    prompt: '這週末噴泉廣場要放露天電影。大家吵著投票選片：有人想看愛情片、有人想看恐怖片，有人忙著準備爆米花和毯子，也有人只想跟喜歡的人坐在一起。',
    notice: '週末廣場電影夜！想看哪一部，來布告欄投票！',
    roles: { librarian: '推薦一部經典老電影', pastry: '準備電影夜的點心', coffee: '煮一大壺熱可可', caretaker: '架好放映的布幕', mayor: '讓大家選出一部好片', blogger: '寫一篇電影夜的心得' },
    generic: ['投票選自己想看的電影', '約人一起去看電影', '帶條毯子去廣場'],
  },
  {
    id: 'wedding', name: '鎮上要辦婚禮', emoji: '💒', summary: '鎮上有一對新人要結婚，全鎮一起幫忙張羅，也有人觸景傷情。',
    prompt: '鎮上有一對新人下個月要結婚，婚禮就辦在噴泉廣場。大家忙著幫忙：有人布置、有人做蛋糕、有人準備致詞，也有人看著別人結婚，想起自己的心事。',
    notice: '下個月廣場有婚禮！歡迎大家一起來祝福新人！',
    roles: {
      florist: '做新娘的捧花', pastry: '做一個三層的結婚蛋糕', baker: '烤喜餅分給大家', musician: '在婚禮上演奏',
      mayor: '當這場婚禮的證婚人', coffee: '準備婚禮的飲料', artist: '畫一幅新人的畫像', blogger: '拍婚禮的照片',
    },
    generic: ['準備一份結婚禮物', '幫忙布置婚禮會場', '想想要對新人說的祝福'],
  },
  {
    id: 'rivalry', name: '兩家店打對台', emoji: '⚔️', summary: '咖啡館和麵包店推出一樣的新品，大家選邊站，老闆們互不相讓。',
    prompt: '咖啡館和麵包店同時推出了一樣的新品，兩家老闆互不相讓，天天比價錢、比口味。鎮上的人也開始選邊站：有人兩邊都吃、有人只挺一家，也有人想讓兩家和好。',
    notice: '咖啡館和麵包店新品大對決！歡迎大家來試吃投票！',
    roles: { coffee: '讓自家的新品贏過麵包店', baker: '讓自家的新品贏過咖啡館', pastry: '做出比兩家都好吃的甜點', mayor: '讓兩家老闆握手言和', blogger: '寫一篇公正的試吃評比' },
    generic: ['兩家的新品都去吃吃看', '選一家支持到底', '想辦法讓兩家和好'],
  },
  {
    id: 'reunion', name: '老朋友回鎮上', emoji: '🧳', summary: '多年前搬走的老朋友要回來住幾天，大家想起好多往事。',
    prompt: '多年前搬走的老朋友要回小鎮住幾天。大家想起好多往事：一起長大的、吵過架的、一直沒說出口的話。有人準備接風、有人翻出舊照片，也有人緊張得不知道要說什麼。',
    notice: '老朋友要回鎮上了！一起辦個歡迎會吧！',
    roles: { mayor: '替老朋友辦一場歡迎會', coffee: '煮老朋友以前最愛的咖啡', librarian: '翻出小鎮的舊照片', artist: '畫一張小鎮的舊時光', blogger: '寫一篇小鎮的今昔對照', postal: '把當年沒寄出的信送到' },
    generic: ['翻出以前的舊照片', '想想要跟老朋友說什麼', '約大家一起吃頓飯'],
  },
  {
    id: 'letters', name: '匿名的信', emoji: '✉️', summary: '信箱接連出現沒署名的信，有溫暖的話，也有讓人不安的祕密。',
    prompt: '最近鎮上的信箱裡接連出現沒有署名的信：有的寫著感謝和鼓勵，有的卻說中了別人的祕密。大家都在猜是誰寫的，有人感動、有人害怕，也有人偷偷回信。',
    notice: '最近有人收到匿名信，知道是誰寫的請告訴大家！',
    roles: { postal: '查出匿名信是誰投的', police: '弄清楚匿名信有沒有惡意', librarian: '比對信上的筆跡', blogger: '整理所有匿名信的內容', mayor: '讓大家別互相猜疑' },
    generic: ['猜猜匿名信是誰寫的', '寫一封匿名信給在意的人', '問問鄰居有沒有收到信'],
  },
  {
    id: 'lights', name: '夜空的怪光', emoji: '🛸', summary: '有人在山坡上空看到會動的怪光，有人說是外星人，有人說是螢火蟲。',
    prompt: '最近好幾個晚上，有人在山坡上空看到會動的怪光。有人說是外星人、有人說是流星、有人說是螢火蟲，愛熱鬧的人晚上跑去山坡守著，膽小的人連窗簾都不敢拉開。',
    notice: '夜空出現怪光，晚上上山請結伴同行，注意安全！',
    roles: { ranger: '帶大家上山找怪光', teacher: '用科學解釋怪光', blogger: '拍下怪光的照片', police: '確認夜裡上山的人都平安', librarian: '查查以前有沒有人看過怪光', drifter: '說自己早就看過了' },
    generic: ['晚上抬頭看看天空', '約朋友一起上山找怪光', '弄清楚怪光到底是什麼'],
  },
  {
    id: 'stranger', name: '神秘的旅人', emoji: '🎩', summary: '一位戴帽子的旅人在咖啡館待了下來，沒人知道他從哪來、要做什麼。',
    prompt: '一位戴著寬邊帽的旅人來到小鎮，每天坐在咖啡館角落寫東西。沒人知道他從哪裡來、要做什麼：有人好奇去搭話、有人懷疑他是壞人，也有人覺得他好像在找什麼。',
    notice: '鎮上來了一位旅人，大家友善一點，有事找阿正。',
    roles: { coffee: '打聽旅人的來歷', police: '確認旅人不是壞人', blogger: '訪問神秘的旅人', librarian: '幫旅人找他要的書', drifter: '跟旅人交個朋友', mayor: '讓旅人感受小鎮的溫暖' },
    generic: ['找機會跟旅人搭個話', '猜猜旅人在寫什麼', '留意旅人都去了哪裡'],
  },
  {
    id: 'blackout', name: '大停電', emoji: '🕯️', summary: '電線出了問題，鎮上停電好幾天，大家點著蠟燭過日子。',
    prompt: '鎮上的電線出了問題，停電了好幾天。大家點著蠟燭過日子：有人到處借電池、有人抱怨冰箱裡的東西壞了，也有人覺得少了電，鄰居反而常常聚在一起聊天。',
    notice: '停電期間請小心用火，有需要的鄰居請告訴大家！',
    roles: { caretaker: '想辦法把電修好', mechanic: '幫大家修手電筒和發電機', firefighter: '提醒大家小心蠟燭的火', market: '替大家準備蠟燭和電池', mayor: '照顧好停電中的每一戶', coffee: '用炭火煮咖啡給大家' },
    generic: ['去雜貨鋪買蠟燭和電池', '晚上去鄰居家一起聊天', '把冰箱裡的東西先吃掉'],
  },
  {
    id: 'flu', name: '感冒大流行', emoji: '🤧', summary: '鎮上流行感冒，大家咳個不停，有人照顧別人，有人躲著不敢出門。',
    prompt: '鎮上正流行感冒，好多人咳個不停。大家想辦法：有人煮薑湯送鄰居、有人戴口罩躲在家、有人硬撐著上班，也有人一邊打噴嚏一邊說自己沒事。',
    notice: '感冒流行中，多喝水、多休息，不舒服別硬撐！',
    roles: { pastry: '做暖呼呼的甜湯給病人', coffee: '推出熱薑茶', market: '準備足夠的薑和蜂蜜', teacher: '提醒大家勤洗手', mayor: '照顧好生病的居民', firefighter: '幫忙送病人回家休息' },
    generic: ['煮一碗薑湯送給生病的鄰居', '早點睡、多喝水', '問問感冒的朋友好點了沒'],
  },
  {
    id: 'drought', name: '溪水快乾了', emoji: '🏜️', summary: '好久沒下雨，溪水一天比一天少，大家省水、找水，也吵了起來。',
    prompt: '小鎮好久沒下雨，溪水一天比一天少。大家開始省水：有人想辦法接水、有人擔心花和菜都會枯死，也有人為了誰用水用太多吵了起來。',
    notice: '溪水快乾了，請大家省著用水，一起撐到下雨！',
    roles: { florist: '想辦法讓花撐過乾旱', fisher: '救出困在淺水裡的魚', ranger: '到山上找新的水源', caretaker: '修好漏水的水管', mayor: '把水公平地分給大家', firefighter: '管好消防用的水' },
    generic: ['在家裡省著用水', '到溪邊看看水位', '幫鄰居一起提水'],
  },
  {
    id: 'blossom', name: '賞花季', emoji: '🌸', summary: '湖邊的花開滿了，大家忙著野餐、拍照、約喜歡的人散步。',
    prompt: '湖邊的花一夜之間全開了，粉紅一片。大家忙著賞花：有人準備野餐、有人拍照、有人約喜歡的人去散步，也有人花粉過敏，噴嚏打個不停。',
    notice: '湖邊花開了！週末一起去野餐賞花吧！',
    roles: { florist: '帶大家認識每一種花', artist: '畫下花開的湖邊', pastry: '做賞花的櫻花點心', coffee: '準備野餐的飲料', blogger: '拍最美的賞花照', mayor: '辦一場賞花野餐會' },
    generic: ['約朋友去湖邊賞花', '準備一份野餐便當', '拍一張最美的花'],
  },
  {
    id: 'harvest', name: '豐收季', emoji: '🌾', summary: '秋天到了，田裡的作物要收成，大家互相幫忙，準備豐收宴。',
    prompt: '秋天到了，鎮外的田裡金黃一片，該收成了。大家互相幫忙：有人下田、有人做醃菜、有人準備豐收宴的大餐，也有人只想等著吃。',
    notice: '豐收季到了！收成完，週末廣場一起辦豐收宴！',
    roles: {
      market: '收購大家的收成', baker: '用新麥烤一爐麵包', pastry: '做南瓜派', coffee: '推出秋天限定的飲料',
      mayor: '辦一場熱鬧的豐收宴', ranger: '到山上採栗子', florist: '用稻穗做裝飾',
    },
    generic: ['幫忙收成', '準備一道豐收宴的菜', '把收成分一點給鄰居'],
  },
  {
    id: 'firstsnow', name: '等待第一場雪', emoji: '❄️', summary: '聽說今年會下雪，大家期待著第一場雪，也忙著準備過冬。',
    prompt: '天氣越來越冷，聽說今年小鎮會下第一場雪。大家忙著準備過冬：有人織圍巾、有人囤柴火、有人每天看天空等雪，也有人怕冷只想躲在被窩。',
    notice: '天氣轉冷了，大家注意保暖，說不定很快就會下雪！',
    roles: {
      crafter: '織圍巾送給大家', coffee: '推出暖呼呼的熱可可', caretaker: '幫大家檢查暖爐', ranger: '到山上撿柴火',
      pastry: '做冬天的熱甜點', mayor: '讓大家溫暖過冬', firefighter: '提醒大家暖爐的安全',
    },
    generic: ['準備好過冬的衣服', '每天看看天空有沒有下雪', '送一份溫暖給怕冷的人'],
  },
  {
    id: 'newyear', name: '要過年了', emoji: '🧧', summary: '快過年了，大家忙著辦年貨、寫春聯、大掃除，等著團圓。',
    prompt: '快過年了，小鎮熱鬧起來。大家忙著辦年貨、寫春聯、大掃除，準備團圓飯和紅包，也有人一個人過年，有點寂寞。',
    notice: '快過年了！除夕夜廣場一起吃團圓飯、放煙火！',
    roles: {
      market: '替大家準備年貨', artist: '幫大家寫春聯', baker: '蒸一大籠年糕', pastry: '做新年的糖果盒',
      mayor: '辦一場全鎮的團圓飯', firefighter: '看好除夕的煙火安全', teacher: '教大家寫吉祥話',
    },
    generic: ['去雜貨鋪辦年貨', '把家裡打掃乾淨過新年', '邀一個人過年的鄰居一起吃飯'],
  },
  {
    id: 'garden', name: '社區菜園', emoji: '🥕', summary: '空地變成了社區菜園，大家搶著認養一塊地，比誰種得好。',
    prompt: '鎮長把一塊空地變成社區菜園，每個人都能認養一小塊地。大家忙著翻土、播種、澆水、抓蟲，互相比誰的菜長得好，也有人種了三天就放棄了。',
    notice: '社區菜園開放認養！想種菜的快來挑一塊地！',
    roles: { florist: '教大家怎麼種菜', market: '收購菜園的蔬菜', ranger: '帶山上的好土來', mayor: '讓菜園長得綠油油', pastry: '用菜園的南瓜做點心', teacher: '帶學生一起種菜' },
    generic: ['每天去菜園澆水', '種出一顆最大的蔬菜', '把收成分給鄰居'],
  },
  {
    id: 'band', name: '組一支樂團', emoji: '🎸', summary: '有人提議組樂團去比賽，大家搶著當主唱，也有人五音不全。',
    prompt: '有人提議組一支小鎮樂團去參加城裡的比賽。大家搶著加入：有人想當主唱、有人在家敲鍋子練鼓、有人寫歌詞，也有人五音不全卻最熱情。',
    notice: '小鎮樂團招募團員！會不會樂器都歡迎！',
    roles: { musician: '把樂團帶去比賽', artist: '設計樂團的標誌', teacher: '教大家看樂譜', crafter: '自己做一把樂器', blogger: '替樂團寫宣傳', coffee: '把咖啡館借給樂團練習' },
    generic: ['找一樣自己會的樂器', '每天練一點', '幫樂團想一個團名'],
  },
  {
    id: 'bookclub', name: '全鎮讀書會', emoji: '📚', summary: '圖書館發起讀書會，大家讀同一本書，討論時意見完全不同。',
    prompt: '圖書館發起了全鎮讀書會，每個人讀同一本小說，週末一起討論。有人熬夜讀完、有人只看結局、有人為了主角吵起來，也有人一頁都沒翻。',
    notice: '全鎮讀書會開始了！到圖書館借書，週末一起聊！',
    roles: { librarian: '帶好每一場讀書會', teacher: '整理書裡的好問題', blogger: '寫一篇讀書心得', artist: '畫出書裡的場景', coffee: '準備讀書會的咖啡' },
    generic: ['把讀書會的書讀完', '想好討論時要說什麼', '找人一起討論結局'],
  },
  {
    id: 'health', name: '健康挑戰', emoji: '🥗', summary: '鎮長發起健康挑戰，大家比誰走得多、吃得健康，也有人偷吃宵夜。',
    prompt: '鎮長發起了全鎮健康挑戰：每天多走路、多吃蔬菜、早點睡。大家互相比賽、互相監督，有人認真到每天早上跑步，也有人半夜偷偷吃宵夜。',
    notice: '全鎮健康挑戰開始！多走路、多吃菜、早點睡！',
    roles: {
      ranger: '帶大家去爬山', firefighter: '教大家做體操', pastry: '研發不甜的健康點心', baker: '做全麥麵包',
      coffee: '推出無糖的新飲料', mayor: '帶頭每天快走', drifter: '偷吃宵夜不被抓到',
    },
    generic: ['每天多走一點路', '少吃一點甜的', '找朋友一起運動'],
  },
]

/** 選單上分組顯示用：每個預設主題只屬於一組。 */
export const THEME_GROUPS: ReadonlyArray<{ label: string; emoji: string; ids: readonly string[] }> = [
  { label: '熱鬧活動', emoji: '🎉', ids: ['festival', 'concert', 'cooking', 'sports', 'fishing', 'art', 'tourist', 'fleamarket', 'movienight'] },
  { label: '人與人', emoji: '💬', ids: ['romance', 'wedding', 'reunion', 'election', 'feud', 'rivalry', 'rumor'] },
  { label: '謎團事件', emoji: '🔍', ids: ['mystery', 'treasure', 'ghost', 'lostcat', 'letters', 'lights', 'stranger'] },
  { label: '季節節日', emoji: '🍂', ids: ['blossom', 'harvest', 'firstsnow', 'newyear'] },
  { label: '一起挑戰', emoji: '🌱', ids: ['garden', 'band', 'bookclub', 'health'] },
  { label: '小鎮考驗', emoji: '⛈️', ids: ['shop', 'storm', 'heatwave', 'drought', 'blackout', 'flu', 'cleanup'] },
]

/** 預設主題在哪一組。 */
export const themeGroupOf = (id: string | null | undefined) => THEME_GROUPS.find(({ ids }) => id !== null && id !== undefined && ids.includes(id))

const clip = (text: string, limit: number) => [...text].slice(0, limit).join('')
export const cleanThemeText = (text: string) => clip(text.replace(/[\r\n\t「」"]/g, ' ').replace(/\s+/g, ' ').trim(), CUSTOM_THEME_LIMIT)

export const themePreset = (id: string | undefined) => THEME_PRESETS.find((preset) => preset.id === id)

/** 設定裡的主題能不能用（預設主題，或有內容的自訂主題）。 */
export function isThemeChoice(value: unknown): value is ThemeChoice {
  if (!value || typeof value !== 'object') return false
  const { id, text } = value as Partial<ThemeChoice>
  if (id === CUSTOM_THEME_ID) return typeof text === 'string' && cleanThemeText(text).length > 0
  return Boolean(themePreset(id))
}

/** 把選好的主題變成模擬裡用的樣子；沒選（日常）就是 null。 */
export function townThemeFor(choice: ThemeChoice | null | undefined, residents: readonly { id: string; role: ResidentRole }[]): TownTheme | null {
  if (!isThemeChoice(choice)) return null
  const preset = themePreset(choice.id)
  if (preset) {
    let next = 0
    const goals = Object.fromEntries(residents.map(({ id, role }) => [id, preset.roles[role] ?? preset.generic[next++ % preset.generic.length]]))
    // 主題裡寫死的名字換成這場遊戲做那個職業的人。
    return {
      id: preset.id, name: renameText(preset.name), emoji: preset.emoji, prompt: renameText(preset.prompt), notice: renameText(preset.notice),
      goals: Object.fromEntries(Object.entries(goals).map(([id, goal]) => [id, renameText(goal)])),
    }
  }
  const text = cleanThemeText(choice.text ?? '')
  return {
    id: CUSTOM_THEME_ID, name: text, emoji: '✨',
    prompt: `這陣子小鎮上大家最在意的事：${text}。每個人依自己的個性和身分，對這件事有不同的看法和做法。`,
    notice: clip(`這陣子鎮上的大事：${text}`, 40),
    goals: Object.fromEntries(residents.map(({ id }) => [id, clip(`想想自己能為「${text}」做什麼`, 40)])),
  }
}

/**
 * 預設主題在沒有 AI 時也看得出來的規則調整。自己寫的主題沒有規則，只影響 AI 和內心話。
 * 全是確定性的規則，不加新的亂數來源；沒有主題的小鎮完全不受影響。
 */
export interface ThemeRules {
  /** 停下來聊天的機會乘上多少。 */
  chat?: number
  /** 聊天長交情乘上多少。 */
  warmth?: number
  /** 吵起來的機會乘上多少。 */
  quarrel?: number
  /** 這幾天一定是這種天氣（熱浪）。 */
  weather?: 'sunny'
  /** 出事的機會乘上多少。 */
  incidents?: number
  /** 失竊、惡作劇、掉東西這幾種事件的權重乘上多少。 */
  theft?: number
  /** 臨時起意時，有機會去做跟主題有關的事。sceneId 'outdoor' 是街上。 */
  errand?: { sceneId: string; action: string; journal: string; chance: number; skipRoles?: readonly ResidentRole[]; untilDay?: number }
  /** 從第幾天（0 起算）開始颳暴風雨；前一天中午起天色轉陰。 */
  stormDay?: number
  /** 聊天時有幾成會聊到主題。 */
  topicChance?: number
  topics?: ReadonlyArray<{ label: string; lines: readonly [string, string] }>
  /** 沒有 AI 時內心話會想到的。 */
  thoughts?: readonly string[]
}

/** 暴風雨颳在第幾天（第 3 天）。 */
export const STORM_DAY = 2

export const THEME_RULES: Readonly<Record<string, ThemeRules>> = {
  festival: {
    chat: 1.3,
    errand: { sceneId: 'outdoor', action: '到噴泉廣場幫忙布置祭典', journal: '想去噴泉廣場幫忙布置祭典', chance: 0.45 },
    topicChance: 0.35,
    topics: [
      { label: '聊祭典的準備', lines: ['祭典那天你打算做什麼？', '還在想耶，你呢？'] },
      { label: '聊祭典的布置', lines: ['廣場的燈籠掛好了嗎？', '還差一點，等等一起去弄吧！'] },
      { label: '聊祭典的節目', lines: ['聽說祭典上會有表演！', '好期待，我一定要去看。'] },
      { label: '抱怨祭典好忙', lines: ['為了祭典，這幾天忙到腳都酸了。', '辛苦了，辦完就能好好休息了。'] },
    ],
    thoughts: ['祭典那天會有多少人來呢？', '燈籠要掛在哪裡才好看？', '祭典還有什麼我能幫忙的？', '好久沒這麼期待一件事了。'],
  },
  romance: {
    chat: 1.2, warmth: 1.5,
    errand: { sceneId: 'florist-interior', action: '去花房挑一束花', journal: '突然想去花房挑一束花', chance: 0.35, skipRoles: ['florist'] },
    topicChance: 0.3,
    topics: [
      { label: '聊鎮上誰喜歡誰', lines: ['你有沒有覺得最近鎮上的人都怪怪的？', '春天嘛，大家心情都不一樣了。'] },
      { label: '聊喜歡的人', lines: ['如果喜歡一個人，該怎麼開口？', '直接說出來，對方會懂的。'] },
      { label: '幫人牽線', lines: ['我覺得你們兩個很配耶！', '別、別亂說啦……'] },
    ],
    thoughts: ['剛剛那個眼神，是什麼意思呢？', '如果能多跟那個人說說話就好了。', '春天的風，讓人心裡癢癢的。', '要不要鼓起勇氣說出來呢……'],
  },
  mystery: {
    incidents: 2.5, theft: 2.5,
    errand: { sceneId: 'police-station', action: '去警察局問問案情', journal: '想去警察局問問案情有沒有進展', chance: 0.25, skipRoles: ['police'] },
    topicChance: 0.35,
    topics: [
      { label: '猜誰是犯人', lines: ['你覺得最近偷東西的是誰？', '不知道，可是我晚上都把門鎖好了。'] },
      { label: '交換線索', lines: ['我昨天看到有人在店門口晃來晃去。', '真的嗎？要不要告訴阿正？'] },
      { label: '擔心失竊', lines: ['我的東西會不會也被偷？', '別擔心，阿正一定會查出來的。'] },
    ],
    thoughts: ['到底是誰在偷東西？', '剛剛那個人，是不是有點可疑？', '出門前得再檢查一次門窗。', '要是我先找到線索就好了。'],
  },
  shop: {
    errand: { sceneId: 'market-interior', action: '去雜貨鋪捧場', journal: '想去雜貨鋪買點東西捧個場', chance: 0.5, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊雜貨鋪的生意', lines: ['雜貨鋪最近客人好少。', '我們多去買點東西吧。'] },
      { label: '替雜貨鋪出主意', lines: ['雜貨鋪要不要辦個特價日？', '好主意，去跟阿辰說說看！'] },
      { label: '擔心小鎮的店', lines: ['要是雜貨鋪關了，我們去哪買菜？', '所以更要幫忙撐下去。'] },
    ],
    thoughts: ['雜貨鋪今天有客人嗎？', '要不要順路去雜貨鋪買點東西？', '阿辰最近看起來好累。', '小鎮的店，少了哪一間都不行。'],
  },
  election: {
    chat: 1.4,
    errand: { sceneId: 'outdoor', action: '到布告欄看選舉的消息', journal: '想去布告欄看看選舉有什麼新消息', chance: 0.3 },
    topicChance: 0.35,
    topics: [
      { label: '聊誰會當鎮長', lines: ['你覺得下一任鎮長會是誰？', '我心裡有個人選，不過先保密。'] },
      { label: '拉票', lines: ['如果有人參選，你會支持誰？', '要看誰真的替大家著想。'] },
      { label: '聊想要的鎮長', lines: ['我希望新鎮長多辦點活動。', '我只希望路燈晚上會亮。'] },
    ],
    thoughts: ['誰最適合當鎮長呢？', '要不要乾脆自己出來選？', '大家好像都在比較誰人緣好。', '新的鎮長，會讓小鎮變成什麼樣子？'],
  },
  storm: {
    incidents: 1.3, stormDay: STORM_DAY,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪囤糧食', journal: '想趁暴風雨來之前去雜貨鋪囤點糧食', chance: 0.45, skipRoles: ['market'], untilDay: STORM_DAY },
    topicChance: 0.3,
    topics: [
      { label: '聊暴風雨', lines: ['聽說暴風雨快來了，你準備好了嗎？', '窗戶還沒補，等等就去弄。'] },
      { label: '互相照應', lines: ['暴風雨那天，要不要來我家一起躲？', '好啊，人多比較安心。'] },
      { label: '擔心暴風雨', lines: ['溪水會不會漲上來？', '別擔心，消防局的人都準備好了。'] },
    ],
    thoughts: ['天色看起來越來越不妙了。', '家裡的糧食夠撐幾天嗎？', '窗戶得再釘牢一點。', '獨居的鄰居不知道準備好了沒。'],
  },
  cooking: {
    chat: 1.1,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪挑比賽用的食材', journal: '想去雜貨鋪挑比賽要用的食材', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊比賽要做的菜', lines: ['你比賽要做什麼菜？', '祕密！到時候你就知道了。'] },
      { label: '交換食譜', lines: ['這道菜要怎麼做才好吃？', '火候是關鍵，我教你。'] },
      { label: '猜誰會贏', lines: ['你覺得誰會拿冠軍？', '我賭小米，那個甜點太犯規了。'] },
    ],
    thoughts: ['比賽那天要做什麼菜好呢？', '醬汁的味道還差一點。', '不知道評審喜歡什麼口味。', '別人的菜好像都很厲害……'],
  },
  sports: {
    chat: 1.2, quarrel: 1.2,
    errand: { sceneId: 'outdoor', action: '在街上練跑', journal: '突然想去街上練跑', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '找隊友', lines: ['拔河要不要跟我同一隊？', '好啊，我們一定贏！'] },
      { label: '聊練習', lines: ['你今天練了多久？', '腿好痠，可是好像跑得比較快了。'] },
      { label: '互相嗆聲', lines: ['賽跑那天我不會讓你的！', '哼，到時候看誰先到終點。'] },
    ],
    thoughts: ['今天的練習還不夠。', '起跑那一下要再快一點。', '拔河的隊友要找力氣大的。', '運動會那天會不會下雨？'],
  },
  fishing: {
    errand: { sceneId: 'outdoor', action: '到溪邊釣魚', journal: '想去溪邊碰碰運氣，釣條大魚', chance: 0.4, skipRoles: ['fisher'] },
    topicChance: 0.3,
    topics: [
      { label: '吹噓釣到的魚', lines: ['我昨天釣到一條這麼大的！', '你上次說的比這個還大。'] },
      { label: '請教釣魚', lines: ['釣魚到底有什麼訣竅？', '耐心，還有一點運氣。'] },
      { label: '打聽釣點', lines: ['哪裡比較容易釣到魚？', '這是祕密，不能說。'] },
    ],
    thoughts: ['今天會不會釣到大魚？', '魚餌好像該換一種。', '那條跑掉的魚，一定是最大的。', '溪邊的風好舒服。'],
  },
  art: {
    errand: { sceneId: 'cafe-interior', action: '去咖啡館看展場布置', journal: '想去咖啡館看看藝術展準備得怎樣', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '聊要展的作品', lines: ['你要展出什麼作品？', '還在想，好怕被笑。'] },
      { label: '聊靈感', lines: ['你都從哪裡找靈感？', '散步的時候，靈感會自己跑出來。'] },
      { label: '看不懂藝術', lines: ['藝術到底要怎麼看？', '喜歡就好，不用看懂。'] },
    ],
    thoughts: ['靈感到底在哪裡？', '這樣的作品，拿得出手嗎？', '好想看看大家都做了什麼。', '也許我也有一點藝術天分？'],
  },
  tourist: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '在街上整理門面', journal: '想去街上把小鎮整理得漂亮一點', chance: 0.35 },
    topicChance: 0.3,
    topics: [
      { label: '推薦景點', lines: ['記者來了要帶他去哪？', '當然是湖邊，夕陽最美。'] },
      { label: '擔心小鎮變了', lines: ['小鎮出名以後，會不會變得很吵？', '有點擔心，但生意會變好吧。'] },
      { label: '練習上鏡頭', lines: ['如果被拍到，要說什麼才好？', '就說這裡是最好的小鎮！'] },
    ],
    thoughts: ['記者會喜歡這裡嗎？', '要穿哪件衣服上鏡頭呢？', '小鎮最美的是哪裡？', '出名了，還會是原本的小鎮嗎？'],
  },
  feud: {
    chat: 1.2, quarrel: 1.8,
    errand: { sceneId: 'outdoor', action: '到溪邊看預定蓋橋的地方', journal: '想去溪邊看看預定蓋橋的地方', chance: 0.25 },
    topicChance: 0.4,
    topics: [
      { label: '爭論蓋橋', lines: ['你贊成蓋橋嗎？', '當然反對！那片風景多美。'] },
      { label: '拉攏站邊', lines: ['你站哪一邊？', '我還在想，兩邊都有道理。'] },
      { label: '想讓大家和好', lines: ['大家為了一座橋吵成這樣，值得嗎？', '是啊，鄰居比橋重要。'] },
    ],
    thoughts: ['蓋橋到底是好是壞？', '剛剛那個人的說法，好像也有道理。', '為什麼一座橋能讓大家吵成這樣？', '再吵下去，鄰居都要變仇人了。'],
  },
  rumor: {
    chat: 1.3, quarrel: 1.3,
    errand: { sceneId: 'library-interior', action: '去圖書館查證聽到的事', journal: '想去圖書館查查聽到的事是不是真的', chance: 0.2, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '傳八卦', lines: ['你有沒有聽說那件事？', '聽了，可是真的假的？'] },
      { label: '澄清謠言', lines: ['那個謠言根本不是真的！', '我就知道，誰在亂傳啊。'] },
      { label: '猜謠言的源頭', lines: ['到底是誰開始傳的？', '我有點懷疑某個人……'] },
    ],
    thoughts: ['剛剛聽到的那件事，是真的嗎？', '我是不是也被說了什麼？', '到底是誰在傳這些話？', '聽到的事，還是先別說出去吧。'],
  },
  ghost: {
    incidents: 1.3, theft: 1.5,
    errand: { sceneId: 'library-interior', action: '去圖書館看看鬧鬼的地方', journal: '壯著膽子想去圖書館看看鬧鬼的地方', chance: 0.3, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '聊鬼故事', lines: ['你聽說圖書館的白影了嗎？', '別說了，我晚上會睡不著！'] },
      { label: '不信有鬼', lines: ['世上哪有鬼，一定是有人惡作劇。', '那你今晚敢一個人去嗎？'] },
      { label: '約去探險', lines: ['今晚要不要一起去圖書館探險？', '……你先走前面。'] },
    ],
    thoughts: ['剛剛那個聲音是什麼？', '世上真的有鬼嗎？', '晚上還是早點回家好了。', '說不定只是一隻貓。'],
  },
  treasure: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '在街上找寶藏的線索', journal: '想去街上找找藏寶圖上的線索', chance: 0.4 },
    topicChance: 0.35,
    topics: [
      { label: '交換寶藏線索', lines: ['藏寶圖上那棵樹，會不會是噴泉旁那棵？', '有可能！等等一起去看。'] },
      { label: '組隊找寶藏', lines: ['要不要一起找寶藏？找到對分。', '好，可是不准偷跑。'] },
      { label: '懷疑寶藏', lines: ['寶藏真的存在嗎？', '管它的，找的過程也很好玩。'] },
    ],
    thoughts: ['寶藏到底埋在哪裡？', '那個記號，好像在哪裡看過。', '要是被別人先找到怎麼辦？', '找到寶藏的話，第一個要告訴誰？'],
  },
  lostcat: {
    errand: { sceneId: 'outdoor', action: '在街上找麻糬', journal: '想去街上找找走失的麻糬', chance: 0.45 },
    topicChance: 0.35,
    topics: [
      { label: '問有沒有看到麻糬', lines: ['你有看到麻糬嗎？', '沒有耶，我也很擔心。'] },
      { label: '想念麻糬', lines: ['麻糬以前最愛在噴泉邊睡午覺。', '對啊，好想念牠。'] },
      { label: '互相打氣', lines: ['麻糬一定會回來的。', '嗯，我們再找找看。'] },
    ],
    thoughts: ['麻糬現在會不會肚子餓？', '剛剛那個橘色的影子是不是牠？', '今天也要多走幾條巷子找找。', '貓最後都會回家的吧。'],
  },
  heatwave: {
    weather: 'sunny', chat: 0.8, quarrel: 1.5,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館吹冷氣喝冰的', journal: '熱得受不了，想去咖啡館喝杯冰的', chance: 0.4, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '抱怨好熱', lines: ['好熱喔，熱到不想動。', '我已經融化了。'] },
      { label: '交換消暑妙招', lines: ['你都怎麼消暑？', '吃冰！一天三支。'] },
      { label: '擔心怕熱的人', lines: ['獨居的老人家還好嗎？', '等等一起去看看吧。'] },
    ],
    thoughts: ['好熱……什麼都不想做。', '冰箱裡還有冰嗎？', '這種天氣，脾氣都變差了。', '要記得多喝水。'],
  },
  cleanup: {
    errand: { sceneId: 'outdoor', action: '在街上掃地撿垃圾', journal: '捲起袖子，想去街上掃地撿垃圾', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '分工打掃', lines: ['等等你掃這邊，我掃那邊。', '好，掃完一起喝飲料！'] },
      { label: '抱怨亂丟垃圾', lines: ['怎麼會有人把垃圾丟在這裡？', '太過分了，抓到要罰他。'] },
      { label: '打掃的成就感', lines: ['掃乾淨以後，小鎮看起來好舒服。', '對啊，辛苦是值得的。'] },
    ],
    thoughts: ['那個角落還沒掃到。', '乾淨的街道，走起來就是不一樣。', '又是誰亂丟垃圾？', '掃完要好好洗個澡。'],
  },
  concert: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '到噴泉廣場聽排練', journal: '想去噴泉廣場聽聽音樂會的排練', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '聊要表演什麼', lines: ['你音樂會要上台嗎？', '想啊，可是好緊張。'] },
      { label: '聊喜歡的歌', lines: ['你最喜歡哪首歌？', '有一首我一聽就想跟著哼。'] },
      { label: '聊舞台', lines: ['舞台搭得怎樣了？', '快好了，就差燈。'] },
    ],
    thoughts: ['上台的時候會不會忘詞？', '那段旋律一直在腦子裡轉。', '音樂會那天天氣要好啊。', '要坐哪裡才聽得最清楚呢？'],
  },
  fleamarket: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '到廣場逛跳蚤市集', journal: '想去廣場的跳蚤市集挖寶', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '聊要賣什麼', lines: ['你要拿什麼去市集賣？', '一堆舊書，可是每本都捨不得。'] },
      { label: '炫耀挖到的寶', lines: ['你看，我用一顆蘋果換到這個！', '這也太划算了吧！'] },
      { label: '討價還價', lines: ['這個算我便宜一點嘛。', '好啦，看在你是鄰居的份上。'] },
    ],
    thoughts: ['那件舊外套，到底要不要賣？', '說不定能在市集上挖到寶。', '家裡的東西怎麼這麼多？', '別人不要的，也許正是我要的。'],
  },
  movienight: {
    chat: 1.2, warmth: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館找電影的原著', journal: '想去圖書館找找電影的原著小說', chance: 0.3, skipRoles: ['librarian'] },
    topicChance: 0.3,
    topics: [
      { label: '聊要看哪部片', lines: ['電影夜你投哪一部？', '我投那部老愛情片。'] },
      { label: '約看電影', lines: ['電影夜要不要坐一起？', '好啊，我帶爆米花！'] },
      { label: '聊喜歡的電影', lines: ['你看過最感動的電影是哪部？', '有一部我每看必哭。'] },
    ],
    thoughts: ['到底要投哪一部呢？', '電影夜要坐在誰旁邊……', '晚上會不會冷？要帶毯子。', '好久沒看電影了。'],
  },
  wedding: {
    chat: 1.2, warmth: 1.4,
    errand: { sceneId: 'florist-interior', action: '去花房幫忙綁婚禮的花', journal: '想去花房幫忙綁婚禮要用的花', chance: 0.4, skipRoles: ['florist'] },
    topicChance: 0.3,
    topics: [
      { label: '聊婚禮的準備', lines: ['婚禮那天你要穿什麼？', '還在煩惱，你呢？'] },
      { label: '聊結婚禮物', lines: ['要送新人什麼禮物好？', '送點實用的吧，像一組鍋子。'] },
      { label: '聊自己的心事', lines: ['看別人結婚，有點羨慕。', '你的那個人，也許就快出現了。'] },
    ],
    thoughts: ['婚禮那天一定很美。', '要送什麼禮物才好呢？', '如果是我，會想要什麼樣的婚禮？', '有點羨慕那對新人。'],
  },
  rivalry: {
    chat: 1.2, quarrel: 1.4,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館試吃新品', journal: '想去咖啡館試吃那個引起大戰的新品', chance: 0.4, skipRoles: ['coffee', 'baker'] },
    topicChance: 0.35,
    topics: [
      { label: '選邊站', lines: ['你挺咖啡館還是麵包店？', '我兩邊都吃，比較划算。'] },
      { label: '比口味', lines: ['咖啡館那個比較香吧？', '可是麵包店的比較大一個！'] },
      { label: '勸和', lines: ['兩家老闆這樣吵下去不好吧。', '對啊，大家都是鄰居。'] },
    ],
    thoughts: ['到底哪一家比較好吃？', '今天要去哪一家呢……', '兩家老闆會不會吵起來？', '要是能兩種一起吃就好了。'],
  },
  reunion: {
    chat: 1.3, warmth: 1.4,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館聊以前的事', journal: '想去咖啡館跟大家聊聊以前的事', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '聊往事', lines: ['你還記得我們小時候在溪邊抓魚嗎？', '記得！你還掉進水裡。'] },
      { label: '翻舊照片', lines: ['你看這張，那時候大家都好年輕。', '那時候小鎮還沒有這麼多房子呢。'] },
      { label: '聊老朋友', lines: ['你覺得他會變很多嗎？', '人會變，但心應該不會。'] },
    ],
    thoughts: ['好久沒見了，他還好嗎？', '那時候為什麼要吵那一架呢？', '小鎮變了好多。', '見到面，第一句話要說什麼？'],
  },
  letters: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '到郵筒附近看誰在投信', journal: '想去郵筒附近看看是誰在投匿名信', chance: 0.3, skipRoles: ['postal'] },
    topicChance: 0.35,
    topics: [
      { label: '猜寫信的人', lines: ['你覺得匿名信是誰寫的？', '字那麼工整，一定是常讀書的人。'] },
      { label: '聊收到的信', lines: ['我的信上說，謝謝我那天幫忙。', '好溫暖！我的就有點嚇人了。'] },
      { label: '想回信', lines: ['要是能回信就好了。', '放在郵筒旁邊，說不定他會看到。'] },
    ],
    thoughts: ['那封信，到底是誰寫的？', '信上說的那件事，他怎麼會知道？', '也許我也該寫一封信給誰。', '明天信箱裡會不會又有信？'],
  },
  lights: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '到山坡上找怪光', journal: '想去山坡上看看那道怪光', chance: 0.35 },
    topicChance: 0.35,
    topics: [
      { label: '猜怪光是什麼', lines: ['你覺得那道光是什麼？', '我賭是外星人！'] },
      { label: '聊目擊經過', lines: ['我昨晚好像看到它在轉圈！', '真的假的？今晚我也要去。'] },
      { label: '有點害怕', lines: ['要是真的是外星人怎麼辦？', '那就請它喝杯咖啡吧。'] },
    ],
    thoughts: ['今晚會不會又出現？', '如果真的是外星人……', '那道光，好像在跟我們打招呼。', '山上晚上好冷，要多穿一點。'],
  },
  stranger: {
    chat: 1.2,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館看旅人在寫什麼', journal: '想去咖啡館看看那位旅人在寫什麼', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.35,
    topics: [
      { label: '猜旅人的來歷', lines: ['那個戴帽子的人，到底是誰？', '聽說是從很遠的城市來的。'] },
      { label: '聊旅人在寫什麼', lines: ['他每天寫個不停，在寫什麼啊？', '我偷看到一眼，好像是地圖。'] },
      { label: '懷疑旅人', lines: ['他會不會是壞人？', '我覺得他只是有點寂寞。'] },
    ],
    thoughts: ['那位旅人，到底在找什麼？', '要不要鼓起勇氣去打招呼？', '他的帽子底下，藏著什麼故事？', '說不定他也覺得這裡很好。'],
  },
  blackout: {
    chat: 1.3, warmth: 1.2, incidents: 1.2,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪買蠟燭和電池', journal: '想去雜貨鋪買點蠟燭和電池', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.35,
    topics: [
      { label: '抱怨停電', lines: ['冰箱裡的東西都快壞了。', '乾脆今晚一起煮掉吧！'] },
      { label: '燭光聊天', lines: ['沒有電，晚上反而好安靜。', '對啊，好久沒看到這麼多星星。'] },
      { label: '互相幫忙', lines: ['我家還有多的蠟燭，要不要？', '太好了，謝謝你！'] },
    ],
    thoughts: ['電什麼時候才會來？', '燭光下的小鎮，其實也挺美的。', '手電筒的電池快沒了。', '少了電，好像多了點時間。'],
  },
  flu: {
    chat: 0.7, warmth: 1.3,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪買薑和蜂蜜', journal: '想去雜貨鋪買點薑和蜂蜜煮薑湯', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.35,
    topics: [
      { label: '互相關心', lines: ['你的感冒好點了嗎？', '好多了，謝謝你的薑湯。'] },
      { label: '交換偏方', lines: ['喝蜂蜜檸檬最有效了。', '我家都喝薑湯配黑糖。'] },
      { label: '抱怨生病', lines: ['咳了好幾天，好難受。', '快回家躺著，我幫你跑腿。'] },
    ],
    thoughts: ['喉嚨好像有點癢……', '今天要早點睡。', '那位鄰居一個人住，不知道好點沒。', '好想趕快好起來去散步。'],
  },
  drought: {
    weather: 'sunny', quarrel: 1.3,
    errand: { sceneId: 'outdoor', action: '到溪邊看水位', journal: '想去溪邊看看水位又降了多少', chance: 0.35 },
    topicChance: 0.35,
    topics: [
      { label: '擔心溪水', lines: ['溪水又少了一截。', '再不下雨就麻煩了。'] },
      { label: '交換省水妙招', lines: ['我洗菜的水都拿去澆花了。', '好聰明，我也來試試。'] },
      { label: '為用水吵架', lines: ['聽說有人偷偷用水洗車！', '太過分了，大家都在省耶。'] },
    ],
    thoughts: ['今天會不會下雨？', '花都快枯了……', '每一滴水都要省著用。', '天好藍，可是好渴。'],
  },
  blossom: {
    chat: 1.3, warmth: 1.3,
    errand: { sceneId: 'outdoor', action: '到湖邊賞花', journal: '想去湖邊看看花開得怎樣', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '約賞花', lines: ['週末要不要一起去湖邊賞花？', '好啊，我帶便當！'] },
      { label: '聊花', lines: ['你最喜歡哪一種花？', '粉紅色的那種，我叫不出名字。'] },
      { label: '花粉過敏', lines: ['哈啾！花好美，可是我好癢。', '要不要戴個口罩？'] },
    ],
    thoughts: ['花開得正好。', '要約誰一起去賞花呢？', '花瓣飄下來的樣子好美。', '花謝之前，一定要去看一次。'],
  },
  harvest: {
    chat: 1.2,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪幫忙搬收成', journal: '想去雜貨鋪幫忙搬收成的作物', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊收成', lines: ['今年的南瓜好大一顆！', '我家的番薯也長得很好。'] },
      { label: '聊豐收宴', lines: ['豐收宴你要帶什麼菜？', '我想做烤南瓜。'] },
      { label: '抱怨好累', lines: ['搬了一整天，腰好痠。', '辛苦了，豐收宴多吃一點。'] },
    ],
    thoughts: ['今年的收成真好。', '豐收宴要做什麼菜呢？', '秋天的風，有稻子的味道。', '忙完要好好睡一覺。'],
  },
  firstsnow: {
    chat: 1.1, warmth: 1.2,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館喝熱可可', journal: '冷得受不了，想去咖啡館喝杯熱可可', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '等下雪', lines: ['你覺得今年真的會下雪嗎？', '希望會！我想堆雪人。'] },
      { label: '怕冷', lines: ['好冷喔，手都凍僵了。', '來，這個暖暖包給你。'] },
      { label: '準備過冬', lines: ['你家的柴火夠嗎？', '還差一點，明天去山上撿。'] },
    ],
    thoughts: ['今天會下雪嗎？', '好想堆一個雪人。', '被窩外面好冷……', '第一場雪，要跟誰一起看呢？'],
  },
  newyear: {
    chat: 1.3, warmth: 1.3,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪辦年貨', journal: '想去雜貨鋪辦點年貨', chance: 0.45, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '聊年貨', lines: ['你年貨辦好了嗎？', '還沒，糖果好難選。'] },
      { label: '聊團圓飯', lines: ['除夕要跟誰一起吃飯？', '要不要來我家？人多熱鬧。'] },
      { label: '提早拜年', lines: ['新年快樂，恭喜發財！', '紅包拿來！哈哈。'] },
    ],
    thoughts: ['今年過得真快。', '團圓飯要準備什麼菜？', '新的一年，想做點不一樣的事。', '一個人過年的鄰居，要不要邀他來？'],
  },
  garden: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '到菜園澆水', journal: '想去菜園看看自己的菜長得怎樣', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '比誰的菜好', lines: ['你的番茄紅了沒？', '還沒，可是我的小黃瓜長好長了！'] },
      { label: '抓蟲', lines: ['我的菜又被蟲吃了！', '試試看灑點辣椒水。'] },
      { label: '交換種子', lines: ['我有多的種子，要不要？', '好啊，我用番茄苗跟你換。'] },
    ],
    thoughts: ['菜苗今天有長高嗎？', '該去澆水了。', '好想吃自己種的菜。', '那隻蟲又來了……'],
  },
  band: {
    chat: 1.2,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館聽樂團練習', journal: '想去咖啡館聽聽樂團練習', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '搶當主唱', lines: ['主唱應該讓我來！', '你上次唱歌，狗都跑了耶。'] },
      { label: '想團名', lines: ['樂團要叫什麼名字？', '「晨光與他的朋友們」怎麼樣？'] },
      { label: '檢討練習', lines: ['你那段鼓又打快了。', '我太興奮了嘛！'] },
    ],
    thoughts: ['那段和聲還沒練好。', '團名到底要叫什麼？', '站在台上會是什麼感覺？', '手指好痛，可是好開心。'],
  },
  bookclub: {
    chat: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館借讀書會的書', journal: '想去圖書館借讀書會要讀的書', chance: 0.35, skipRoles: ['librarian'] },
    topicChance: 0.3,
    topics: [
      { label: '聊劇情', lines: ['你讀到哪裡了？', '別爆雷！我才讀到一半。'] },
      { label: '爭論主角', lines: ['主角最後那個決定太傻了。', '我倒覺得他很勇敢。'] },
      { label: '偷懶沒讀', lines: ['其實我只看了結局……', '我連書都還沒借。'] },
    ],
    thoughts: ['主角為什麼要那樣做？', '今晚要再讀一章。', '結局會是什麼呢？', '那句話寫得真好。'],
  },
  health: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '在街上快走', journal: '想去街上快走幾圈', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '互相監督', lines: ['你今天走了幾步？', '一萬步！你呢？'] },
      { label: '偷吃宵夜', lines: ['我昨晚偷吃了一碗泡麵……', '噓，我也是。'] },
      { label: '約運動', lines: ['明天早上一起去跑步？', '好，可是我起不來。'] },
    ],
    thoughts: ['今天的步數還不夠。', '好想吃甜的……', '早睡早起，身體真的變輕了。', '明天要記得早起。'],
  },
}

const renamedRules = new Map<string, { version: number; rules: ThemeRules }>()
/** 主題的規則；聊天話題和內心話裡寫死的名字換成這場遊戲做那個職業的人。 */
export function themeRules(theme: Pick<TownTheme, 'id'> | undefined): ThemeRules | undefined {
  const rules = theme ? THEME_RULES[theme.id] : undefined
  if (!theme || !rules) return rules
  const cached = renamedRules.get(theme.id)
  if (cached?.version === castVersion()) return cached.rules
  const next: ThemeRules = {
    ...rules,
    ...(rules.topics ? { topics: rules.topics.map(({ label, lines }) => ({ label: renameText(label), lines: [renameText(lines[0]), renameText(lines[1])] as const })) } : {}),
    ...(rules.thoughts ? { thoughts: rules.thoughts.map(renameText) } : {}),
  }
  renamedRules.set(theme.id, { version: castVersion(), rules: next })
  return next
}

/** 沒有 AI 時，內心話會想到的主題句；自己寫的主題用通用的說法。 */
export function themeThoughtsFor(theme: Pick<TownTheme, 'id' | 'name'> | undefined): readonly string[] {
  if (!theme) return []
  return themeRules(theme)?.thoughts ?? [`${theme.name}……鎮上大家好像都很在意。`, `說到${theme.name}，我能做點什麼呢？`, `大家對${theme.name}的看法好像都不一樣。`]
}

/** 有主題時的天氣：暴風雨主題在那一天一定颳暴風雨，前一天下午起天色轉陰；熱浪天天大太陽。 */
export function themedWeather<W extends string>(theme: Pick<TownTheme, 'id'> | undefined, minutes: number, base: W): W | 'storm' | 'cloudy' | 'sunny' {
  const fixed = themeRules(theme)?.weather
  if (fixed) return fixed
  const day = themeRules(theme)?.stormDay
  if (day === undefined) return base
  const today = Math.floor(minutes / 1440)
  const minute = minutes % 1440
  if (today === day && minute >= 360) return 'storm'
  if ((today === day - 1 && minute >= 720) || (today === day && minute < 360)) return base === 'sunny' || base === 'fog' ? 'cloudy' : base
  return base
}
