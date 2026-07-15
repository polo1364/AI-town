import { useEffect, useMemo, useRef, useState } from 'react'

import { EditorCanvas } from '../canvas/EditorCanvas'
import { useEditorStore } from '../editor/editorStore'
import { AssetLibrary } from '../panels/AssetLibrary'
import { LayerPanel } from '../panels/LayerPanel'
import { PropertyPanel } from '../panels/PropertyPanel'
import { ValidationPanel } from '../panels/ValidationPanel'
import { assets as assetManifest } from '../assets/manifest'
import { getAsset } from '../assets/manifest'
import { addObject, addPortalPair, addSpawnPoint, batchCommands } from '../editor/commands'
import { createSessionIdAllocator } from '../editor/sessionIds'
import { validateProject } from '../validation/projectValidation'
import { createAutosaveCoordinator, type AutosaveState } from '../persistence/autosaveCoordinator'
import { exportProject, importProject } from '../persistence/projectFiles'
import { saveProject } from '../persistence/projectRepository'
import './editor.css'

type Drawer = 'assets' | 'properties' | null

export default function App() {
  const project = useEditorStore((state) => state.project)
  const loadProject = useEditorStore((state) => state.loadProject)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)
  const execute = useEditorStore((state) => state.execute)
  const activeSceneId = useEditorStore((state) => state.activeSceneId)
  const setActiveScene = useEditorStore((state) => state.setActiveScene)
  const canUndo = useEditorStore((state) => state.past.length > 0)
  const canRedo = useEditorStore((state) => state.future.length > 0)
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null)
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [autosaveState, setAutosaveState] = useState<AutosaveState>({ status: 'idle', error: null })
  const [fileError, setFileError] = useState<string | null>(null)
  const canvasRef = useRef<HTMLElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const focusAfterCloseRef = useRef<HTMLElement | null>(null)
  const previousProjectRef = useRef(project)
  const sessionIdsRef = useRef(createSessionIdAllocator([]))
  const autosave = useMemo(
    () => createAutosaveCoordinator(saveProject, setAutosaveState),
    [],
  )
  const assetIds = useMemo(() => Array.from(new Set([
    ...assetManifest.map(({ id }) => id),
    ...project.scenes.flatMap((scene) => scene.objects.map(({ assetId }) => assetId)),
  ])), [project])
  sessionIdsRef.current.reserve(project.scenes.flatMap((scene) => [
    ...scene.objects.map(({ id }) => id),
    ...scene.spawnPoints.map(({ id }) => id),
    ...scene.portals.map(({ id }) => id),
  ]))
  const addSelectedAsset = () => {
    if (!activeAssetId) return
    const scene = project.scenes.find(({ id }) => id === activeSceneId)
    if (!scene) return
    const definition = getAsset(activeAssetId)
    const sequence = scene.objects.length + scene.spawnPoints.length + scene.portals.length + 1
    const position = { x: 2 + sequence * 2, y: 6 }
    if (definition.category === 'terrain') return
    if (definition.category === 'spawn') {
      execute(addSpawnPoint(scene.id, { id: sessionIdsRef.current.next(`${scene.id}-spawn`), position }))
      return
    }
    const object = {
      id: sessionIdsRef.current.next(`${activeAssetId}-${scene.id}`),
      assetId: activeAssetId,
      name: `${definition.name} ${sequence}`,
      position,
      layerId: 'objects',
      visible: true,
      locked: false,
      collision: definition.defaultCollision,
      interaction: definition.category === 'interaction'
        ? { action: 'interact', standAt: { x: position.x - 1, y: position.y }, facing: 'right' as const }
        : null,
      rotation: 0 as const,
    }
    const commands = definition.category === 'portal' ? [] : [addObject(scene.id, object)]
    if (definition.category === 'portal') {
      const target = project.scenes.find(({ id }) => id !== scene.id)
      if (!target) return
      const targetSpawnId = target.spawnPoints[0]?.id ?? sessionIdsRef.current.next(`${target.id}-portal-spawn`)
      if (target.spawnPoints.length === 0) {
        commands.push(addSpawnPoint(target.id, { id: targetSpawnId, position: { x: 2, y: 2 } }))
      }
      const currentSpawnId = scene.spawnPoints[0]?.id ?? sessionIdsRef.current.next(`${scene.id}-portal-spawn`)
      if (scene.spawnPoints.length === 0) {
        commands.push(addSpawnPoint(scene.id, { id: currentSpawnId, position: { x: 2, y: 2 } }))
      }
      commands.push(addPortalPair(scene.id, object, {
        id: object.id, position, targetSceneId: target.id, targetSpawnId,
      }))
      const returnPosition = { x: 4, y: 2 }
      const returnObject = {
        ...object,
        id: sessionIdsRef.current.next(`portal-${target.id}`),
        name: `${definition.name} return`,
        position: returnPosition,
      }
      commands.push(addPortalPair(target.id, returnObject, {
        id: returnObject.id, position: returnPosition, targetSceneId: scene.id, targetSpawnId: currentSpawnId,
      }))
    }
    execute(batchCommands(`Add ${definition.name}`, commands))
  }
  const validationIssues = useMemo(() => validateProject(project, assetManifest), [project])
  const exportBlocked = validationIssues.some(({ severity }) => severity === 'error')
  const assets = (
    <AssetLibrary
      activeAssetId={activeAssetId}
      assetIds={assetIds}
      onSelectAsset={setActiveAssetId}
      onAddAsset={addSelectedAsset}
    />
  )
  const desktopProperties = (
    <>
      <LayerPanel headingId="desktop-layers-heading" />
      <PropertyPanel headingId="desktop-properties-heading" />
      <ValidationPanel issues={validationIssues} />
    </>
  )
  const drawerProperties = (
    <>
      <LayerPanel headingId="drawer-layers-heading" />
      <PropertyPanel headingId="drawer-properties-heading" />
      <ValidationPanel issues={validationIssues} />
    </>
  )

  useEffect(() => {
    if (previousProjectRef.current !== project) {
      previousProjectRef.current = project
      autosave.schedule(project)
    }
  }, [autosave, project])

  useEffect(() => {
    const warnIfUnsaved = (event: BeforeUnloadEvent) => {
      if (!autosave.hasUnsavedChanges()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnIfUnsaved)
    return () => {
      window.removeEventListener('beforeunload', warnIfUnsaved)
      void autosave.flush().finally(() => autosave.dispose())
    }
  }, [autosave])

  useEffect(() => {
    if (drawer) {
      drawerRef.current?.querySelector<HTMLElement>('button, input')?.focus()
    } else {
      focusAfterCloseRef.current?.focus()
    }
  }, [drawer])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mobileQuery = window.matchMedia('(max-width: 900px)')
    const handleBreakpointChange = (event: MediaQueryListEvent) => {
      if (!event.matches) {
        focusAfterCloseRef.current = canvasRef.current
        setDrawer(null)
      }
    }
    mobileQuery.addEventListener('change', handleBreakpointChange)
    return () => mobileQuery.removeEventListener('change', handleBreakpointChange)
  }, [])

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error ?? new Error('Unable to read project file'))
        reader.readAsText(file)
      })
      const imported = await importProject(text)
      if (window.confirm('Replace the active project with this imported project?')) {
        loadProject(imported)
        setFileError(null)
      }
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Unable to import project')
    }
  }

  const handleExport = () => {
    try {
      const url = URL.createObjectURL(new Blob([exportProject(project)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${project.name || 'map-project'}.json`
      link.click()
      URL.revokeObjectURL(url)
      setFileError(null)
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Unable to export project')
    }
  }

  const openDrawer = (nextDrawer: Exclude<Drawer, null>, opener: HTMLButtonElement) => {
    focusAfterCloseRef.current = opener
    setDrawer((current) => current === nextDrawer ? null : nextDrawer)
  }

  const closeDrawer = () => setDrawer(null)

  const handleDrawerKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeDrawer()
      return
    }
    if (event.key !== 'Tab') return

    const focusable = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled)',
    ) ?? [])
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="editor-shell">
      <div
        aria-hidden={drawer ? true : undefined}
        className="editor-background"
        inert={drawer ? true : undefined}
      >
      <div className="window-titlebar">
        <span className="window-lights" aria-hidden="true"><i /><i /><i /></span>
        <strong>AI 小鎮・網頁地圖編輯器</strong>
        <span className="autosave-indicator">{autosaveState.status === 'saving' ? '儲存中…' : '已自動儲存'}</span>
      </div>
      <header className="editor-toolbar">
        <strong className="project-title"><span>室內模組搭建器</span><small>{project.name}</small></strong>
        <div aria-label="場景" className="scene-switcher" role="group">
          {project.scenes.map((scene) => (
            <button aria-pressed={scene.id === activeSceneId} key={scene.id} onClick={() => setActiveScene(scene.id)} type="button">{scene.name}</button>
          ))}
        </div>
        <div className="toolbar-actions">
          <label className="toolbar-file-button">
            匯入
            <input accept="application/json,.json" aria-label="匯入專案" onChange={handleImport} type="file" />
          </label>
          <button className="primary-action" disabled={exportBlocked} onClick={handleExport} title={exportBlocked ? '請先修正驗證錯誤' : undefined} type="button">匯出 JSON</button>
          <button disabled={!canUndo} onClick={undo} type="button">復原</button>
          <button disabled={!canRedo} onClick={redo} type="button">重做</button>
        </div>
        <div className="mobile-panel-actions">
          <button
            aria-controls="assets-drawer"
            aria-expanded={drawer === 'assets'}
            aria-label="開啟素材庫"
            onClick={(event) => openDrawer('assets', event.currentTarget)}
            type="button"
          >
            素材
          </button>
          <button
            aria-controls="properties-drawer"
            aria-expanded={drawer === 'properties'}
            aria-label="開啟圖層與屬性"
            onClick={(event) => openDrawer('properties', event.currentTarget)}
            type="button"
          >
            圖層
          </button>
        </div>
      </header>

      {(autosaveState.status === 'error' || fileError) && (
        <div className="persistence-error" role="alert">
          <span>{fileError ?? autosaveState.error}</span>
          {autosaveState.status === 'error' && (
            <button onClick={() => void autosave.retry()} type="button">重試儲存</button>
          )}
        </div>
      )}

      <div className="editor-grid">
        <aside aria-label="素材庫" className="desktop-panel left-panel">{assets}</aside>
        <main aria-label="地圖畫布" className="canvas-area" ref={canvasRef} tabIndex={-1}>
          <EditorCanvas activeAssetId={activeAssetId} />
        </main>
        <aside aria-label="圖層與屬性" className="desktop-panel right-panel">{desktopProperties}</aside>
      </div>
      </div>

      {drawer && (
        <div className="drawer-backdrop" onMouseDown={closeDrawer}>
          <section
            aria-label={drawer === 'assets' ? '素材庫' : '圖層與屬性'}
            aria-modal="true"
            className="drawer"
            id={`${drawer}-drawer`}
            onKeyDown={handleDrawerKeyDown}
            onMouseDown={(event) => event.stopPropagation()}
            ref={drawerRef}
            role="dialog"
          >
            <button
              aria-label={drawer === 'assets' ? '關閉素材庫' : '關閉圖層與屬性'}
              className="drawer-close"
              onClick={closeDrawer}
              type="button"
            >
              ×
            </button>
            {drawer === 'assets' ? assets : drawerProperties}
          </section>
        </div>
      )}
    </div>
  )
}
