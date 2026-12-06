import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import TownApp from './town/TownApp.tsx'
import { createTownProject } from './domain/townProject'
import { installDisplayResolution } from './canvas/displayResolution'

const disposeResolution = installDisplayResolution()
if (import.meta.hot) import.meta.hot.dispose(disposeResolution)

// 小鎮的地圖是內建的，每次開啟都是同一座晨光小鎮。
const project = createTownProject()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TownApp project={project} />
  </StrictMode>,
)
