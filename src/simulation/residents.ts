export type ResidentRole = 'coffee' | 'florist' | 'market' | 'librarian' | 'artist' | 'resident'
  | 'baker' | 'postal' | 'caretaker' | 'teacher' | 'musician' | 'fisher' | 'mayor'
  | 'police' | 'firefighter' | 'mechanic' | 'crafter' | 'ranger'
  | 'dealer' | 'drifter' | 'blogger' | 'pastry'
  // 開新遊戲可以挑的新職業
  | 'chef' | 'doctor' | 'gardener' | 'carpenter' | 'tailor' | 'photographer' | 'writer'
  | 'farmer' | 'student' | 'tea' | 'courier' | 'engineer' | 'coach'
import { HOME, newOccupationOf, newOccupations } from './occupations'

export type ResidentActivity = 'walking' | 'working' | 'resting' | 'visiting' | 'waiting' | 'chatting'

export interface RoutineStop {
  sceneId: string
  activity: 'working' | 'resting' | 'visiting'
  action: string
  preferredActions: readonly string[]
  durationMinutes: number
  /** 到了以後顯示作息裡寫的動作，而不是家具上的通用動作（例如在噴泉邊「彈吉他」）。 */
  keepAction?: boolean
}

export interface ResidentDefinition {
  id: string
  name: string
  role: ResidentRole
  spriteId: string
  homeSceneId: string
  routine: readonly RoutineStop[]
}

const stop = (
  sceneId: string, activity: RoutineStop['activity'], action: string,
  durationMinutes: number, ...preferredActions: string[]
): RoutineStop => ({ sceneId, activity, action, durationMinutes, preferredActions })
const own = (
  sceneId: string, activity: RoutineStop['activity'], action: string,
  durationMinutes: number, ...preferredActions: string[]
): RoutineStop => ({ ...stop(sceneId, activity, action, durationMinutes, ...preferredActions), keepAction: true })

export const roleLabels: Record<ResidentRole, string> = {
  coffee: '咖啡師', florist: '花藝師', market: '店主', librarian: '圖書員', artist: '畫家', resident: '居民',
  baker: '麵包師', postal: '郵差', caretaker: '大樓管理員', teacher: '退休老師', musician: '音樂家', fisher: '漁夫',
  mayor: '鎮長', police: '警察', firefighter: '消防員', mechanic: '維修師', crafter: '手作職人', ranger: '巡山員',
  dealer: '古董商', drifter: '無業遊民', blogger: '部落客', pastry: '甜點師',
  chef: '廚師', doctor: '醫生', gardener: '園丁', carpenter: '木匠', tailor: '裁縫', photographer: '攝影師', writer: '作家',
  farmer: '農夫', student: '學生', tea: '茶藝師', courier: '快遞員', engineer: '水電工', coach: '健身教練',
}

/** 每個角色的性別（看角色圖的樣子）：隨機取名時只挑同性別的名字。 */
export type Gender = 'male' | 'female'
const GENDERS: Record<string, Gender> = {
  lin: 'male', yu: 'female', chen: 'male', an: 'female', mu: 'male', xia: 'female', mayor: 'male',
  bo: 'male', mei: 'female', tie: 'male', qin: 'female', le: 'male', hai: 'male', kui: 'female', sen: 'male',
  zheng: 'male', yong: 'male', lun: 'female', hu: 'male', bao: 'male', wei: 'female', mi: 'female',
}
export const genderOf = (id: string): Gender | undefined => GENDERS[id]

/** 鎮長（玩家扮演的居民）。 */
export const MAYOR_ID = 'mayor'

export const residentDefinitions: readonly ResidentDefinition[] = [
  {
    id: 'lin', name: '小霖', role: 'coffee', spriteId: 'npc-lin', homeSceneId: 'home-river',
    routine: [
      stop('cafe-interior', 'working', '沖泡咖啡', 95, '沖泡咖啡', '咖啡'),
      stop('market-interior', 'visiting', '採買食材', 32, '採買', '貨架'),
      stop('home-river', 'resting', '準備晚餐', 57, '準備晚餐', '休息'),
      stop('town-square', 'visiting', '在廣場休息', 24, '休息', '欣賞'),
      stop('cafe-interior', 'working', '整理咖啡館', 71, '整理', '咖啡'),
    ],
  },
  {
    id: 'yu', name: '阿雨', role: 'florist', spriteId: 'npc-yu', homeSceneId: 'apartment-b-2f-a',
    routine: [
      stop('florist-interior', 'working', '照顧花草', 83, '照顧花草', '花'),
      stop('cafe-interior', 'visiting', '喝杯咖啡', 38, '喝', '咖啡'),
      stop('library-interior', 'visiting', '閱讀植物書籍', 49, '閱讀'),
      stop('apartment-b-2f-a', 'resting', '回家休息', 62, '休息', '睡'),
    ],
  },
  {
    id: 'chen', name: '阿辰', role: 'market', spriteId: 'npc-chen', homeSceneId: 'apartment-b-3f-a',
    routine: [
      stop('market-interior', 'working', '整理貨架', 109, '整理貨架', '貨架'),
      stop('town-square', 'visiting', '到噴泉旁休息', 27, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '享用午茶', 43, '喝', '咖啡'),
      stop('apartment-b-3f-a', 'resting', '準備晚餐', 66, '準備晚餐', '休息'),
    ],
  },
  {
    id: 'an', name: '小安', role: 'librarian', spriteId: 'npc-an', homeSceneId: 'apartment-b-2f-b',
    routine: [
      stop('library-interior', 'working', '整理圖書', 121, '整理', '閱讀'),
      stop('market-interior', 'visiting', '到市集採買', 29, '採買', '貨架'),
      stop('apartment-b-2f-b', 'resting', '安靜閱讀', 73, '閱讀', '休息'),
      stop('florist-interior', 'visiting', '挑選鮮花', 34, '花'),
    ],
  },
  {
    id: 'mu', name: '小沐', role: 'artist', spriteId: 'npc-mu', homeSceneId: 'home-hill',
    routine: [
      stop('home-hill', 'working', '作畫', 68, '作畫'),
      stop('town-square', 'visiting', '在廣場寫生', 51, '欣賞', '休息'),
      stop('florist-interior', 'visiting', '觀察花草配色', 37, '花'),
      stop('cafe-interior', 'visiting', '喝杯咖啡', 46, '喝', '咖啡'),
      stop('library-interior', 'visiting', '翻閱畫冊', 59, '閱讀'),
    ],
  },
  {
    id: 'xia', name: '小夏', role: 'resident', spriteId: 'npc-xia', homeSceneId: 'apartment-b-3f-b',
    routine: [
      stop('cafe-interior', 'visiting', '享用早餐', 31, '喝', '咖啡'),
      stop('market-interior', 'visiting', '採買日用品', 41, '採買', '貨架'),
      stop('apartment-b-3f-b', 'resting', '準備晚餐', 79, '準備晚餐', '休息'),
      stop('library-interior', 'visiting', '閱讀', 64, '閱讀'),
      stop('town-square', 'visiting', '在長椅休息', 35, '休息'),
    ],
  },
  {
    // 鎮長由玩家扮演：平常自己過日子、自己思考，玩家偶爾下指令。
    id: MAYOR_ID, name: '鎮長', role: 'mayor', spriteId: 'npc-mayor', homeSceneId: 'apartment-5f-b',
    routine: [
      stop('cafe-interior', 'visiting', '和大家喝早茶', 40, '喝', '咖啡'),
      own('town-square', 'working', '整理布告欄', 30, '布告欄'),
      own('town-square', 'working', '在噴泉邊和居民打招呼', 40, '欣賞', '休息'),
      own('market-interior', 'visiting', '關心店家生意', 30, '採買', '貨架'),
      own('library-interior', 'visiting', '看看書屋的新書', 35, '閱讀'),
      own('apartment-5f-b', 'resting', '在家批公文', 50, '休息', '用餐'),
    ],
  },
]

/** 從外地搬來的居民：小鎮一開始沒有他們，之後隨機一位一位搬進來。 */
export interface NewcomerDefinition extends ResidentDefinition {
  /** 從哪裡搬來，例如「海邊的港町」。 */
  origin: string
  /** 給 AI 與居民簿看的個性與背景。 */
  persona: string
  work: string
  /** 第一次見到鄰居時的自我介紹。 */
  hello: string
}

export const newcomerDefinitions: readonly NewcomerDefinition[] = [
  {
    id: 'bo', name: '阿柏', role: 'baker', spriteId: 'npc-bo', homeSceneId: 'home-pine', origin: '海邊的港町',
    persona: '從海邊港町搬來的麵包師，大嗓門又愛笑，清晨四點就醒來揉麵團',
    work: '在小麥咖啡館的甜點櫃旁烤可頌和麵包', hello: '我是剛搬來的阿柏，明天來咖啡館吃可頌吧！',
    routine: [
      own('bakery-interior', 'working', '烤可頌與麵包', 100, '麵包', '烤'),
      stop('market-interior', 'visiting', '挑麵粉和奶油', 30, '採買', '貨架'),
      own('home-pine', 'resting', '整理新家', 60, '休息', '用餐'),
      stop('town-square', 'visiting', '在廣場曬太陽', 30, '休息', '欣賞'),
    ],
  },
  {
    id: 'mei', name: '小梅', role: 'postal', spriteId: 'npc-mei', homeSceneId: 'apartment-3f-a', origin: '北方的山城',
    persona: '從北方山城調來的郵差，做事俐落、記性很好，記得每戶人家的門牌',
    work: '在晨光大樓大廳整理信件，再沿街送信', hello: '你好，我是新來的郵差小梅，有信我會送到你家！',
    routine: [
      own('post-office', 'working', '分揀今天的信件', 60, '分揀', '信件'),
      own('town-square', 'working', '沿街送信', 70, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '喝杯熱茶歇腳', 30, '喝', '咖啡'),
      own('apartment-3f-a', 'resting', '在家休息', 50, '休息', '睡'),
    ],
  },
  {
    id: 'tie', name: '老鐵', role: 'caretaker', spriteId: 'npc-tie', homeSceneId: 'apartment-2f-a', origin: '礦山小鎮',
    persona: '從礦山小鎮來的老木匠，現在是晨光大樓的管理員，話不多但什麼都會修',
    work: '在晨光大樓大廳顧櫃台、修理家具', hello: '老鐵，大樓的管理員。東西壞了儘管來找我。',
    routine: [
      own('apartment-lobby', 'working', '顧大樓的櫃台', 110, '管理', '修理'),
      stop('market-interior', 'visiting', '買釘子和木料', 25, '採買', '貨架'),
      own('town-square', 'visiting', '檢查廣場的長椅', 30, '休息', '欣賞'),
      own('apartment-2f-a', 'resting', '在家泡茶', 50, '休息', '用餐'),
    ],
  },
  {
    id: 'qin', name: '琴姨', role: 'teacher', spriteId: 'npc-qin', homeSceneId: 'apartment-7f-a', origin: '熱鬧的大城市',
    persona: '從大城市退休搬來的國文老師，溫和健談，喜歡教人寫字、讀詩',
    work: '', hello: '我是琴姨，以前在城裡教書。以後請多指教呀。',
    routine: [
      stop('library-interior', 'visiting', '讀詩集', 60, '閱讀'),
      stop('cafe-interior', 'visiting', '喝杯熱拿鐵', 35, '喝', '咖啡'),
      own('town-square', 'visiting', '在噴泉邊散步', 30, '欣賞', '休息'),
      own('apartment-7f-a', 'resting', '在窗邊寫字', 60, '休息', '用餐'),
    ],
  },
  {
    id: 'le', name: '阿樂', role: 'musician', spriteId: 'npc-le', homeSceneId: 'apartment-5f-a', origin: '南方的海島',
    persona: '從南方海島來的街頭音樂家，樂天隨性，走到哪裡都哼著歌',
    work: '在廣場噴泉旁彈吉他、到咖啡館駐唱', hello: '嗨！我是阿樂，從南方的島上來的，晚點彈首歌給你聽！',
    routine: [
      own('town-square', 'working', '在噴泉旁彈吉他', 80, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '在咖啡館寫新歌', 45, '休息', '喝'),
      stop('florist-interior', 'visiting', '找寫歌的靈感', 25, '花'),
      own('apartment-5f-a', 'resting', '在頂樓練歌', 50, '休息', '睡'),
    ],
  },
  {
    id: 'hai', name: '阿海', role: 'fisher', spriteId: 'npc-hai', homeSceneId: 'apartment-b-4f-a', origin: '湖邊的漁村',
    persona: '從湖邊漁村搬來的漁夫，個性沉穩，懂得看天氣，喜歡分享釣魚的故事',
    work: '在溪邊釣魚，把漁獲送到雜貨鋪', hello: '我叫阿海，以前在湖邊捕魚。這條溪的魚看起來很肥呢。',
    routine: [
      own('town-square', 'working', '在溪邊釣魚', 100, '釣魚'),
      stop('market-interior', 'visiting', '把漁獲送到雜貨鋪', 25, '採買', '貨架'),
      stop('cafe-interior', 'visiting', '喝杯咖啡暖暖身', 30, '喝', '咖啡'),
      own('apartment-b-4f-a', 'resting', '補漁網', 60, '休息', '用餐'),
    ],
  },
  {
    id: 'kui', name: '小葵', role: 'crafter', spriteId: 'npc-kui', homeSceneId: 'apartment-4f-a', origin: '多雨的山間小村',
    persona: '從山間小村搬來的手作職人，手很巧、有點害羞，熟了以後很愛聊配色',
    work: '在市集街顧手作攤，賣陶杯、毛線和木頭小玩具', hello: '你好，我是小葵，在市集街擺手作攤，有空來看看！',
    routine: [
      own('town-square', 'working', '在市集街顧手作攤', 100, '手作攤', '逛'),
      stop('cafe-interior', 'visiting', '買杯拿鐵', 25, '喝', '咖啡'),
      stop('florist-interior', 'visiting', '挑做花圈的乾燥花', 25, '花'),
      own('apartment-4f-a', 'resting', '在家做手作', 60, '休息', '用餐'),
    ],
  },
  {
    id: 'sen', name: '阿森', role: 'ranger', spriteId: 'npc-sen', homeSceneId: 'apartment-4f-b', origin: '北方的大森林',
    persona: '從北方大森林調來的巡山員，曬得黝黑、腳程很快，認得每一種鳥叫聲',
    work: '巡視松風山步道和鏡湖，提醒大家注意安全', hello: '我是阿森，負責巡松風山。要爬山前先跟我說一聲喔！',
    routine: [
      own('town-square', 'working', '巡視松風山步道', 90, '看風景'),
      own('town-square', 'working', '在鏡湖邊巡查', 40, '湖邊'),
      stop('library-interior', 'visiting', '查植物圖鑑', 35, '閱讀'),
      own('apartment-4f-b', 'resting', '在家整理巡山筆記', 60, '休息', '用餐'),
    ],
  },
  // 第十三輪：小鎮也來了幾個不好惹的人（原本的個性是反派），和一位善良的甜點師。
  {
    id: 'hu', name: '阿狐', role: 'dealer', spriteId: 'npc-hu', homeSceneId: 'apartment-3f-b', origin: '沒人知道的遠方',
    persona: '來路不明的古董商，笑咪咪的很會說話，私底下愛挑撥離間、偶爾賣假貨',
    work: '在市集街擺二手古董攤，順便打聽鎮上大家的祕密', hello: '幸會幸會，我是阿狐。有什麼想要的寶貝，儘管來找我。',
    routine: [
      own('town-square', 'working', '在市集街擺古董攤', 100, '逛', '小吃'),
      stop('cafe-interior', 'visiting', '在咖啡館打聽消息', 30, '喝', '咖啡'),
      stop('market-interior', 'visiting', '到雜貨鋪殺價', 25, '採買', '貨架'),
      own('apartment-3f-b', 'resting', '在家擦亮古董', 60, '休息', '用餐'),
    ],
  },
  {
    id: 'bao', name: '阿豹', role: 'drifter', spriteId: 'npc-bao', homeSceneId: 'apartment-6f-b', origin: '隔壁鎮的碼頭',
    persona: '從碼頭來的大塊頭，遊手好閒、說話很衝，愛找人麻煩，其實有點寂寞',
    work: '沒有正經工作，整天在廣場和市集街晃來晃去', hello: '我叫阿豹。看什麼看？以後這條街我說了算。',
    routine: [
      own('town-square', 'visiting', '在噴泉邊晃來晃去', 60, '休息', '欣賞'),
      stop('cafe-interior', 'visiting', '霸佔咖啡館靠窗的位子', 35, '喝', '咖啡'),
      own('town-square', 'visiting', '在市集街白吃試吃品', 30, '小吃', '逛'),
      own('apartment-6f-b', 'resting', '在家睡大覺', 70, '睡', '休息'),
    ],
  },
  {
    id: 'wei', name: '薇薇', role: 'blogger', spriteId: 'npc-wei', homeSceneId: 'apartment-6f-a', origin: '熱鬧的大城市',
    persona: '從大城市來的部落客，當面甜甜的很會拍照，背後卻愛誇大八卦、造謠搏版面',
    work: '到處拍照打卡，寫小鎮的「爆料」文章', hello: '哈囉～我是薇薇！我的部落格超多人看的，你也要來按讚喔！',
    routine: [
      own('town-square', 'visiting', '在鏡湖邊拍照打卡', 50, '湖邊'),
      stop('cafe-interior', 'visiting', '在咖啡館寫部落格', 45, '喝', '咖啡'),
      own('town-square', 'visiting', '在廣場找爆料題材', 30, '欣賞', '休息'),
      own('apartment-6f-a', 'resting', '在家修照片', 60, '休息', '用餐'),
    ],
  },
  {
    id: 'mi', name: '小米', role: 'pastry', spriteId: 'npc-mi', homeSceneId: 'apartment-b-4f-b', origin: '海邊的甜點小鎮',
    persona: '從海邊小鎮來的甜點師，善良體貼，總是多做一份甜點分給大家',
    work: '在咖啡館烤蛋糕和塔，做好的甜點會先分給鄰居試吃', hello: '你好，我是小米，在咖啡館做甜點。這塊檸檬塔請你吃！',
    routine: [
      own('bakery-interior', 'working', '烤今天的甜點', 90, '甜點', '烤'),
      stop('market-interior', 'visiting', '採買奶油和麵粉', 25, '採買', '貨架'),
      stop('florist-interior', 'visiting', '挑裝飾蛋糕的小花', 20, '花'),
      own('apartment-b-4f-b', 'resting', '在家試做新甜點', 60, '休息', '準備晚餐'),
    ],
  },
]

/**
 * 警察、消防員與維修師：開了「小鎮事件」以後一開始就住在鎮上（警消住在局裡），
 * 有小偷、火警、有人在山上受傷時警消會趕去處理；腳踏車壞了、警消車該保養時維修師會去修。
 */
export const serviceDefinitions: readonly NewcomerDefinition[] = [
  {
    id: 'zheng', name: '阿正', role: 'police', spriteId: 'npc-zheng', homeSceneId: 'apartment-7f-b', origin: '南部的港都',
    persona: '湖畔警察局的警察，正直又有點囉嗦，記得每個人的腳踏車長什麼樣子',
    work: '在警察局值勤、整理失物招領，騎腳踏車沿街巡邏', hello: '我是阿正，湖畔警察局的警察。有事儘管來找我！',
    routine: [
      own('police-station', 'working', '在值勤台寫報告', 70, '值勤', '報告'),
      own('town-square', 'working', '騎腳踏車沿街巡邏', 60, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '喝杯咖啡提神', 25, '喝', '咖啡'),
      own('police-station', 'working', '整理失物招領', 40, '失物', '招領'),
      own('town-square', 'working', '到市集街巡邏', 40, '逛', '小吃'),
    ],
  },
  {
    id: 'yong', name: '阿勇', role: 'firefighter', spriteId: 'npc-yong', homeSceneId: 'apartment-8f-a', origin: '靠山的工業城',
    persona: '湖畔消防局的消防員，力氣大、笑聲大，最怕大家忘了關瓦斯',
    work: '在消防局保養裝備，巡查消防栓，也會救援受困的人', hello: '我是消防員阿勇！記得出門前關好瓦斯喔！',
    routine: [
      own('fire-station', 'working', '檢查消防裝備', 60, '裝備'),
      own('town-square', 'working', '巡查消防栓和路燈', 45, '欣賞', '休息'),
      stop('market-interior', 'visiting', '採買消防局的伙食', 25, '採買', '貨架'),
      own('fire-station', 'working', '在消防局煮大鍋飯', 50, '準備晚餐', '用餐'),
      own('town-square', 'working', '在湖邊做體能訓練', 40, '湖邊'),
    ],
  },
  {
    id: 'lun', name: '小輪', role: 'mechanic', spriteId: 'npc-lun', homeSceneId: 'apartment-2f-b', origin: '有火車站的工業小鎮',
    persona: '東橋邊交通工具維修站的維修師，手上總有機油味，聽聲音就知道哪台車哪裡壞了',
    work: '在維修站保養公共腳踏車，到租借站修理故障的車，也幫警車和消防車定期保養', hello: '我是小輪，東橋邊維修站的維修師。車子怪怪的就推來給我看！',
    routine: [
      own('town-square', 'working', '在維修站保養公共腳踏車', 80, '維修站'),
      stop('market-interior', 'visiting', '買零件和潤滑油', 25, '採買', '貨架'),
      own('town-square', 'working', '在維修站整理工具牆', 50, '維修站'),
      stop('cafe-interior', 'visiting', '喝杯咖啡休息一下', 25, '喝', '咖啡'),
      own('apartment-2f-b', 'resting', '在家擦工具', 50, '休息', '用餐'),
    ],
  },
]

/** 小鎮最多住幾個人（原本六位加上全部新居民）。 */
export const TOWN_CAPACITY = residentDefinitions.length + newcomerDefinitions.length

const baseDefinitions: readonly ResidentDefinition[] = [...residentDefinitions, ...newcomerDefinitions, ...serviceDefinitions]
const baseById = new Map<string, ResidentDefinition | NewcomerDefinition>(baseDefinitions.map((definition) => [definition.id, definition]))
/** 每個人原本的設定（沒套用開新遊戲改的名字和職業）。 */
export const originalOf = (id: string): ResidentDefinition | undefined => baseById.get(id)

/**
 * 開新遊戲時每個人改的名字和職業。鎮長、警察、消防員的職業固定，只能改名字；
 * 其他人可以換成任何一種職業（原本居民的職業，或新的職業），作息跟著職業走。
 */
export interface CastChoice { name?: string; role?: ResidentRole }
export type Cast = Record<string, CastChoice>
export const FIXED_ROLES: readonly ResidentRole[] = ['mayor', 'police', 'firefighter', 'mechanic']
export const NAME_MAX_LENGTH = 6
/** 可以挑的職業：原本居民的職業（固定的三種除外），再加上新職業。 */
export const OCCUPATION_ROLES: readonly ResidentRole[] = [
  ...new Set(baseDefinitions.map(({ role }) => role).filter((role) => !FIXED_ROLES.includes(role))),
  ...newOccupations.map(({ role }) => role),
]
export const isOccupationRole = (value: unknown): value is ResidentRole => OCCUPATION_ROLES.includes(value as ResidentRole)
export const cleanName = (value: unknown) => typeof value === 'string' ? value.replace(/[\s\p{C}]+/gu, '').slice(0, NAME_MAX_LENGTH) : ''

/** 只留下有效的改動：名字去掉空白、職業要能挑、固定職業的人不換職業。 */
export function cleanCast(cast: unknown): Cast {
  const clean: Cast = {}
  if (!cast || typeof cast !== 'object') return clean
  for (const [id, choice] of Object.entries(cast as Record<string, CastChoice>)) {
    const original = baseById.get(id)
    if (!original || !choice || typeof choice !== 'object') continue
    const name = cleanName(choice.name)
    const role = !FIXED_ROLES.includes(original.role) && isOccupationRole(choice.role) && choice.role !== original.role ? choice.role : undefined
    const entry: CastChoice = {}
    if (name && name !== original.name) entry.name = name
    if (role) entry.role = role
    if (entry.name || entry.role) clean[id] = entry
  }
  return clean
}

/** 這種職業的作息，套到住在 home 的人身上：新職業用範本；原本居民的職業照那位居民的作息，他家換成這個人的家。 */
export function occupationRoutine(role: ResidentRole, home: string): readonly RoutineStop[] {
  const template = newOccupationOf(role)
  if (template) return template.routine.map((stop) => stop.sceneId === HOME ? { ...stop, sceneId: home } : stop)
  const owner = baseDefinitions.find((definition) => definition.role === role)
  if (!owner) return []
  return owner.routine.map((stop) => stop.sceneId === owner.homeSceneId ? { ...stop, sceneId: home } : stop)
}

let currentCast: Cast = {}
const castCache = new Map<string, ResidentDefinition | NewcomerDefinition>()
/** 這場遊戲的名字與職業（開新遊戲、讀檔時設定）。 */
export function setCast(cast: Cast | undefined) {
  currentCast = cleanCast(cast)
  castCache.clear()
  castVersionValue += 1
  renamed = null
}
export const currentCastChoices = (): Cast => currentCast
/** 換一次名字或職業就加一，讓別處的快取知道要重算。 */
export const castVersion = () => castVersionValue
let castVersionValue = 0

function withCast<T extends ResidentDefinition>(definition: T): T {
  const cached = castCache.get(definition.id)
  if (cached) return cached as T
  const choice = currentCast[definition.id]
  const name = choice?.name ?? definition.name
  const role = choice?.role ?? definition.role
  const result = !choice ? definition : {
    ...definition, name, role,
    routine: choice.role ? occupationRoutine(choice.role, definition.homeSceneId) : definition.routine,
    // 新居民第一次見面的自我介紹也跟著換。
    ...('hello' in definition ? { hello: choice.role ? `我是剛搬來的${name}，在鎮上當${roleLabels[role]}，請多指教！` : String(definition.hello).replaceAll(definition.name, name) } : {}),
  }
  castCache.set(definition.id, result)
  return result
}

/** 原本的居民或新居民的設定（套用這場遊戲的名字和職業）。 */
export const definitionOf = (id: string): ResidentDefinition | undefined => { const base = baseById.get(id); return base && withCast(base) }
export const newcomerOf = (id: string): NewcomerDefinition | undefined => { const base = newcomerDefinitions.find((definition) => definition.id === id); return base && withCast(base) }
/** 警察或消防員的設定。 */
export const serviceOf = (id: string): NewcomerDefinition | undefined => { const base = serviceDefinitions.find((definition) => definition.id === id); return base && withCast(base) }
/** 每一位居民（套用這場遊戲的名字和職業）。 */
export const castDefinitions = (): ResidentDefinition[] => baseDefinitions.map((definition) => withCast(definition))
/**
 * 寫死在主題、結局、台詞裡的名字（例如「阿正」「阿辰的雜貨鋪」）指的是那個職業的人：
 * 換成這場遊戲裡做那個職業的人的名字；沒人做就用職業的稱呼。鎮長的「鎮長」是稱呼，不換。
 */
export function castNameOf(originalId: string): string {
  const original = baseById.get(originalId)
  if (!original) return ''
  const self = withCast(original)
  if (self.role === original.role) return self.name
  return castDefinitions().find(({ role }) => role === original.role)?.name ?? roleLabels[original.role]
}
type Renamer = { pattern: RegExp; names: Map<string, string> }
function renamerFor(nameOf: (id: string) => string): Renamer {
  const names = new Map(baseDefinitions.filter(({ id }) => id !== MAYOR_ID).map(({ id, name }) => [name, nameOf(id)] as const).filter(([from, to]) => from !== to))
  const keys = [...names.keys()].sort((left, right) => right.length - left.length)
  return { names, pattern: keys.length ? new RegExp(keys.join('|'), 'g') : /$^/g }
}
const applyRenamer = (text: string, { names, pattern }: Renamer) => names.size ? text.replace(pattern, (name) => names.get(name) ?? name) : text

let renamed: Renamer | null = null
export function renameText(text: string): string {
  if (!Object.keys(currentCast).length) return text
  renamed ??= renamerFor(castNameOf)
  return applyRenamer(text, renamed)
}

/** 同上，但照一份還沒開始的設定（開新遊戲面板正在改的名字和職業）。 */
export function renameTextWith(text: string, cast: Cast): string {
  const clean = cleanCast(cast)
  if (!Object.keys(clean).length) return text
  const nameIn = (id: string) => clean[id]?.name ?? baseById.get(id)!.name
  const roleIn = (id: string) => clean[id]?.role ?? baseById.get(id)!.role
  return applyRenamer(text, renamerFor((id) => {
    const role = baseById.get(id)!.role
    if (roleIn(id) === role) return nameIn(id)
    const holder = baseDefinitions.find((definition) => roleIn(definition.id) === role)
    return holder ? nameIn(holder.id) : roleLabels[role]
  }))
}

/** 每一位居民原本的設定（只拿 id 時用）。 */
export const allResidentDefinitions: readonly ResidentDefinition[] = baseDefinitions
