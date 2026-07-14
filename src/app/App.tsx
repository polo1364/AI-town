import { useMemo, useState } from 'react'

import { useEditorStore } from '../editor/editorStore'
import { AssetLibrary } from '../panels/AssetLibrary'
import { LayerPanel } from '../panels/LayerPanel'
import { PropertyPanel } from '../panels/PropertyPanel'
import './editor.css'

type Drawer = 'assets' | 'properties' | null

export default function App() {
  const project = useEditorStore((state) => state.project)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)
  const canUndo = useEditorStore((state) => state.past.length > 0)
  const canRedo = useEditorStore((state) => state.future.length > 0)
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null)
  const [drawer, setDrawer] = useState<Drawer>(null)
  const assetIds = useMemo(() => Array.from(new Set([
    ...project.assetPackIds,
    ...project.scenes.flatMap((scene) => scene.objects.map(({ assetId }) => assetId)),
  ])), [project])
  const assets = (
    <AssetLibrary
      activeAssetId={activeAssetId}
      assetIds={assetIds}
      onSelectAsset={setActiveAssetId}
    />
  )
  const properties = <><LayerPanel /><PropertyPanel /></>

  return (
    <div className="editor-shell">
      <header className="editor-toolbar">
        <strong>{project.name}</strong>
        <div className="toolbar-actions">
          <button disabled={!canUndo} onClick={undo} type="button">復原</button>
          <button disabled={!canRedo} onClick={redo} type="button">重做</button>
        </div>
        <div className="mobile-panel-actions">
          <button
            aria-controls="assets-drawer"
            aria-expanded={drawer === 'assets'}
            aria-label="開啟素材庫"
            onClick={() => setDrawer(drawer === 'assets' ? null : 'assets')}
            type="button"
          >
            素材
          </button>
          <button
            aria-controls="properties-drawer"
            aria-expanded={drawer === 'properties'}
            aria-label="開啟圖層與屬性"
            onClick={() => setDrawer(drawer === 'properties' ? null : 'properties')}
            type="button"
          >
            圖層
          </button>
        </div>
      </header>

      <div className="editor-grid">
        <aside aria-label="素材庫" className="desktop-panel left-panel">{assets}</aside>
        <main aria-label="地圖畫布" className="canvas-area">
          <div className="canvas-placeholder">
            <span>地圖畫布</span>
            <small>互動畫布將在下一階段提供</small>
          </div>
        </main>
        <aside aria-label="圖層與屬性" className="desktop-panel right-panel">{properties}</aside>
      </div>

      {drawer && (
        <div className="drawer-backdrop" onMouseDown={() => setDrawer(null)}>
          <section
            aria-label={drawer === 'assets' ? '素材庫' : '圖層與屬性'}
            aria-modal="true"
            className="drawer"
            id={`${drawer}-drawer`}
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <button
              aria-label={drawer === 'assets' ? '關閉素材庫' : '關閉圖層與屬性'}
              className="drawer-close"
              onClick={() => setDrawer(null)}
              type="button"
            >
              ×
            </button>
            {drawer === 'assets' ? assets : properties}
          </section>
        </div>
      )}
    </div>
  )
}

