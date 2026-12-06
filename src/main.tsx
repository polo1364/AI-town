import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import TownApp from './town/TownApp.tsx'
import { createTownProject } from './domain/townProject'
import { useEditorStore } from './editor/editorStore'
import { installDisplayResolution } from './canvas/displayResolution'
import { loadCurrentProject } from './persistence/projectRepository'

const disposeResolution = installDisplayResolution()
if (import.meta.hot) import.meta.hot.dispose(disposeResolution)

// Keep the original two-scene example available for compatibility checks.
const legacyExample = new URLSearchParams(window.location.search).get('example') === 'cafe'

/** 上次佈置後自動儲存的地圖。瀏覽器的資料庫打不開或卡住時不讓整個畫面等它，直接用預設地圖。 */
async function savedProject() {
  const giveUp = new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), 2000) })
  return Promise.race([loadCurrentProject().catch(() => null), giveUp])
}

async function start() {
  const saved = await savedProject()
  const root = createRoot(document.getElementById('root')!)
  // 地圖編輯器只有舊範例和「佈置小鎮」才用得到：另外打包，用到時才下載。
  if (legacyExample) {
    if (saved) useEditorStore.getState().loadProject(saved)
    const { default: App } = await import('./app/App.tsx')
    root.render(<StrictMode><App /></StrictMode>)
    return
  }
  useEditorStore.getState().loadProject(saved ?? createTownProject())
  root.render(<StrictMode><TownApp /></StrictMode>)
}

void start()
