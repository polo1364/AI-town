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
  // —— 熱鬧活動 ——
  {
    id: 'kite', name: '風箏大賽', emoji: '🪁', summary: '湖邊辦風箏大賽，大家自己做風箏比誰飛得高，也有人的風箏一直掉下來。',
    prompt: '週末湖邊要辦風箏大賽。大家忙著自己做風箏：有人畫圖案、有人研究怎麼飛得高、有人偷偷改造骨架，也有人的風箏怎麼放都掉下來。',
    notice: '週末湖邊風箏大賽！自己做的風箏才能參加喔！',
    roles: {
      crafter: '做一只最會飛的風箏', artist: '在風箏上畫最美的圖案', ranger: '找出湖邊風最大的地方', teacher: '教大家紮風箏骨架',
      mechanic: '研究讓風箏飛更高的辦法', blogger: '拍下風箏滿天飛的照片', mayor: '讓風箏大賽順利舉行',
    },
    generic: ['自己做一只風箏', '到湖邊練習放風箏', '約朋友一起組隊比賽'],
  },
  {
    id: 'nightmarket', name: '夜市開張', emoji: '🍢', summary: '廣場週末晚上變成夜市，大家搶著擺攤，比誰的攤位最多人排隊。',
    prompt: '鎮長決定週末晚上在廣場開夜市，誰都能擺一攤。大家忙著想賣什麼：有人賣拿手小吃、有人擺遊戲攤、有人只想逛吃一整晚，也有人嫌太吵睡不著。',
    notice: '週末晚上廣場夜市開張！想擺攤的快來報名！',
    roles: {
      coffee: '在夜市賣冰咖啡', baker: '在夜市賣現烤小餐包', pastry: '做夜市限定的甜點', market: '替大家批好擺攤的食材',
      fisher: '擺一攤烤魚', crafter: '擺一攤手作小物', police: '讓夜市平平安安', drifter: '在夜市擺個撈魚攤',
    },
    generic: ['想一樣能在夜市賣的東西', '約朋友一起逛夜市', '把夜市的小吃都吃一輪'],
  },
  {
    id: 'talentshow', name: '才藝表演會', emoji: '🎭', summary: '鎮上辦才藝表演會，有人苦練絕活，有人想上台又怕丟臉。',
    prompt: '小鎮要辦一場才藝表演會，每個人都可以上台。有人苦練絕活、有人到處找搭檔、有人報名後才後悔，也有人只想坐在台下喝采。',
    notice: '小鎮才藝表演會開放報名！什麼才藝都可以！',
    roles: {
      musician: '幫每個表演配樂', teacher: '當表演會的主持人', artist: '畫表演會的布景', fisher: '練一套拋魚竿的絕活',
      firefighter: '表演單手伏地挺身', mayor: '上台唱一首老歌', blogger: '幫每個表演拍照',
    },
    generic: ['想一個自己能表演的才藝', '找人一起練習', '鼓起勇氣報名上台'],
  },
  {
    id: 'photo', name: '小鎮攝影展', emoji: '📸', summary: '薇薇辦小鎮攝影展，大家拿起相機到處拍，想拍出小鎮最美的一面。',
    prompt: '薇薇發起小鎮攝影展，每個人都能交一張照片。大家拿著相機到處找角度：有人清晨去拍湖面、有人專拍鄰居的笑臉，也有人拍了一百張全是糊的。',
    notice: '小鎮攝影展開始收件！拍下你心中最美的小鎮！',
    roles: {
      blogger: '把攝影展辦得有聲有色', artist: '教大家怎麼構圖', ranger: '拍到山上的日出', fisher: '拍下湖面的晨霧',
      postal: '把照片做成明信片', librarian: '替每張照片寫說明', photographer: '拍出最好的一張照片',
    },
    generic: ['找一個最喜歡的角落拍照', '幫鄰居拍一張照片', '選出自己最滿意的一張'],
  },
  // —— 人與人 ——
  {
    id: 'kindness', name: '每日一善', emoji: '🤝', summary: '鎮長發起每日一善，大家搶著幫忙，有時幫倒忙，也有人偷偷做好事不留名。',
    prompt: '鎮長發起「每日一善」，每個人每天要替別人做一件好事。大家搶著幫忙：有人幫鄰居提菜、有人偷偷掃別人家門口，也有人熱心過頭幫了倒忙。',
    notice: '每日一善開始！每天替別人做一件好事吧！',
    roles: {
      mayor: '讓每日一善變成習慣', postal: '順路替大家跑腿', caretaker: '幫大家修好壞掉的東西', firefighter: '幫老人家搬重物',
      dealer: '偷偷做一件好事不被發現', drifter: '試著真心幫一次忙',
    },
    generic: ['每天幫一個人一件事', '謝謝幫過自己的人', '偷偷做一件好事'],
  },
  {
    id: 'giftswap', name: '年底交換禮物', emoji: '🎁', summary: '鎮上抽籤交換禮物，大家偷偷打聽對方喜歡什麼，還要假裝自己沒抽到。',
    prompt: '年底鎮上抽籤交換禮物，每個人都要替抽到的人準備一份禮物。大家偷偷打聽對方的喜好、假裝自己沒抽到，有人準備得太認真，也有人到最後一天才想起來。',
    notice: '年底交換禮物！抽到誰先保密，交換那天再揭曉！',
    roles: {
      market: '替大家準備包裝紙', crafter: '親手做一份禮物', postal: '幫大家偷偷送卡片', pastry: '烤一盒禮物餅乾',
      blogger: '打聽每個人抽到誰', dealer: '用最少的錢送最好的禮', mayor: '主持交換禮物的派對',
    },
    generic: ['打聽抽到的人喜歡什麼', '準備一份用心的禮物', '寫一張卡片'],
  },
  {
    id: 'jobswap', name: '交換工作日', emoji: '🔄', summary: '鎮長規定大家交換工作一天，咖啡師去賣菜、警察去烤麵包，亂成一團。',
    prompt: '鎮長宣布舉辦「交換工作日」，每個人都要去做別人的工作。咖啡館店長跑去顧雜貨鋪、警察在烤麵包，大家手忙腳亂，也終於知道別人的工作有多辛苦。',
    notice: '交換工作日來了！去體驗別人的工作吧！',
    roles: {
      coffee: '學會顧雜貨鋪', market: '學會煮一杯咖啡', police: '學會烤一爐麵包', baker: '當一天的警察',
      librarian: '去花房學插花', florist: '去圖書館整理書', mayor: '去當一天清潔工',
    },
    generic: ['去體驗一種別人的工作', '問問別人工作的訣竅', '謝謝平常辛苦工作的人'],
  },
  // —— 謎團事件 ——
  {
    id: 'timecapsule', name: '時光膠囊', emoji: '⏳', summary: '老鐵整修廣場時挖到一個時光膠囊，裡面的信寫給鎮上的人。',
    prompt: '老鐵整修廣場時挖出一個幾十年前埋下的時光膠囊，裡面有好多寫給「未來的小鎮」的信和舊照片。大家忙著找出寫信的人，也有人在信裡讀到了自己家的祕密。',
    notice: '廣場挖到時光膠囊！認得舊照片的人請來看看！',
    roles: {
      caretaker: '把時光膠囊完整挖出來', librarian: '查出每封信是誰寫的', postal: '把信送到收信人手上', blogger: '寫下時光膠囊的故事',
      teacher: '帶大家一起埋新的膠囊', mayor: '讓舊信回到主人身邊',
    },
    generic: ['看看舊照片裡有沒有認識的人', '寫一封給未來的信', '問問老鄰居以前的事'],
  },
  {
    id: 'statue', name: '雕像不見了', emoji: '🗿', summary: '廣場的老雕像一夜之間不見了，大家到處找，也互相懷疑是誰搬走的。',
    prompt: '某天早上，噴泉廣場那座老雕像突然不見了，只留下地上的拖痕。大家議論紛紛：有人當起偵探、有人懷疑是惡作劇，也有人說雕像是自己走掉的。',
    notice: '廣場的雕像不見了！有看到的人請告訴阿正！',
    roles: {
      police: '找回廣場的雕像', artist: '畫出雕像原本的樣子', caretaker: '查地上的拖痕通到哪', dealer: '別讓人知道雕像在哪',
      blogger: '追雕像失蹤的獨家新聞', mayor: '讓雕像早日回到廣場',
    },
    generic: ['留意雕像可能藏在哪', '問問鄰居那晚聽到什麼', '幫阿正一起找雕像'],
  },
  {
    id: 'radio', name: '深夜神秘廣播', emoji: '📻', summary: '每天深夜收音機都傳來一段神秘廣播，說的竟然是鎮上的事。',
    prompt: '最近每天深夜，收音機都會傳來一段沒人認得的聲音，說著鎮上昨天發生的事。大家又好奇又害怕：有人守在收音機旁、有人想找出訊號從哪來，也有人懷疑廣播的人就在身邊。',
    notice: '有人聽到深夜的神秘廣播嗎？有線索請告訴阿正！',
    roles: {
      mechanic: '找出廣播訊號從哪來', musician: '錄下每一晚的廣播', police: '查出是誰在廣播', blogger: '把廣播內容整理成筆記',
      librarian: '查小鎮以前的電台', drifter: '假裝什麼都不知道',
    },
    generic: ['晚上守在收音機旁聽', '想想廣播說的是誰', '找人一起猜廣播的人是誰'],
  },
  // —— 季節節日 ——
  {
    id: 'dragonboat', name: '端午划龍舟', emoji: '🐉', summary: '端午節湖上要划龍舟，大家組隊苦練，也忙著包粽子。',
    prompt: '端午節快到了，湖上要辦龍舟賽，各隊忙著苦練划槳、喊口號。也有人在家包粽子、縫香包，有人比起划船，更在意誰家的粽子好吃。',
    notice: '端午龍舟賽開始報名！湖邊見，順便來吃粽子！',
    roles: {
      fisher: '帶隊員熟悉湖上的水流', firefighter: '帶龍舟隊練體力', market: '準備包粽子的材料', baker: '包一鍋最香的粽子',
      musician: '當龍舟隊的鼓手', crafter: '縫香包送給大家', mayor: '在終點替大家加油',
    },
    generic: ['加入一支龍舟隊', '學包一顆粽子', '到湖邊替龍舟隊加油'],
  },
  {
    id: 'midautumn', name: '中秋烤肉賞月', emoji: '🥮', summary: '中秋節大家在湖邊烤肉賞月，搶烤肉架、分月餅，也有人只想吃柚子。',
    prompt: '中秋節到了，大家約好晚上在湖邊烤肉賞月。有人忙著搶好位子、有人準備月餅和柚子、有人負責生火卻一直生不起來，也有人只想安靜看月亮。',
    notice: '中秋夜湖邊烤肉賞月！自備肉片，月亮免費！',
    roles: {
      market: '替大家準備烤肉的食材', pastry: '做一盒手工月餅', baker: '烤一批蛋黃酥', fisher: '烤幾條湖裡的魚',
      firefighter: '顧好每一個烤肉架', librarian: '說一段嫦娥的故事', ranger: '找湖邊最適合賞月的位置',
    },
    generic: ['約好一起烤肉的朋友', '準備一樣帶去烤的東西', '找個好位置看月亮'],
  },
  {
    id: 'halloween', name: '萬聖節變裝', emoji: '🎃', summary: '萬聖節大家變裝挨家討糖，有人扮得太嚇人，也有人只想躲在家。',
    prompt: '萬聖節到了，鎮上要辦變裝遊行。大家忙著做服裝：有人扮成鬼、有人扮成鎮長、有人準備一大袋糖果，也有人被嚇到不敢出門。',
    notice: '萬聖節變裝遊行！不給糖就搗蛋，大家一起來！',
    roles: {
      pastry: '做一大盒萬聖節糖果', crafter: '幫大家縫變裝服', artist: '幫大家畫鬼臉妝', librarian: '辦一場鬼故事時間',
      drifter: '扮得最嚇人', mayor: '帶頭走變裝遊行',
    },
    generic: ['準備一套變裝服', '準備糖果等人來討', '約朋友一起去遊行'],
  },
  {
    id: 'christmas', name: '聖誕點燈', emoji: '🎄', summary: '廣場要辦聖誕點燈，大家掛燈飾、排練報佳音，也有人只想吃大餐。',
    prompt: '聖誕節快到了，廣場要辦點燈儀式。大家忙著掛燈飾、排練報佳音、準備聖誕大餐，有人搶著扮聖誕老人，也有人覺得一年到頭最怕過節。',
    notice: '聖誕點燈倒數！歡迎大家來廣場一起掛燈飾！',
    roles: {
      caretaker: '把廣場的燈飾掛好', musician: '帶大家練報佳音', pastry: '做一個聖誕樹蛋糕', postal: '幫大家送聖誕卡',
      mayor: '扮成聖誕老人', florist: '做聖誕花圈送鄰居',
    },
    generic: ['幫忙掛一串燈飾', '寫一張聖誕卡', '約朋友一起去看點燈'],
  },
  // —— 一起挑戰 ——
  {
    id: 'apprentice', name: '拜師學藝', emoji: '🛠️', summary: '大家互相拜師，學別人的拿手絕活，師父嚴格，徒弟笨手笨腳。',
    prompt: '鎮長提議大家互相拜師，跟別人學一樣拿手絕活：跟麵包師傅學揉麵、跟漁夫學打繩結、跟畫家學素描。師父有的嚴格、有的愛炫技，徒弟有的認真，也有人三天就想逃。',
    notice: '拜師學藝週！找一位師父，學一樣新本事！',
    roles: {
      baker: '收一個學做麵包的徒弟', fisher: '教人打漁夫結', artist: '教人畫素描', crafter: '教人做手工',
      mechanic: '教人修腳踏車', teacher: '自己也去拜一位師父', drifter: '找個師父學點正經事',
    },
    generic: ['找一位想拜的師父', '每天練習學到的本事', '把學會的東西教給別人'],
  },
  {
    id: 'quiz', name: '小鎮知識王', emoji: '🧠', summary: '鎮長辦小鎮知識問答，大家衝去圖書館啃書，也有人只想偷看題目。',
    prompt: '鎮長要辦一場「小鎮知識王」問答比賽，題目從小鎮歷史到湖裡有幾種魚都有。大家衝去圖書館啃書、互相出題考對方，有人信心滿滿，也有人想偷看題目。',
    notice: '小鎮知識王問答開打！冠軍有神秘大獎！',
    roles: {
      librarian: '替比賽出一百道題', teacher: '當問答比賽的主持人', fisher: '背熟湖裡所有的魚', ranger: '背熟山上所有的花草',
      blogger: '整理小鎮大事年表', dealer: '想辦法偷看題目', mayor: '準備冠軍的神秘大獎',
    },
    generic: ['每天讀一點小鎮的事', '找人互相出題', '在比賽裡答對一題'],
  },
  {
    id: 'mural', name: '一起畫壁畫', emoji: '🖌️', summary: '小沐提議把老圍牆畫成壁畫，全鎮一起拿刷子，也為了畫什麼吵起來。',
    prompt: '小沐提議把大街旁斑駁的老圍牆畫成一整面壁畫，誰都能畫一塊。大家拿起刷子，有人畫小鎮的風景、有人畫自己的店，也有人為了誰的圖畫在中間吵起來。',
    notice: '大街壁畫開工！帶一支刷子，畫一塊你的小鎮！',
    roles: {
      artist: '把壁畫的草稿畫好', caretaker: '先把老圍牆刷乾淨', teacher: '帶大家一起畫一塊', florist: '在壁畫上畫滿花',
      blogger: '記錄壁畫每天的樣子', mayor: '替壁畫揭幕',
    },
    generic: ['在壁畫上畫一小塊', '想想壁畫上要有什麼', '幫忙洗刷子、提油漆'],
  },
  {
    id: 'pavilion', name: '合力蓋涼亭', emoji: '🔨', summary: '湖邊要蓋一座涼亭，大家一起搬木頭、敲釘子，也有人只出一張嘴。',
    prompt: '鎮長決定在湖邊蓋一座涼亭，材料有了，只差人手。大家一起搬木頭、量尺寸、敲釘子，有人做得滿頭大汗，有人只會在旁邊指揮，也有人敲到自己的手指。',
    notice: '湖邊涼亭開工！有力出力，沒力來送茶水！',
    roles: {
      caretaker: '帶大家把涼亭蓋好', carpenter: '把涼亭的屋頂搭牢', mechanic: '修好工地的工具', firefighter: '扛最重的木頭',
      coffee: '替工地送茶水', artist: '替涼亭設計樣子', mayor: '在涼亭剪綵',
    },
    generic: ['去工地幫忙搬一趟木頭', '替工地的人送點吃的', '想想涼亭蓋好要做什麼'],
  },
  {
    id: 'fundraise', name: '替圖書館募款', emoji: '💝', summary: '圖書館屋頂漏水，大家想辦法募款修屋頂，義賣、表演樣樣來。',
    prompt: '小安的圖書館屋頂漏水，再不修書就要泡爛了。大家想辦法募款：有人辦義賣、有人捐出拿手點心、有人在街上表演，也有人只捐了一枚硬幣卻說得最多。',
    notice: '圖書館屋頂漏水，募款進行中！一起救救書吧！',
    roles: {
      librarian: '把漏水區的書搬到安全的地方', baker: '烤義賣用的麵包', pastry: '做義賣用的餅乾', musician: '在街上表演募款',
      caretaker: '估好修屋頂要多少錢', dealer: '在義賣上賺一點差價', mayor: '帶頭捐出第一筆錢',
    },
    generic: ['捐一點錢給圖書館', '拿一樣東西去義賣', '幫忙把書搬到乾的地方'],
  },
  // —— 小鎮考驗 ——
  {
    id: 'bridge', name: '聯外橋斷了', emoji: '🌉', summary: '唯一的聯外橋被沖斷，貨車進不來，大家得省著用、互相分。',
    prompt: '一場大雨把小鎮唯一的聯外橋沖斷了，貨車進不來，雜貨鋪的貨越來越少。大家得省著用、互相分享，有人囤貨、有人主動分東西，也有人急著想辦法修橋。',
    notice: '聯外橋斷了！物資請省著用，有多的分給鄰居！',
    roles: {
      market: '把剩下的貨公平分給大家', caretaker: '想辦法搭一座便橋', mechanic: '修好能用的車去載貨', fisher: '划船去對岸載物資',
      firefighter: '確保大家都平安', dealer: '別讓人發現自己囤了貨', mayor: '讓大家撐到橋修好',
    },
    generic: ['省著用家裡的東西', '把多的東西分給鄰居', '問問隔壁還缺什麼'],
  },
  {
    id: 'mosquito', name: '蚊子大作戰', emoji: '🦟', summary: '鎮上蚊子越來越多，大家清積水、掛蚊帳，也為了誰家的水缸吵起來。',
    prompt: '入夏後鎮上的蚊子突然多到不行，大家睡不好、腳上全是包。鎮長號召大家清積水、倒花盆底的水，有人認真到每天巡街，也有人為了自家水缸被翻吵了起來。',
    notice: '蚊子大作戰！家家戶戶一起清積水！',
    roles: {
      firefighter: '帶大家巡街清積水', florist: '把花盆底的積水倒乾淨', caretaker: '清乾淨每一條水溝', market: '進一批防蚊液',
      doctor: '教大家被叮了怎麼辦', mayor: '讓小鎮不再有蚊子',
    },
    generic: ['把家裡的積水倒掉', '幫鄰居一起清水溝', '晚上記得掛好蚊帳'],
  },
  {
    id: 'monkey', name: '猴子下山了', emoji: '🐒', summary: '山上的猴子跑進鎮上搶水果，大家又氣又好笑，阿森忙著把牠們送回山上。',
    prompt: '最近一群猴子從山上跑進鎮上，搶水果、翻垃圾、偷走晾著的衣服。大家又氣又好笑：有人追著猴子跑、有人偷偷餵牠們，阿森則忙著想辦法把猴子送回山上。',
    notice: '猴子下山了！請收好食物，不要餵猴子！',
    roles: {
      ranger: '把猴子平安送回山上', market: '把店裡的水果藏好', police: '別讓猴子嚇到大家', florist: '保住花房裡的花',
      blogger: '拍下猴子搗蛋的影片', drifter: '跟猴子交個朋友', mayor: '別讓猴子把小鎮翻過來',
    },
    generic: ['把家裡的食物收好', '看到猴子就告訴阿森', '忍住別偷偷餵猴子'],
  },
  // —— 奇妙小事 ——
  {
    id: 'wish', name: '許願池靈驗了', emoji: '🪙', summary: '有人說噴泉許願會成真，大家搶著丟硬幣，有人的願望真的實現了。',
    prompt: '鎮上傳說噴泉的池子許願會成真，因為有人的願望真的實現了。大家搶著去丟硬幣：有人求戀愛、有人求生意好，也有人偷偷撈硬幣，還有人想查出是誰在幫忙實現願望。',
    notice: '噴泉許願請排隊，硬幣請丟進池子裡！',
    roles: {
      caretaker: '每天清理池裡的硬幣', mayor: '把池裡的硬幣拿去做好事', dealer: '偷偷撈幾枚硬幣', blogger: '查出許願池為什麼靈驗',
      florist: '幫許願池種一圈花', drifter: '許一個說不出口的願',
    },
    generic: ['去噴泉許一個願', '偷偷幫別人實現願望', '打聽別人許了什麼願'],
  },
  {
    id: 'catmayor', name: '貓咪當鎮長', emoji: '🐈', summary: '一隻流浪貓被選為「榮譽鎮長」，大家搶著討好牠，真鎮長有點吃醋。',
    prompt: '一隻常在廣場曬太陽的流浪貓，被大家投票選為小鎮的「榮譽鎮長」。大家搶著餵牠、替牠蓋辦公室、猜牠的心意，真正的鎮長則有點吃醋，也有人懷疑貓根本不在乎。',
    notice: '恭喜橘貓當選榮譽鎮長！請勿打擾牠午睡。',
    roles: {
      mayor: '證明自己比貓更會當鎮長', crafter: '替貓鎮長做一頂小帽子', market: '進最好的貓罐頭', artist: '畫一張貓鎮長的肖像',
      blogger: '報導貓鎮長的一天', police: '當貓鎮長的保鑣', librarian: '讓貓鎮長在書架上睡覺',
    },
    generic: ['帶點吃的去拜見貓鎮長', '猜猜貓鎮長今天的心情', '幫貓鎮長找個舒服的地方睡'],
  },
  {
    id: 'dreams', name: '同一個夢', emoji: '🌙', summary: '一夜之間，全鎮的人都夢到同一個地方，大家想弄清楚夢的意思。',
    prompt: '某天早上，大家發現自己昨晚都做了同一個夢：湖邊有一扇發光的門。有人覺得是好兆頭、有人害怕晚上睡覺，也有人每天記下夢的內容，想拼出夢想說的事。',
    notice: '夢到湖邊那扇門的人，請到圖書館登記。',
    roles: {
      librarian: '收集每個人的夢', teacher: '查出夢是什麼意思', artist: '把夢裡的門畫出來', ranger: '到湖邊找那扇門',
      blogger: '把大家的夢寫成故事', drifter: '假裝自己沒做那個夢',
    },
    generic: ['把昨晚的夢記下來', '問問別人夢到什麼', '到湖邊看看夢裡的地方'],
  },
  {
    id: 'backwards', name: '顛倒日', emoji: '🙃', summary: '鎮長宣布顛倒日，大家做跟平常相反的事：害羞的人大聲說話、懶人早起。',
    prompt: '鎮長宣布今年的「顛倒日」：每個人都要做跟平常相反的事。害羞的人到處打招呼、愛說話的人整天閉嘴、愛睡覺的人早起跑步，也有人發現相反的自己其實也不錯。',
    notice: '顛倒日開始！今天做一件跟平常相反的事吧！',
    roles: {
      mayor: '當一天最聽話的鎮民', police: '當一天最調皮的人', drifter: '當一天最勤快的人', blogger: '整天不說別人的事',
      librarian: '大聲說一整天的話', dealer: '說一整天的真心話',
    },
    generic: ['做一件跟平常相反的事', '跟平常不太說話的人聊聊', '試試看平常不敢做的事'],
  },
]

/** 選單上分組顯示用：每個預設主題只屬於一組。 */
export const THEME_GROUPS: ReadonlyArray<{ label: string; emoji: string; ids: readonly string[] }> = [
  { label: '熱鬧活動', emoji: '🎉', ids: ['festival', 'concert', 'cooking', 'sports', 'fishing', 'art', 'tourist', 'fleamarket', 'movienight', 'kite', 'nightmarket', 'talentshow', 'photo'] },
  { label: '人與人', emoji: '💬', ids: ['romance', 'wedding', 'reunion', 'election', 'feud', 'rivalry', 'rumor', 'kindness', 'giftswap', 'jobswap'] },
  { label: '謎團事件', emoji: '🔍', ids: ['mystery', 'treasure', 'ghost', 'lostcat', 'letters', 'lights', 'stranger', 'timecapsule', 'statue', 'radio'] },
  { label: '季節節日', emoji: '🍂', ids: ['blossom', 'harvest', 'firstsnow', 'newyear', 'dragonboat', 'midautumn', 'halloween', 'christmas'] },
  { label: '一起挑戰', emoji: '🌱', ids: ['garden', 'band', 'bookclub', 'health', 'apprentice', 'quiz', 'mural', 'pavilion', 'fundraise'] },
  { label: '小鎮考驗', emoji: '⛈️', ids: ['shop', 'storm', 'heatwave', 'drought', 'blackout', 'flu', 'cleanup', 'bridge', 'mosquito', 'monkey'] },
  { label: '奇妙小事', emoji: '🪄', ids: ['wish', 'catmayor', 'dreams', 'backwards'] },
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
  kite: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '到湖邊練習放風箏', journal: '想去湖邊試試新風箏飛不飛得起來', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '比誰的風箏高', lines: ['我的風箏昨天飛到雲那麼高！', '那是風大，換我就飛更高。'] },
      { label: '做風箏', lines: ['風箏骨架要用什麼做才輕？', '竹子最好，我那邊還有幾根。'] },
      { label: '風箏掉下來', lines: ['我的風箏又卡在樹上了……', '走，我幫你拿下來。'] },
    ],
    thoughts: ['今天的風夠不夠大？', '風箏尾巴要再長一點。', '比賽那天千萬別下雨。', '小時候放風箏的感覺回來了。'],
  },
  nightmarket: {
    chat: 1.3,
    errand: { sceneId: 'outdoor', action: '到廣場逛夜市攤位', journal: '想去廣場看看夜市的攤位擺得怎樣', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '推薦小吃', lines: ['夜市哪一攤最好吃？', '烤魚那攤，我已經吃三串了。'] },
      { label: '聊擺攤', lines: ['你夜市要擺什麼攤？', '祕密，到時候來捧場就知道。'] },
      { label: '嫌夜市吵', lines: ['夜市好熱鬧，可是有點吵耶。', '一個禮拜一次，就忍耐一下吧。'] },
    ],
    thoughts: ['今晚夜市要先吃哪一攤？', '擺攤的東西準備夠了嗎？', '夜市的燈一亮，整條街都不一樣了。', '錢包好像越來越薄了……'],
  },
  talentshow: {
    chat: 1.2,
    errand: { sceneId: 'cafe-interior', action: '去咖啡館看大家排練', journal: '想去咖啡館看看大家排練得怎樣', chance: 0.35, skipRoles: ['coffee'] },
    topicChance: 0.3,
    topics: [
      { label: '聊要表演什麼', lines: ['你要表演什麼？', '還在想……要不要表演吞火？'] },
      { label: '怕上台', lines: ['我一想到要上台，手就開始抖。', '別怕，台下都是熟人啦。'] },
      { label: '找搭檔', lines: ['要不要跟我一起說相聲？', '好啊，可是你要負責講笑點。'] },
    ],
    thoughts: ['上台的時候，會不會忘詞？', '這個絕活練得夠不夠熟？', '好想看看大家都會什麼。', '說不定我也有隱藏的才藝。'],
  },
  photo: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '在街上找角度拍照', journal: '想去街上拍幾張小鎮的照片', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '比照片', lines: ['你拍到什麼好照片了？', '湖邊的夕陽，可惜手抖了一下。'] },
      { label: '請人當模特兒', lines: ['可以幫你拍一張嗎？', '欸，我還沒梳頭髮啦！'] },
      { label: '聊最美的地方', lines: ['你覺得小鎮哪裡最好拍？', '清晨的湖邊，霧還沒散的時候。'] },
    ],
    thoughts: ['這個角度好像不錯。', '光線再暗一點就可惜了。', '要交哪一張照片才好？', '原來小鎮有這麼多沒注意過的角落。'],
  },
  kindness: {
    chat: 1.2, warmth: 1.4, quarrel: 0.7,
    errand: { sceneId: 'outdoor', action: '到街上看誰需要幫忙', journal: '想去街上看看有沒有人需要幫忙', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '分享好事', lines: ['我今天幫鄰居把菜提回家了！', '我也是，還順便幫人澆了花。'] },
      { label: '幫倒忙', lines: ['我幫人擦窗戶，結果把花盆打翻了……', '心意到了就好啦。'] },
      { label: '道謝', lines: ['謝謝你昨天幫我修門。', '小事，鄰居嘛。'] },
    ],
    thoughts: ['今天還沒做好事呢。', '被人道謝的感覺真好。', '那個人好像需要幫忙。', '原來幫別人，自己也會開心。'],
  },
  giftswap: {
    chat: 1.2, warmth: 1.3,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪挑禮物', journal: '想去雜貨鋪替抽到的人挑禮物', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '打聽喜好', lines: ['你最近有沒有想要什麼東西？', '幹嘛問？你該不會抽到我吧？'] },
      { label: '互相套話', lines: ['你抽到誰？偷偷告訴我。', '才不要，說了就不好玩了。'] },
      { label: '煩惱送什麼', lines: ['送禮物好難，怕對方不喜歡。', '用心挑的，一定會喜歡。'] },
    ],
    thoughts: ['那個人到底喜歡什麼呢？', '禮物要包得漂亮一點。', '不知道誰抽到我？', '差點說溜嘴了……'],
  },
  jobswap: {
    chat: 1.2, warmth: 1.2,
    errand: { sceneId: 'bakery-interior', action: '去麵包坊體驗烤麵包', journal: '想去麵包坊體驗一下烤麵包', chance: 0.35, skipRoles: ['baker'] },
    topicChance: 0.3,
    topics: [
      { label: '抱怨好難', lines: ['原來煮咖啡這麼難！', '換你來顧店，你就知道了。'] },
      { label: '請教訣竅', lines: ['烤麵包要怎麼才不會焦？', '火要小，還要有耐心。'] },
      { label: '想換回來', lines: ['我好想快點換回自己的工作。', '我倒覺得新工作挺好玩的。'] },
    ],
    thoughts: ['別人的工作，原來這麼累。', '明天還是做回自己的事吧。', '這個工作好像挺適合我？', '以後要多謝謝人家。'],
  },
  timecapsule: {
    chat: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館翻舊報紙', journal: '想去圖書館翻翻舊報紙，查時光膠囊的事', chance: 0.35, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '猜誰寫的信', lines: ['那封信署名「小鎮的孩子」，會是誰？', '說不定就是鎮長小時候寫的！'] },
      { label: '看舊照片', lines: ['照片裡那間店，以前是賣什麼的？', '好像是冰店，我小時候還吃過。'] },
      { label: '寫給未來', lines: ['如果要埋新的膠囊，你要寫什麼？', '寫給十年後的自己，叫自己別太累。'] },
    ],
    thoughts: ['幾十年前的小鎮，是什麼樣子？', '那封信的主人，現在還在鎮上嗎？', '我也想寫一封給未來的信。', '時間過得真快啊。'],
  },
  statue: {
    chat: 1.2, incidents: 1.3,
    errand: { sceneId: 'outdoor', action: '到廣場找雕像的線索', journal: '想去廣場看看雕像留下的拖痕', chance: 0.35 },
    topicChance: 0.35,
    topics: [
      { label: '猜雕像去哪', lines: ['你覺得雕像被搬去哪了？', '那麼重，一定是好幾個人搬的。'] },
      { label: '交換線索', lines: ['那晚我好像聽到推車的聲音。', '真的？快去告訴阿正！'] },
      { label: '懷念雕像', lines: ['少了雕像，廣場好空喔。', '對啊，我每天都跟它打招呼的。'] },
    ],
    thoughts: ['那麼大的雕像，怎麼會不見？', '拖痕往哪個方向去了？', '會不會是誰在惡作劇？', '好想念廣場上的那座雕像。'],
  },
  radio: {
    chat: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館查以前的電台', journal: '想去圖書館查查小鎮以前有沒有電台', chance: 0.3, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '聊昨晚的廣播', lines: ['你昨晚有聽到廣播嗎？說的是你耶！', '什麼？說我什麼？'] },
      { label: '猜廣播的人', lines: ['廣播的聲音，你不覺得很耳熟嗎？', '有點像……不，不可能。'] },
      { label: '有點害怕', lines: ['廣播怎麼知道我們每天做什麼？', '說不定只是有人在惡作劇。'] },
    ],
    thoughts: ['今晚的廣播會說什麼？', '那個聲音，好像在哪聽過。', '是不是有人一直在看著我們？', '說不定廣播的人也很寂寞。'],
  },
  dragonboat: {
    chat: 1.2,
    errand: { sceneId: 'outdoor', action: '到湖邊練划龍舟', journal: '想去湖邊跟隊友練划龍舟', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '找隊員', lines: ['龍舟隊還缺人，你要不要來？', '我不會游泳耶……'] },
      { label: '聊粽子', lines: ['你家的粽子是蒸的還是煮的？', '當然是煮的，這樣才香！'] },
      { label: '聊練習', lines: ['今天划得手好痠。', '比賽那天喊大聲一點就有力了。'] },
    ],
    thoughts: ['划槳要跟著鼓聲才整齊。', '粽子要包幾顆才夠？', '湖上的風好舒服。', '我們這隊一定能贏。'],
  },
  midautumn: {
    chat: 1.3, warmth: 1.3,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪買烤肉用品', journal: '想去雜貨鋪買中秋烤肉要用的東西', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.3,
    topics: [
      { label: '約烤肉', lines: ['中秋要不要一起烤肉？', '好啊，我帶玉米和香腸！'] },
      { label: '聊月餅', lines: ['你喜歡哪種月餅？', '蛋黃酥！其他都不算月餅。'] },
      { label: '聊賞月', lines: ['今年的月亮會不會特別圓？', '只要不下雨就好。'] },
    ],
    thoughts: ['烤肉醬好像不夠了。', '今年的月亮一定很圓。', '中秋就是要跟大家一起過。', '月餅又吃太多了……'],
  },
  halloween: {
    chat: 1.2,
    errand: { sceneId: 'bakery-interior', action: '去麵包坊討糖果', journal: '想去麵包坊看看有沒有萬聖節糖果', chance: 0.35, skipRoles: ['baker', 'pastry'] },
    topicChance: 0.3,
    topics: [
      { label: '聊變裝', lines: ['萬聖節你要扮成什麼？', '祕密，到時候嚇死你。'] },
      { label: '討糖', lines: ['不給糖就搗蛋！', '好啦好啦，糖果給你。'] },
      { label: '被嚇到', lines: ['剛剛那個鬼，到底是誰扮的？', '我也被嚇了一跳！'] },
    ],
    thoughts: ['變裝服還差一點就做好了。', '糖果準備得夠嗎？', '要扮可愛還是嚇人呢？', '晚上走在路上，好像有人跟著……'],
  },
  christmas: {
    chat: 1.2, warmth: 1.2,
    errand: { sceneId: 'outdoor', action: '到廣場幫忙掛燈飾', journal: '想去廣場幫忙掛聖誕燈飾', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '聊點燈', lines: ['點燈那天你會去吧？', '當然，我還要搶最前面的位子！'] },
      { label: '練報佳音', lines: ['報佳音要唱哪幾首？', '先把最簡單的那首練熟再說。'] },
      { label: '猜聖誕老人', lines: ['今年誰要扮聖誕老人？', '聽說是鎮長，鬍子都準備好了。'] },
    ],
    thoughts: ['燈飾亮起來一定很美。', '聖誕卡要寫給誰呢？', '今年的聖誕大餐吃什麼？', '一年又要過去了。'],
  },
  apprentice: {
    chat: 1.2, warmth: 1.2,
    errand: { sceneId: 'bakery-interior', action: '去麵包坊學揉麵', journal: '想去麵包坊跟師傅學揉麵', chance: 0.35, skipRoles: ['baker'] },
    topicChance: 0.3,
    topics: [
      { label: '拜師', lines: ['可以收我當徒弟嗎？', '可以，但每天早上五點要到。'] },
      { label: '聊練習', lines: ['你學得怎樣了？', '麵包又烤成石頭了……'] },
      { label: '師父好兇', lines: ['我師父好嚴格喔。', '嚴師出高徒嘛。'] },
    ],
    thoughts: ['今天的功課練了嗎？', '師父說的訣竅，到底是什麼意思？', '原來看起來簡單的事這麼難。', '總有一天我也能教別人。'],
  },
  quiz: {
    chat: 1.1,
    errand: { sceneId: 'library-interior', action: '去圖書館讀小鎮的歷史', journal: '想去圖書館讀點小鎮的歷史準備比賽', chance: 0.4, skipRoles: ['librarian'] },
    topicChance: 0.3,
    topics: [
      { label: '互相出題', lines: ['考你：小鎮的噴泉是哪一年蓋的？', '呃……我上次看過，就在嘴邊！'] },
      { label: '猜冠軍', lines: ['你覺得誰會當知識王？', '小安吧，整天泡在書堆裡。'] },
      { label: '想偷看題目', lines: ['有沒有辦法先看到題目？', '別想了，題目鎖在保險箱裡。'] },
    ],
    thoughts: ['昨天背的又忘了。', '原來小鎮有這麼多故事。', '比賽那天千萬別緊張。', '要是能拿冠軍就好了。'],
  },
  mural: {
    chat: 1.2, quarrel: 1.2,
    errand: { sceneId: 'outdoor', action: '到大街幫忙畫壁畫', journal: '想去大街幫忙畫一塊壁畫', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '聊要畫什麼', lines: ['你要在壁畫上畫什麼？', '我要畫我家的貓，躺在正中間。'] },
      { label: '搶位置', lines: ['中間那塊是我先說要畫的！', '你明明說要畫角落的。'] },
      { label: '沾到油漆', lines: ['你的鼻子上有綠色的油漆。', '……難怪大家一直看我。'] },
    ],
    thoughts: ['壁畫畫完會是什麼樣子？', '顏色要不要再亮一點？', '原來我也能拿畫筆。', '每天經過都能看到自己畫的，真好。'],
  },
  pavilion: {
    chat: 1.1,
    errand: { sceneId: 'outdoor', action: '到湖邊工地幫忙', journal: '想去湖邊工地幫忙蓋涼亭', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '聊進度', lines: ['涼亭蓋到哪了？', '柱子都立起來了，再來是屋頂。'] },
      { label: '敲到手', lines: ['我今天又敲到手指了……', '下次讓我來扶釘子。'] },
      { label: '聊涼亭蓋好', lines: ['涼亭蓋好，你第一件事要做什麼？', '在裡面睡個午覺。'] },
    ],
    thoughts: ['柱子要立得再直一點。', '腰好痠，可是很有成就感。', '涼亭蓋好，夏天就有地方乘涼了。', '明天要記得帶手套。'],
  },
  fundraise: {
    chat: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館幫忙搬書', journal: '想去圖書館幫忙把書搬到乾的地方', chance: 0.4, skipRoles: ['librarian'] },
    topicChance: 0.3,
    topics: [
      { label: '聊募款進度', lines: ['圖書館的錢募到多少了？', '還差一點，再辦一場義賣就夠了。'] },
      { label: '聊義賣', lines: ['你要拿什麼去義賣？', '我家那個從沒用過的鍋子。'] },
      { label: '擔心舊書', lines: ['那些舊書泡水了怎麼辦？', '別擔心，大家已經幫忙搬了。'] },
    ],
    thoughts: ['屋頂修好前可別再下雨了。', '我還能捐點什麼呢？', '小鎮不能沒有圖書館。', '小時候讀過的那本書，還在嗎？'],
  },
  bridge: {
    chat: 1.2, warmth: 1.2, incidents: 1.2,
    errand: { sceneId: 'market-interior', action: '去雜貨鋪領物資', journal: '想去雜貨鋪看看還有什麼物資', chance: 0.4, skipRoles: ['market'] },
    topicChance: 0.35,
    topics: [
      { label: '問缺什麼', lines: ['你家還有米嗎？', '剩一點，不夠的話我分你。'] },
      { label: '聊修橋', lines: ['橋什麼時候才修得好？', '聽說老鐵在想辦法搭便橋。'] },
      { label: '抱怨囤貨', lines: ['有人一次買走十包麵粉！', '太過分了，大家都不夠用。'] },
    ],
    thoughts: ['家裡的東西還能撐幾天？', '對岸的人也在擔心我們吧。', '少了那座橋，小鎮好像變成了一座島。', '要省著點用了。'],
  },
  mosquito: {
    chat: 1.1, quarrel: 1.2,
    errand: { sceneId: 'outdoor', action: '到街上清積水', journal: '想去街上把積水清一清', chance: 0.45 },
    topicChance: 0.3,
    topics: [
      { label: '抱怨被叮', lines: ['我昨晚被叮了十幾個包！', '我也是，整晚都在拍蚊子。'] },
      { label: '互相提醒', lines: ['你家後面那個水桶清了沒？', '清了啦，你家的花盆呢？'] },
      { label: '防蚊妙招', lines: ['聽說點香茅可以防蚊。', '真的嗎？我等等去買。'] },
    ],
    thoughts: ['又被叮了……好癢。', '哪裡還有積水沒清到？', '今晚一定要睡個好覺。', '夏天怎麼這麼難熬。'],
  },
  monkey: {
    chat: 1.2, incidents: 1.3, theft: 1.5,
    errand: { sceneId: 'outdoor', action: '到街上趕猴子', journal: '想去街上看看猴子又跑哪去了', chance: 0.35, skipRoles: ['ranger'] },
    topicChance: 0.35,
    topics: [
      { label: '猴子搗蛋', lines: ['猴子把我晾的衣服拿走了！', '我昨天也被搶了一串香蕉。'] },
      { label: '想偷餵', lines: ['那隻小猴子好可愛，好想餵牠。', '不行啦，餵了牠們就不走了。'] },
      { label: '怎麼辦', lines: ['要怎麼讓猴子回山上？', '阿森說山上的果子熟了，牠們就會回去。'] },
    ],
    thoughts: ['門窗得關好，猴子又來了。', '剛剛那個黑影，是猴子嗎？', '其實猴子也只是肚子餓吧。', '我的水果還在嗎？'],
  },
  wish: {
    chat: 1.2, warmth: 1.2,
    errand: { sceneId: 'outdoor', action: '到噴泉許願', journal: '想去噴泉丟枚硬幣許個願', chance: 0.4 },
    topicChance: 0.3,
    topics: [
      { label: '聊許什麼願', lines: ['你在噴泉許了什麼願？', '說出來就不靈了啦。'] },
      { label: '願望成真', lines: ['我昨天許願想吃蛋糕，今天就有人送我！', '真的假的？我也要去許！'] },
      { label: '半信半疑', lines: ['你真的相信許願池？', '不管真的假的，許個願又不會少塊肉。'] },
    ],
    thoughts: ['我的願望會實現嗎？', '要許什麼願才好呢？', '說不定是有人在偷偷幫忙。', '能讓別人的願望成真，好像也不錯。'],
  },
  catmayor: {
    chat: 1.3, warmth: 1.2,
    errand: { sceneId: 'outdoor', action: '到廣場拜見貓鎮長', journal: '想去廣場看看貓鎮長今天在做什麼', chance: 0.4 },
    topicChance: 0.35,
    topics: [
      { label: '聊貓鎮長', lines: ['貓鎮長今天在哪裡睡午覺？', '在雜貨鋪門口，大家都繞路走。'] },
      { label: '討好貓鎮長', lines: ['我帶了魚乾，貓鎮長會理我嗎？', '看牠心情，牠昨天理都不理我。'] },
      { label: '鎮長吃醋', lines: ['你有沒有覺得鎮長最近怪怪的？', '鎮長好像在跟貓吃醋。'] },
    ],
    thoughts: ['貓鎮長今天心情好嗎？', '要是我也能那樣睡一整天就好了。', '牠剛剛是不是對我眨眼了？', '小鎮的鎮長是一隻貓，想想還真好笑。'],
  },
  dreams: {
    chat: 1.2,
    errand: { sceneId: 'library-interior', action: '去圖書館說自己的夢', journal: '想去圖書館把昨晚的夢說給大家聽', chance: 0.35, skipRoles: ['librarian'] },
    topicChance: 0.35,
    topics: [
      { label: '同一個夢', lines: ['你昨晚是不是也夢到那扇門？', '你也是？我還以為只有我！'] },
      { label: '猜夢的意思', lines: ['你覺得那個夢是什麼意思？', '說不定是在叫我們一起去湖邊。'] },
      { label: '怕睡覺', lines: ['我今晚有點不敢睡。', '別怕，夢裡的門看起來很溫暖。'] },
    ],
    thoughts: ['那扇門後面，到底有什麼？', '今晚還會夢到嗎？', '為什麼大家會做同一個夢？', '也許夢在提醒我什麼。'],
  },
  backwards: {
    chat: 1.3, warmth: 1.2,
    errand: { sceneId: 'outdoor', action: '到街上做件平常不會做的事', journal: '想去街上做一件平常絕對不會做的事', chance: 0.35 },
    topicChance: 0.3,
    topics: [
      { label: '你怎麼了', lines: ['你今天怎麼這麼安靜？', '顛倒日嘛，我今天不准自己說話……啊，說了。'] },
      { label: '新的自己', lines: ['我第一次早起，原來早上這麼舒服。', '我第一次熬夜，原來晚上這麼無聊。'] },
      { label: '偷偷犯規', lines: ['你剛剛是不是偷偷做回自己了？', '噓，別告訴鎮長。'] },
    ],
    thoughts: ['平常的我，會怎麼做呢？', '相反的我，好像也不錯。', '做跟平常不一樣的事，好緊張。', '明天要變回原本的自己嗎？'],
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
