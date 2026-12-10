/** 給 AI 看的居民個性、工作與各地點的用途。 */
import type { MapProject } from '../domain/mapProject'
import { apartmentFloors, apartmentUnits, isHomeScene, isTowerScene } from '../domain/townProject'
import { ORIGINAL_PERSONALITY_ID, personalityFor } from '../simulation/personalities'
import { newOccupationOf } from '../simulation/occupations'
import { allResidentDefinitions, castDefinitions, definitionOf, newcomerDefinitions, originalOf, renameText, serviceDefinitions, type ResidentRole } from '../simulation/residents'
import type { AiProvider } from '../../server/aiPricing.ts'
import type { StoryPack } from '../story/storyPack'
import { storyPersonas, storyPlaces } from '../story/storyMode'

export const personas: Record<string, string> = {
  lin: '小麥咖啡館的店長，開朗細心，熱愛研究咖啡豆與拉花',
  yu: '花房工坊的花藝師，溫柔慢步調，說話常帶季節感',
  chen: '山谷雜貨鋪老闆，爽朗健談，消息靈通愛照顧人',
  an: '森林書屋的管理員，安靜愛讀書，偶爾冒出冷知識',
  mu: '住在山坡的畫家，天馬行空，對光影和顏色很敏感',
  xia: '住在溪畔的居民，喜歡散步和下廚，好奇心旺盛',
  mayor: '晨光小鎮的鎮長，五十歲上下，戴圓框眼鏡、打酒紅色領結，親切穩重，記得每位居民的名字，常在布告欄貼公告',
  ...Object.fromEntries([...newcomerDefinitions, ...serviceDefinitions].map(({ id, persona }) => [id, persona])),
}

let chosen: Record<string, string> = {}
let ais: Record<string, AiProvider> = {}

/** 新遊戲替每位居民配的 AI（Claude 或 DeepSeek）：他的想法和說的話都由那一家寫。 */
export function setAiChoices(choices: Record<string, AiProvider> | undefined) { ais = { ...choices } }
/** 這位居民由哪一家 AI 負責（沒設定就是 Claude）。 */
export const aiOf = (residentId: string): AiProvider => ais[residentId] ?? 'claude'
/** 人物身上的小標籤：[C] 是 Claude 在思考，[D] 是 DeepSeek。 */
export const AI_TAGS: Record<AiProvider, string> = { claude: '[C]', deepseek: '[D]' }

/** 新遊戲挑好的性格：之後送給 AI 的個性描述會跟著換。 */
export function setPersonaChoices(personalities: Record<string, string> | undefined) { chosen = { ...personalities } }

let storyPersonaMap: Record<string, string> = {}
let storyPlaceMap: Record<string, { name: string; use: string }> = {}
/** 小說劇場：書中角色的人設與地點的劇中名稱（開新遊戲、讀檔時設定；沒有劇本就清掉）。 */
export function setStory(pack: StoryPack | undefined) {
  storyPersonaMap = pack ? storyPersonas(pack) : {}
  storyPlaceMap = pack ? storyPlaces(pack) : {}
}
/** 地點在劇中的名字與用途；不是劇場或劇本沒用到這個地點就是 undefined。 */
export const storyPlaceOf = (sceneId: string): { name: string; use: string } | undefined => storyPlaceMap[sceneId]

/** 給 AI 的個性描述：身分（第一句）＋這場遊戲挑的性格；原本的個性就照原本的描述。最多 80 字。劇場裡演書中角色的人用劇本的人設。 */
export function personaOf(residentId: string): string {
  const story = storyPersonaMap[residentId]
  if (story) return story.slice(0, 80)
  const base = identityOf(residentId)
  const choice = chosen[residentId]
  if (!choice || choice === ORIGINAL_PERSONALITY_ID) return base.slice(0, 80)
  const identity = base.split('，')[0]
  return `${identity}，${personalityFor(residentId, choice).persona}`.slice(0, 80)
}

/** 這種職業原本是誰在做（換了職業的人，身分和工作描述照那位居民的）。 */
const ownerOf = (role: ResidentRole) => allResidentDefinitions.find((definition) => definition.role === role)

/** 這個人的身分與個性描述：開新遊戲換了職業的話，換成那個職業的描述。 */
function identityOf(residentId: string): string {
  const role = definitionOf(residentId)?.role
  if (!role || role === originalOf(residentId)?.role) return personas[residentId] ?? '小鎮的居民'
  const owner = ownerOf(role)
  return newOccupationOf(role)?.identity ?? (owner && personas[owner.id]) ?? '小鎮的居民'
}

/** 給 AI 看的工作內容（跟著這場遊戲的職業）。 */
export function workOf(residentId: string): string {
  const role = definitionOf(residentId)?.role
  if (!role || role === originalOf(residentId)?.role) return workDescriptions[residentId] ?? ''
  const owner = ownerOf(role)
  return newOccupationOf(role)?.work ?? (owner ? renameText(workDescriptions[owner.id] ?? '') : '')
}

/** 地點的用途；住家寫上這場遊戲住在那裡的人，以及別人要先敲門（按門鈴）。 */
export function placeUseOf(sceneId: string): string | undefined {
  const use = placeUses[sceneId]
  if (use && isHomeScene(sceneId)) {
    const names = castDefinitions().filter(({ homeSceneId }) => homeSceneId === sceneId).map(({ name }) => name)
    if (names.length) return `${use.split('，')[0]}，${names.join('、')}的家（別人要先${isTowerScene(sceneId) ? '按門鈴' : '敲門'}）`
  }
  return use && renameText(use)
}

export const workDescriptions: Record<string, string> = {
  lin: '在小麥咖啡館煮咖啡、招呼客人',
  yu: '在花房工坊照顧花草、包花束',
  chen: '在山谷雜貨鋪整理貨架、招呼客人',
  an: '在森林書屋整理圖書、推薦好書',
  mu: '在山坡小屋的家裡作畫',
  xia: '',
  mayor: '照顧整個小鎮：整理噴泉旁的布告欄、和居民打招呼、關心店家，晚上在家批公文',
  ...Object.fromEntries([...newcomerDefinitions, ...serviceDefinitions].map(({ id, work }) => [id, work])),
}

export const placeUses: Record<string, string> = {
  'cafe-interior': '喝咖啡、吃早餐點心、和人聊天',
  'market-interior': '採買食材和日用品',
  'library-interior': '看書、借書、安靜待著',
  'florist-interior': '看花、買花、聞花香',
  'town-square': '街道和廣場，散步、在噴泉邊休息、寫生',
  'home-hill': '山坡小屋，一個人住的家（別人要先敲門）',
  'home-river': '溪畔小屋，一個人住的家（別人要先敲門）',
  'home-pine': '河對岸的松林小屋，一個人住的木屋（別人要先敲門）',
  'apartment-lobby': '晨光大樓（十層樓電梯大樓）一樓大廳，有住戶信箱和管理員櫃台',
  'apartment-b-lobby': '星光大樓（晨光大樓隔壁的十層樓電梯大樓）一樓大廳',
  'bakery-interior': '晨光麵包坊，買麵包、甜點',
  'post-office': '小鎮郵局，寄信、領包裹',
  'police-station': '鏡湖東岸的警察局，阿正值勤的地方，有失物招領',
  'fire-station': '鏡湖東岸的消防局，阿勇和消防車待命的地方',
  ...Object.fromEntries(apartmentFloors.filter(({ level }) => level > 1).map(({ sceneId, level, towerName }) => [sceneId, `${towerName} ${level} 樓的走廊，搭電梯上下樓`])),
  ...Object.fromEntries(apartmentUnits.map(({ sceneId, name }) => [sceneId, `${name}，一個人住的家（別人要先按門鈴）`])),
}

/** AI 排行程時看得到的地點：專案裡 id 合格的前 10 個場景（伺服器的 schema 最多收 10 個）。 */
export const aiPlaceScenes = (project: MapProject) => project.scenes.filter(({ id }) => /^[a-z][a-z-]{0,31}$/.test(id)).slice(0, 10)

export const placeNames: Record<string, string> = {
  'cafe-interior': '小麥咖啡館', 'market-interior': '山谷雜貨鋪', 'library-interior': '森林書屋',
  'florist-interior': '花房工坊', 'home-hill': '山坡小屋', 'home-river': '溪畔小屋', 'town-square': '小鎮街道',
  'home-pine': '松林小屋', 'apartment-lobby': '晨光大樓大廳', 'police-station': '湖畔警察局', 'fire-station': '湖畔消防局',
  ...Object.fromEntries(apartmentFloors.filter(({ level }) => level > 1).map(({ sceneId, level, towerName }) => [sceneId, `${towerName} ${level} 樓走廊`])),
  'apartment-b-lobby': '星光大樓大廳', 'bakery-interior': '晨光麵包坊', 'post-office': '小鎮郵局',
  ...Object.fromEntries(apartmentUnits.map(({ sceneId, name }) => [sceneId, name])),
}
