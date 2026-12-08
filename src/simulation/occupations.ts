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
}

export const newOccupations: readonly OccupationTemplate[] = [
  {
    role: 'chef', identity: '鎮上的廚師，拿手菜是番茄燉飯，最見不得有人餓肚子', work: '在小麥咖啡館的廚房做午餐，到雜貨鋪挑新鮮食材',
    routine: [
      own('cafe-interior', 'working', '在咖啡館廚房做午餐', 90, '咖啡', '整理'),
      stop('market-interior', 'visiting', '挑新鮮食材', 30, '採買', '貨架'),
      own('town-square', 'visiting', '在市集街嚐小吃', 25, '小吃', '逛'),
      own(HOME, 'resting', '在家試做新菜', 60, '準備晚餐', '用餐'),
    ],
  },
  {
    role: 'doctor', identity: '鎮上的醫生，說話溫和、手很穩，總提醒大家多喝水早點睡', work: '在晨光大樓大廳義診，到廣場幫老人家量血壓',
    routine: [
      own('apartment-lobby', 'working', '在大廳義診', 70, '管理', '修理'),
      own('town-square', 'working', '在廣場幫大家量血壓', 45, '休息', '欣賞'),
      stop('library-interior', 'visiting', '查醫學書', 35, '閱讀'),
      own(HOME, 'resting', '在家整理病歷', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'gardener', identity: '鎮上的園丁，曬得黑黑的，說起花木就停不下來', work: '修剪廣場和湖邊的花木，到花店挑花苗',
    routine: [
      own('town-square', 'working', '修剪廣場的花木', 90, '欣賞', '休息'),
      stop('florist-interior', 'visiting', '挑新的花苗', 30, '花'),
      stop('market-interior', 'visiting', '買肥料和澆水壺', 20, '採買', '貨架'),
      own(HOME, 'resting', '在家照顧盆栽', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'carpenter', identity: '鎮上的木匠，手掌很粗、做事一絲不苟，看到歪掉的椅子就想修', work: '修理廣場的長椅和大樓的門窗，在家做木頭家具',
    routine: [
      own('town-square', 'working', '修理廣場的長椅', 70, '休息', '欣賞'),
      own('apartment-lobby', 'working', '幫大樓修門窗', 50, '修理', '管理'),
      stop('market-interior', 'visiting', '買釘子和木料', 25, '採買', '貨架'),
      own(HOME, 'resting', '在家刨木頭', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'tailor', identity: '鎮上的裁縫，眼光很挑、針線活一流，一眼就看得出誰的衣服不合身', work: '在家幫鄰居做衣服、改褲腳，到市集街挑布料',
    routine: [
      own(HOME, 'working', '在家縫製衣服', 90, '休息', '用餐'),
      own('town-square', 'visiting', '到手作攤挑布料', 30, '手作攤', '逛'),
      stop('florist-interior', 'visiting', '找配色的靈感', 25, '花'),
      stop('cafe-interior', 'visiting', '喝杯咖啡休息眼睛', 30, '喝', '咖啡'),
    ],
  },
  {
    role: 'photographer', identity: '鎮上的攝影師，相機從不離身，最愛清晨的湖面和傍晚的光', work: '在鏡湖和松風山拍風景，幫鄰居拍照',
    routine: [
      own('town-square', 'working', '在鏡湖邊拍風景', 70, '湖邊'),
      own('town-square', 'working', '上松風山拍照', 40, '看風景'),
      stop('cafe-interior', 'visiting', '在咖啡館挑照片', 35, '喝', '咖啡'),
      own(HOME, 'resting', '在家修照片', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'writer', identity: '鎮上的作家，常常發呆想劇情，口袋裡永遠有一本小筆記本', work: '在書屋和咖啡館寫小說，把鎮上的事寫進故事裡',
    routine: [
      own('library-interior', 'working', '在書屋寫小說', 90, '閱讀'),
      own('cafe-interior', 'visiting', '在咖啡館想劇情', 40, '喝', '咖啡'),
      own('town-square', 'visiting', '散步找靈感', 30, '欣賞', '休息'),
      own(HOME, 'resting', '在家改稿', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'farmer', identity: '鎮上的農夫，天一亮就下田，種的番茄和高麗菜全鎮最甜', work: '照顧湖邊的菜園，把青菜送到雜貨鋪',
    routine: [
      own('town-square', 'working', '照顧湖邊的菜園', 100, '野餐', '湖邊'),
      own('market-interior', 'visiting', '把青菜送到雜貨鋪', 25, '採買', '貨架'),
      stop('cafe-interior', 'visiting', '喝杯咖啡歇歇腿', 25, '喝', '咖啡'),
      own(HOME, 'resting', '在家醃蘿蔔', 60, '準備晚餐', '休息'),
    ],
  },
  {
    role: 'student', identity: '鎮上的學生，好奇心旺盛，問題多到大人答不完', work: '在書屋讀書、寫作業，放學後到廣場玩',
    routine: [
      own('library-interior', 'visiting', '在書屋讀書', 80, '閱讀'),
      own('town-square', 'visiting', '放學在廣場玩', 40, '休息', '欣賞'),
      stop('cafe-interior', 'visiting', '買杯奶茶', 20, '喝', '咖啡'),
      own(HOME, 'resting', '在家寫作業', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'tea', identity: '鎮上的茶藝師，說話慢條斯理，泡茶時誰都不准吵', work: '在咖啡館泡茶、教人品茶，到花店挑茶花',
    routine: [
      own('cafe-interior', 'working', '在咖啡館泡茶', 80, '咖啡', '喝'),
      stop('florist-interior', 'visiting', '挑一枝茶花', 20, '花'),
      own('town-square', 'visiting', '在湖邊靜坐', 30, '湖邊'),
      own(HOME, 'resting', '在家品茶', 60, '喝茶', '休息'),
    ],
  },
  {
    role: 'courier', identity: '鎮上的快遞員，騎著小貨車跑來跑去，記得每條巷子的捷徑', work: '把包裹送到大樓和每戶人家，到雜貨鋪收貨',
    routine: [
      own('apartment-lobby', 'working', '到大樓送包裹', 50, '信箱', '信件'),
      own('town-square', 'working', '騎車沿街送貨', 70, '欣賞', '休息'),
      own('market-interior', 'working', '到雜貨鋪收貨', 25, '貨架', '採買'),
      own(HOME, 'resting', '在家數今天送了幾件', 50, '休息', '用餐'),
    ],
  },
  {
    role: 'engineer', identity: '鎮上的水電工，工具腰包叮噹響，什麼電線水管都難不倒他', work: '檢修大樓的水電、廣場的路燈',
    routine: [
      own('apartment-lobby', 'working', '檢修大樓水電', 60, '修理', '管理'),
      own('town-square', 'working', '檢查路燈線路', 50, '欣賞', '休息'),
      stop('market-interior', 'visiting', '買電線和零件', 25, '採買', '貨架'),
      own(HOME, 'resting', '在家修收音機', 60, '休息', '用餐'),
    ],
  },
  {
    role: 'coach', identity: '鎮上的健身教練，精力旺盛，看到誰駝背就要糾正', work: '在湖邊帶大家晨跑，在廣場教體操',
    routine: [
      own('town-square', 'working', '在湖邊帶大家晨跑', 60, '湖邊'),
      own('town-square', 'working', '在廣場教體操', 50, '欣賞', '休息'),
      stop('cafe-interior', 'visiting', '喝杯無糖豆漿', 25, '喝', '咖啡'),
      own(HOME, 'resting', '在家做伸展', 60, '休息', '用餐'),
    ],
  },
]

export const newOccupationOf = (role: ResidentRole) => newOccupations.find((occupation) => occupation.role === role)
