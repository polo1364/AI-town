import type { ResidentRole, RoutineStop } from './residents'

/** 職業作息裡代表「這個人自己的家」的場景；套到居民身上時換成他家的場景 id。 */
export const HOME = '@home'

const stop = (sceneId: string, activity: RoutineStop['activity'], action: string, durationMinutes: number, ...preferredActions: string[]): RoutineStop =>
  ({ sceneId, activity, action, durationMinutes, preferredActions })
const own = (sceneId: string, activity: RoutineStop['activity'], action: string, durationMinutes: number, ...preferredActions: string[]): RoutineStop =>
  ({ ...stop(sceneId, activity, action, durationMinutes, ...preferredActions), keepAction: true })

/** 開新遊戲時可以挑的新職業（原本居民的職業也都能挑，作息照原本那位居民的過）。 */
export interface OccupationTemplate {
  role: ResidentRole
  /** 給 AI 與居民簿看的身分描述（不含名字）。 */
  identity: string
  work: string
  routine: readonly RoutineStop[]
  /** 選「原本的個性」時，這個職業的人會說的話和內心話。 */
  talk: OccupationTalk
}

export interface OccupationTalk {
  /** 卡片上的一句話介紹。 */
  summary: string
  lines: ReadonlyArray<readonly [string, string]>
  thoughts: readonly string[]
}

/**
 * 原本是壞人在做的職業：換成別人做，選「原本的個性」時說的是這份工作的話，不是那位壞人的心機話。
 * （其他原本居民的職業，直接用那位居民原本的台詞。）
 */
export const neutralTalk: Partial<Record<ResidentRole, OccupationTalk>> = {
  dealer: { summary: '在市集街擺古董攤的生意人。', lines: [['這只懷錶有一百年了，你聽，還在走。', '好神奇，它以前是誰的？']], thoughts: ['今天會不會有識貨的客人？', '每件古董都有自己的故事。'] },
  drifter: { summary: '沒有正經工作，整天在鎮上閒晃。', lines: [['今天天氣不錯，適合什麼都不做。', '你每天都這麼說。']], thoughts: ['今天要去哪裡晃晃？', '閒著也是一種本事。'] },
  blogger: { summary: '到處拍照打卡的部落客。', lines: [['來，一起拍一張！今天的光好美。', '好啊，記得把我拍好看一點。']], thoughts: ['這個畫面一定很多人按讚。', '下一篇要寫哪家店呢？'] },
}

export const newOccupations: readonly OccupationTemplate[] = [
  {
    role: 'chef', talk: { summary: '鎮上的廚師，最見不得有人餓肚子。', lines: [['今天的番茄燉飯多煮了一鍋，來吃！', '好香，我馬上到！'], ['你最近是不是都沒好好吃飯？', '被你發現了……']], thoughts: ['今天的湯頭要再濃一點。', '大家吃飽了，我就放心了。'] },
    identity: '鎮上的廚師，拿手菜是番茄燉飯，最見不得有人餓肚子', work: '在小麥咖啡館的廚房做午餐，到雜貨鋪挑新鮮食材',
    routine: [
      own('cafe-interior', 'working', '在咖啡館廚房做午餐', 90, '咖啡', '整理'),
      stop('market-interior', 'visiting', '挑新鮮食材', 30, '採買', '貨架'),
      own('town-square', 'visiting', '在市集街嚐小吃', 25, '小吃', '逛'),
      own(HOME, 'resting', '在家試做新菜', 60, '準備晚餐', '用餐'),
    ],
  },
  {
    role: 'doctor', talk: { summary: '說話溫和的醫生，總提醒大家早點睡。', lines: [['最近睡得好嗎？臉色有點累喔。', '被你看出來了，這幾天都晚睡。'], ['記得多喝水，天氣變化大。', '好，我會注意的。']], thoughts: ['今天量了好幾位的血壓，都還不錯。', '預防勝於治療。'] },
    identity: '鎮上的醫生，說話溫和、手很穩，總提醒大家多喝水早點睡', work: '在晨光大樓大廳義診，到廣場幫老人家量血壓',
    routine: [
      own('apartment-lobby', 'working', '在大廳義診', 70, '管理', '修理'),
      own('town-square', 'working', '在廣場幫大家量血壓', 45, '休息', '欣賞'),
      stop('library-interior', 'visiting', '查醫學書', 35, '閱讀'),
      own(HOME, 'resting', '在家整理病歷', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'gardener', talk: { summary: '說起花木就停不下來的園丁。', lines: [['廣場那棵樹開始冒新芽了！', '真的？我等下去看看。'], ['這種花要曬太陽才會開得好。', '原來如此，難怪我家的都不開。']], thoughts: ['這叢灌木該修一修了。', '泥土的味道真讓人安心。'] },
    identity: '鎮上的園丁，曬得黑黑的，說起花木就停不下來', work: '修剪廣場和湖邊的花木，到花店挑花苗',
    routine: [
      own('town-square', 'working', '修剪廣場的花木', 90, '欣賞', '休息'),
      stop('florist-interior', 'visiting', '挑新的花苗', 30, '花'),
      stop('market-interior', 'visiting', '買肥料和澆水壺', 20, '採買', '貨架'),
      own(HOME, 'resting', '在家照顧盆栽', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'carpenter', talk: { summary: '一絲不苟、什麼都想修的木匠。', lines: [['你家那張椅子是不是會晃？我幫你修。', '你怎麼知道？真是太好了！'], ['這塊木頭的紋路很漂亮吧。', '摸起來好光滑。']], thoughts: ['釘子要釘得剛剛好。', '木頭會說話，要聽它的。'] },
    identity: '鎮上的木匠，手掌很粗、做事一絲不苟，看到歪掉的椅子就想修', work: '修理廣場的長椅和大樓的門窗，在家做木頭家具',
    routine: [
      own('town-square', 'working', '修理廣場的長椅', 70, '休息', '欣賞'),
      own('apartment-lobby', 'working', '幫大樓修門窗', 50, '修理', '管理'),
      stop('market-interior', 'visiting', '買釘子和木料', 25, '採買', '貨架'),
      own(HOME, 'resting', '在家刨木頭', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'tailor', talk: { summary: '眼光很挑、針線活一流的裁縫。', lines: [['你這件外套的袖子長了一點，拿來我幫你改。', '真的嗎？謝謝你！'], ['這塊布的顏色很襯你。', '那我做一件試試看！']], thoughts: ['下一件要配什麼顏色的扣子？', '合身的衣服會讓人抬頭挺胸。'] },
    identity: '鎮上的裁縫，眼光很挑、針線活一流，一眼就看得出誰的衣服不合身', work: '在家幫鄰居做衣服、改褲腳，到市集街挑布料',
    routine: [
      own(HOME, 'working', '在家縫製衣服', 90, '休息', '用餐'),
      own('town-square', 'visiting', '到手作攤挑布料', 30, '手作攤', '逛'),
      stop('florist-interior', 'visiting', '找配色的靈感', 25, '花'),
      stop('cafe-interior', 'visiting', '喝杯咖啡休息眼睛', 30, '喝', '咖啡'),
    ],
  },
  {
    role: 'photographer', talk: { summary: '相機從不離身的攝影師。', lines: [['別動！這個光線剛剛好，讓我拍一張。', '欸，我還沒準備好啦！'], ['今天早上的湖面像鏡子一樣。', '你一定拍到很美的照片了吧。']], thoughts: ['傍晚的光最溫柔。', '這個角度還可以再低一點。'] },
    identity: '鎮上的攝影師，相機從不離身，最愛清晨的湖面和傍晚的光', work: '在鏡湖和松風山拍風景，幫鄰居拍照',
    routine: [
      own('town-square', 'working', '在鏡湖邊拍風景', 70, '湖邊'),
      own('town-square', 'working', '上松風山拍照', 40, '看風景'),
      stop('cafe-interior', 'visiting', '在咖啡館挑照片', 35, '喝', '咖啡'),
      own(HOME, 'resting', '在家修照片', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'writer', talk: { summary: '常常發呆想劇情的作家。', lines: [['我在寫一個發生在小鎮的故事，你想當主角嗎？', '我？好啊，把我寫帥一點！'], ['你剛剛那句話好有意思，我可以寫進小說嗎？', '可以啊，記得幫我取個好名字。']], thoughts: ['這一章的結尾還差一點。', '靈感總是在散步的時候出現。'] },
    identity: '鎮上的作家，常常發呆想劇情，口袋裡永遠有一本小筆記本', work: '在書屋和咖啡館寫小說，把鎮上的事寫進故事裡',
    routine: [
      own('library-interior', 'working', '在書屋寫小說', 90, '閱讀'),
      own('cafe-interior', 'visiting', '在咖啡館想劇情', 40, '喝', '咖啡'),
      own('town-square', 'visiting', '散步找靈感', 30, '欣賞', '休息'),
      own(HOME, 'resting', '在家改稿', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'farmer', talk: { summary: '天一亮就下田的農夫。', lines: [['今年的高麗菜特別甜，送你一顆！', '哇，看起來好新鮮！'], ['明天好像會下雨，菜園要先顧好。', '你看天氣比氣象還準。']], thoughts: ['番茄快紅了。', '土顧好了，菜自然就長得好。'] },
    identity: '鎮上的農夫，天一亮就下田，種的番茄和高麗菜全鎮最甜', work: '照顧湖邊的菜園，把青菜送到雜貨鋪',
    routine: [
      own('town-square', 'working', '照顧湖邊的菜園', 100, '野餐', '湖邊'),
      own('market-interior', 'visiting', '把青菜送到雜貨鋪', 25, '採買', '貨架'),
      stop('cafe-interior', 'visiting', '喝杯咖啡歇歇腿', 25, '喝', '咖啡'),
      own(HOME, 'resting', '在家醃蘿蔔', 60, '準備晚餐', '休息'),
    ],
  },
  {
    role: 'student', talk: { summary: '問題多到大人答不完的學生。', lines: [['為什麼噴泉的水不會流完？', '嗯……這個問題好難，我們一起去問問看。'], ['今天的作業好多喔！', '加油，寫完就可以出去玩了。']], thoughts: ['明天要考試了……', '放學去廣場玩什麼好呢？'] },
    identity: '鎮上的學生，好奇心旺盛，問題多到大人答不完', work: '在書屋讀書、寫作業，放學後到廣場玩',
    routine: [
      own('library-interior', 'visiting', '在書屋讀書', 80, '閱讀'),
      own('town-square', 'visiting', '放學在廣場玩', 40, '休息', '欣賞'),
      stop('cafe-interior', 'visiting', '買杯奶茶', 20, '喝', '咖啡'),
      own(HOME, 'resting', '在家寫作業', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'tea', talk: { summary: '泡茶時誰都不准吵的茶藝師。', lines: [['這泡烏龍要等三十秒，別急。', '好，我安靜等。'], ['喝茶要先聞香，再慢慢品。', '原來喝茶有這麼多學問。']], thoughts: ['水溫還差一點。', '一杯好茶，要慢慢泡。'] },
    identity: '鎮上的茶藝師，說話慢條斯理，泡茶時誰都不准吵', work: '在咖啡館泡茶、教人品茶，到花店挑茶花',
    routine: [
      own('cafe-interior', 'working', '在咖啡館泡茶', 80, '咖啡', '喝'),
      stop('florist-interior', 'visiting', '挑一枝茶花', 20, '花'),
      own('town-square', 'visiting', '在湖邊靜坐', 30, '湖邊'),
      own(HOME, 'resting', '在家品茶', 60, '喝茶', '休息'),
    ],
  },
  {
    role: 'courier', talk: { summary: '記得每條巷子捷徑的快遞員。', lines: [['有你的包裹，簽收一下！', '終於到了，謝謝你！'], ['你知道從市集街到大樓有條小路嗎？', '真的嗎？帶我走一次！']], thoughts: ['今天還有十幾件要送。', '這條捷徑可以省五分鐘。'] },
    identity: '鎮上的快遞員，騎著小貨車跑來跑去，記得每條巷子的捷徑', work: '把包裹送到大樓和每戶人家，到雜貨鋪收貨',
    routine: [
      own('apartment-lobby', 'working', '到大樓送包裹', 50, '信箱', '信件'),
      own('town-square', 'working', '騎車沿街送貨', 70, '欣賞', '休息'),
      own('market-interior', 'working', '到雜貨鋪收貨', 25, '貨架', '採買'),
      own(HOME, 'resting', '在家數今天送了幾件', 50, '休息', '用餐'),
    ],
  },
  {
    role: 'engineer', talk: { summary: '什麼電線水管都難不倒的水電工。', lines: [['你家的燈是不是一閃一閃的？我來看看。', '對！你怎麼知道？'], ['出門前記得拔插頭，省電又安全。', '好，我回去就拔。']], thoughts: ['這條線路該換新的了。', '工具腰包裡什麼都有。'] },
    identity: '鎮上的水電工，工具腰包叮噹響，什麼電線水管都難不倒他', work: '檢修大樓的水電、廣場的路燈',
    routine: [
      own('apartment-lobby', 'working', '檢修大樓水電', 60, '修理', '管理'),
      own('town-square', 'working', '檢查路燈線路', 50, '欣賞', '休息'),
      stop('market-interior', 'visiting', '買電線和零件', 25, '採買', '貨架'),
      own(HOME, 'resting', '在家修收音機', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'coach', talk: { summary: '看到誰駝背就要糾正的健身教練。', lines: [['明天早上一起去湖邊晨跑吧！', '好……可是我爬不起來耶。'], ['背挺直！走路要抬頭。', '好啦好啦，我挺起來了。']], thoughts: ['今天的訓練量還不夠。', '動一動，心情就會變好。'] },
    identity: '鎮上的健身教練，精力旺盛，看到誰駝背就要糾正', work: '在湖邊帶大家晨跑，在廣場教體操',
    routine: [
      own('town-square', 'working', '在湖邊帶大家晨跑', 60, '湖邊'),
      own('town-square', 'working', '在廣場教體操', 50, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '喝杯無糖豆漿', 25, '喝', '咖啡'),
      own(HOME, 'resting', '在家做伸展', 60, '休息', '用餐'),
    ],
  },
]

export const newOccupationOf = (role: ResidentRole) => newOccupations.find((occupation) => occupation.role === role)
