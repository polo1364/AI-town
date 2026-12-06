import { useEffect, useMemo, useRef, useState } from 'react'

import { EditorCanvas } from '../canvas/EditorCanvas'
import { useEditorStore } from '../editor/editorStore'
import { AssetLibrary } from '../panels/AssetLibrary'
import { assets as assetManifest } from '../assets/manifest'
import { getAsset } from '../assets/manifest'
import { addObject, addPortalPair, addSpawnPoint, batchCommands } from '../editor/commands'
import { createSessionIdAllocator } from '../editor/sessionIds'
import { findAssetPlacement } from '../editor/assetPlacement'
import type { MapObject, MapScene } from '../domain/mapProject'
import { buildWalkGrid, findPath } from '../preview/navigation'
import { validateProject } from '../validation/projectValidation'
import { createAutosaveCoordinator, type AutosaveState } from '../persistence/autosaveCoordinator'
import { exportProject, importProject } from '../persistence/projectFiles'
import { saveProject } from '../persistence/projectRepository'
import { createCafeProject } from '../domain/cafeProject'
import { createTownProject } from '../domain/townProject'
import { InspectorTabs, type InspectorTab } from './InspectorTabs'
import { WorkshopIcon } from './WorkshopIcon'
import './editor.css'

type Drawer = 'assets' | 'properties' | 'tools' | null

export default function App({ active = true, onSaveStateChange }: { active?: boolean; onSaveStateChange?: (state: AutosaveState) => void } = {}) {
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
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('object')
  const [autosaveState, setAutosaveState] = useState<AutosaveState>({ status: 'idle', error: null })
  const [autosavePending, setAutosavePending] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const canvasRef = useRef<HTMLElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const focusAfterCloseRef = useRef<HTMLElement | null>(null)
  const previousProjectRef = useRef(project)
  const sessionIdsRef = useRef(createSessionIdAllocator([]))
  const autosave = useMemo(
    () => createAutosaveCoordinator(saveProject, (nextState) => {
      setAutosaveState(nextState)
      if (nextState.status === 'saved') setAutosavePending(false)
    }),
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
    if (definition.category === 'terrain') return
    const position = findAssetPlacement(scene, definition, { x: 2 + sequence * 2, y: 6 })
    if (!position) {
      setFileError('目前場景沒有足夠空間放置這個素材。')
      return
    }
    setFileError(null)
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
      const returnDefinition = getAsset('portal')
      const returnPosition = findAssetPlacement(target, returnDefinition, { x: 4, y: 2 })
      if (!returnPosition) {
        setFileError('目標場景沒有足夠空間放置返回入口。')
        return
      }
      const returnObject = {
        ...object,
        id: sessionIdsRef.current.next(`portal-${target.id}`),
        assetId: returnDefinition.id,
        collision: returnDefinition.defaultCollision,
        name: `${definition.name} return`,
        position: returnPosition,
      }
      const spawnForEntrance = (owner: MapScene, entrance: MapObject) => {
        // Reserve both the new collider and door before choosing a reachable spawn.
        const reserved: MapScene = {
          ...owner,
          objects: [...owner.objects, entrance],
          portals: [...owner.portals, { id: entrance.id, position: entrance.position, targetSceneId: '', targetSpawnId: '' }],
        }
        const grid = buildWalkGrid(reserved, assetManifest)
        const existing = owner.spawnPoints.find((spawn) => findPath(grid, spawn.position, entrance.position).path !== null)
        if (existing) return existing
        const spawnPosition = findAssetPlacement(reserved, getAsset('spawn'), { x: 2, y: 2 }, entrance.position)
        return spawnPosition ? { id: sessionIdsRef.current.next(`${owner.id}-portal-spawn`), position: spawnPosition } : null
      }
      const currentSpawn = spawnForEntrance(scene, object)
      const targetSpawn = spawnForEntrance(target, returnObject)
      if (!currentSpawn || !targetSpawn) {
        setFileError('入口附近沒有足夠空間放置可通行的出生點。')
        return
      }
      if (!scene.spawnPoints.some(({ id }) => id === currentSpawn.id)) commands.push(addSpawnPoint(scene.id, currentSpawn))
      if (!target.spawnPoints.some(({ id }) => id === targetSpawn.id)) commands.push(addSpawnPoint(target.id, targetSpawn))
      commands.push(addPortalPair(scene.id, object, {
        id: object.id, position, targetSceneId: target.id, targetSpawnId: targetSpawn.id,
      }))
      commands.push(addPortalPair(target.id, returnObject, {
        id: returnObject.id, position: returnPosition, targetSceneId: scene.id, targetSpawnId: currentSpawn.id,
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
  const activeScene = project.scenes.find(({ id }) => id === activeSceneId)
  const autosaveLabels: Record<AutosaveState['status'], string> = {
    idle: '等待編輯', saving: '儲存中…', saved: '已自動儲存', error: '儲存失敗',
  }
  const autosaveLabel = autosavePending && autosaveState.status !== 'error' && autosaveState.status !== 'saving'
    ? '等待儲存…'
    : autosaveLabels[autosaveState.status]

  useEffect(() => { onSaveStateChange?.(autosaveState) }, [autosaveState, onSaveStateChange])
  useEffect(() => {
    if (!active) {
      focusAfterCloseRef.current = null
      setDrawer(null)
    }
  }, [active])

  useEffect(() => {
    if (previousProjectRef.current !== project) {
      previousProjectRef.current = project
      setAutosavePending(true)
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
      drawerRef.current?.querySelector<HTMLElement>('button, input, select, a[href]')?.focus()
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

  // 佈置會自動儲存、下次開啟時讀回來；想回到一開始的地圖就靠這顆按鈕。
  const handleRestoreDefault = () => {
    if (!window.confirm('還原成預設地圖？目前的佈置會被取代（可以先按「匯出 JSON」留一份）。')) return
    const legacyExample = new URLSearchParams(window.location.search).get('example') === 'cafe'
    loadProject(legacyExample ? createCafeProject() : createTownProject())
    setFileError(null)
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
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
    ) ?? []).filter((element) => !element.closest('[hidden]') && element.tabIndex >= 0)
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
      <header className="editor-toolbar">
        <div className="workshop-brand"><span className="brand-emblem"><WorkshopIcon name="town" /></span><strong>小鎮工坊<small>AI TOWN · MAP STUDIO</small></strong></div>
        <div className="project-title"><span>正在建造</span><strong title={project.name}>{project.name}</strong></div>
        <div className="toolbar-actions">
          <label className="toolbar-file-button">
            <WorkshopIcon name="import" /><span>匯入</span>
            <input accept="application/json,.json" aria-label="匯入專案" onChange={handleImport} type="file" />
          </label>
          <button className="toolbar-file-button" onClick={handleRestoreDefault} title="還原成預設地圖" type="button"><WorkshopIcon name="undo" /><span>還原預設</span></button>
          <button className="primary-action" disabled={exportBlocked} onClick={handleExport} title={exportBlocked ? '請先修正驗證錯誤' : undefined} type="button"><WorkshopIcon name="export" /><span>匯出 JSON</span></button>
        </div>
        <div aria-label="編輯歷史" className="history-actions" role="group">
          <button aria-label="復原" disabled={!canUndo} onClick={undo} title="復原" type="button"><WorkshopIcon name="undo" /></button>
          <button aria-label="重做" disabled={!canRedo} onClick={redo} title="重做" type="button"><WorkshopIcon name="redo" /></button>
        </div>
      </header>
      <nav aria-label="場景導覽" className="scene-bar">
        <span className="scene-bar-label"><span className="pixel-dot" />我的場景</span>
        <div aria-label="場景" className="scene-switcher" role="group">
          {project.scenes.map((scene) => (
            <button aria-pressed={scene.id === activeSceneId} key={scene.id} onClick={() => setActiveScene(scene.id)} type="button"><span aria-hidden="true">{scene.kind === 'indoor' ? '▣' : '▤'}</span>{scene.name}</button>
          ))}
        </div>
        <span aria-live="polite" className={`autosave-indicator autosave-${autosaveState.status}`} role="status"><span className="pixel-dot" />{autosaveLabel}</span>
      </nav>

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
          <div className="canvas-scene-heading"><div><span className="panel-eyebrow">YOUR LITTLE WORLD</span><h1>{activeScene?.name ?? '我的小鎮'}</h1></div><span>{activeScene?.width} × {activeScene?.height}<small>地圖格數</small></span></div>
          <EditorCanvas activeAssetId={activeAssetId} toolsOpen={drawer === 'tools'} onToolsClose={closeDrawer} />
          <div className="canvas-caption"><span><span className="pixel-dot" />{activeScene?.objects.length ?? 0} 個物件</span><span>慢慢佈置，讓想像住進來。</span></div>
        </main>
        <aside aria-label="圖層與屬性" className="desktop-panel right-panel"><InspectorTabs id="desktop" activeTab={inspectorTab} onChange={setInspectorTab} issues={validationIssues} /></aside>
      </div>
      <footer className="workshop-footer"><span><WorkshopIcon name="town" />讓每一格，都有故事。</span><div><span>拖曳物件移動</span><i /> <span>滾輪縮放</span><i /><span>24 px 網格</span></div><strong>小鎮工坊 <span>01</span></strong></footer>
      <nav aria-label="編輯面板" className="mobile-panel-actions">
          <button
            aria-controls="tools-drawer"
            aria-expanded={drawer === 'tools'}
            aria-label="開啟工具"
            onClick={(event) => openDrawer('tools', event.currentTarget)}
            type="button"
          ><WorkshopIcon name="tools" />工具</button>
          <button
            aria-controls="assets-drawer"
            aria-expanded={drawer === 'assets'}
            aria-label="開啟素材庫"
            onClick={(event) => openDrawer('assets', event.currentTarget)}
            type="button"
          >
            <WorkshopIcon name="assets" />素材
          </button>
          <button
            aria-controls="properties-drawer"
            aria-expanded={drawer === 'properties'}
            aria-label="開啟圖層與屬性"
            onClick={(event) => openDrawer('properties', event.currentTarget)}
            type="button"
          >
            <WorkshopIcon name="object" />物件
          </button>
      </nav>
      </div>

      {drawer && drawer !== 'tools' && (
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
            <div className="drawer-heading"><span>小鎮工坊 / {drawer === 'assets' ? '素材收藏' : '工作台'}</span><button
              aria-label={drawer === 'assets' ? '關閉素材庫' : '關閉圖層與屬性'}
              className="drawer-close"
              onClick={closeDrawer}
              type="button"
            >
              <WorkshopIcon name="close" />
            </button></div>
            {drawer === 'assets' ? assets : <InspectorTabs id="drawer" activeTab={inspectorTab} onChange={setInspectorTab} issues={validationIssues} />}
          </section>
        </div>
      )}
    </div>
  )
}
