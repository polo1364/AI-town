/**
 * 小說劇場的故事基調：請求帶了 style 時，系統提示裡「溫馨小鎮」的語氣換成書的基調。
 * 共用規則（台灣繁體中文、不提遊戲／AI／真人品牌）保留不動。
 */
export const STYLE_LIMIT = 60

export function withStyle(system: string, style?: string): string {
  const tone = style?.trim()
  if (!tone) return system
  const plain = system
    .replaceAll('溫馨小鎮生活模擬遊戲', '故事')
    .replaceAll('溫馨小鎮生活影集', '連續劇')
    .replaceAll('一座溫馨小鎮裡的一位居民', '一個故事裡的一位角色')
    .replaceAll('溫馨小鎮', '小鎮')
    .replaceAll('語氣自然、溫暖，像鄰居之間的日常', '語氣自然，符合故事的氣氛')
    .replaceAll('語氣自然、溫暖', '語氣自然')
  return `${plain}\n- 故事基調：${tone}。想法、說話與行動都要符合這個基調，不必刻意輕鬆愉快；緊張或黑暗的情節點到為止，不寫血腥或露骨的細節。`
}
