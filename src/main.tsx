import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'
import TownApp from './town/TownApp.tsx'
import { createTownProject } from './domain/townProject'
import { useEditorStore } from './editor/editorStore'
import { installDisplayResolution } from './canvas/displayResolution'

const disposeResolution = installDisplayResolution()
if (import.meta.hot) import.meta.hot.dispose(disposeResolution)

// Keep the original two-scene example available for compatibility checks.
const legacyExample = new URLSearchParams(window.location.search).get('example') === 'cafe'
if (!legacyExample) useEditorStore.getState().loadProject(createTownProject())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {legacyExample ? <App /> : <TownApp />}
  </StrictMode>,
)
