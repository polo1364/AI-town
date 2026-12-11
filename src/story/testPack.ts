/** 測試用的兩章小劇本（自己寫的，不取自任何小說）。 */
import type { StoryPack } from './storyPack'

export const testPack = (): StoryPack => ({
  version: 1, id: 'test-v1', title: '試煉書', emoji: '📖',
  source: { manifestId: 's_1', file: 'test.txt', sha256: 'a'.repeat(64), volume: 1 },
  style: { tone: '奇幻懸疑的校園故事' },
  cast: [
    { slot: 'an', name: '梁甲', persona: '書院管理員，沉穩神祕' },
    { slot: 'yu', name: '潘乙', persona: '膽小的占卜社員' },
    { slot: 'mei', name: '黃丙', persona: '剛烈的風紀委員' },
  ],
  places: [{ placeId: 'library-interior', name: '藏書閣', use: '查古書的地方' }],
  chapters: [
    { index: 1, title: '怪聲', premise: '書院地下傳出怪聲。', notice: '茶道社暫停活動', goals: { an: '查出怪聲來源', yu: '陪梁甲一起去' }, beats: [
      { id: 'c1-1', at: '09:00', kind: 'notice', text: '書院今晚實施宵禁' },
      { id: 'c1-2', at: '10:00', kind: 'whisper', to: 'yu', text: '地下室傳出鈴聲' },
      { id: 'c1-3', at: '11:00', kind: 'decide', to: 'an', text: '聽說藏書閣的門被打開了' },
    ] },
    { index: 2, title: '書閣', premise: '藏書閣裡藏著線索。', notice: '藏書閣今日提早閉館', goals: { mei: '盯住可疑的人' }, beats: [] },
  ],
})
