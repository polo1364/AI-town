/** 轉換工具要知道的小鎮資料：可以給書中角色的槽位，以及 AI 看得到的地點。 */
import { createTownProject } from '../../src/domain/townProject'
import { allResidentDefinitions, FIXED_ROLES, genderOf, MAYOR_ID } from '../../src/simulation/residents'
import { aiPlaceScenes, placeNames, placeUseOf } from '../../src/town/personas'
import type { TownInfo } from './assemble'

export function townInfo(): TownInfo {
  const project = createTownProject('story-pack')
  return {
    // 鎮長由玩家扮演，不給書中角色。
    slots: allResidentDefinitions.filter(({ id }) => id !== MAYOR_ID).map(({ id, name, role }) => ({
      id, name, gender: genderOf(id) ?? 'female', fixed: FIXED_ROLES.includes(role),
    })),
    places: aiPlaceScenes(project).map(({ id, name }) => ({ id, name: name || placeNames[id] || id, use: placeUseOf(id) ?? '可以去走走' })),
  }
}
