import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import TownApp from './town/TownApp.tsx'
import { UpdatePrompt } from './town/UpdatePrompt'
import { createTownProject } from './domain/townProject'
import { installDisplayResolution } from './canvas/displayResolution'

const disposeResolution = installDisplayResolution()
if (import.meta.hot) import.meta.hot.dispose(disposeResolution)

// 小鎮的地圖是內建的，每次開啟都是同一座晨光小鎮（固定的代號，居民的記憶才接得上）。
const project = createTownProject('morning-town')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TownApp project={project} />
    <UpdatePrompt />
  </StrictMode>,
)
