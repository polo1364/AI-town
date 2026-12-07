const SERIES_KEY = 'town-series:v1'
/** 影集模式（片頭片尾、導播、字幕）預設開著；關掉會記在瀏覽器裡。 */
export function loadSeries(storage: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): boolean {
  try { return storage?.getItem(SERIES_KEY) !== 'off' } catch { return true }
}
export function saveSeries(on: boolean, storage: Pick<Storage, 'setItem'> | null = globalThis.localStorage ?? null) {
  try { storage?.setItem(SERIES_KEY, on ? 'on' : 'off') } catch { /* 存不了就算了 */ }
}
