import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import App from '../app/App'
import type { MapProject } from '../domain/mapProject'
import { useEditorStore } from '../editor/editorStore'

const nativeMatchMedia = window.matchMedia

function controlledMatchMedia(initialMatches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  let matches = initialMatches
  const mediaQueryList = {
    get matches() { return matches },
    media: '(max-width: 900px)',
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => { listeners.add(listener) },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => { listeners.delete(listener) },
    addListener: (listener: (event: MediaQueryListEvent) => void) => { listeners.add(listener) },
    removeListener: (listener: (event: MediaQueryListEvent) => void) => { listeners.delete(listener) },
    dispatchEvent: () => true,
  } as unknown as MediaQueryList

  return {
    matchMedia: () => mediaQueryList,
    setMatches(nextMatches: boolean) {
      matches = nextMatches
      const event = { matches, media: mediaQueryList.media } as MediaQueryListEvent
      listeners.forEach((listener) => listener(event))
    },
  }
}

function fixtureProject(): MapProject {
  return {
    schemaVersion: 1,
    projectId: 'project',
    name: 'Fixture',
    gridSize: 24,
    assetPackIds: ['furniture'],
    scenes: [
      {
        id: 'outdoor',
        name: 'Outdoor',
        kind: 'outdoor',
        width: 20,
        height: 15,
        tileLayers: [],
        objects: [{
          id: 'table',
          assetId: 'table-asset',
          name: 'Table',
          position: { x: 2, y: 2 },
          layerId: 'objects',
          visible: true,
          locked: false,
          collision: [],
          interaction: null,
          rotation: 0,
        }],
        spawnPoints: [],
        portals: [],
      },
      {
        id: 'indoor',
        name: 'Indoor',
        kind: 'indoor',
        width: 20,
        height: 15,
        tileLayers: [],
        objects: [],
        spawnPoints: [],
        portals: [],
      },
    ],
  }
}

beforeEach(() => {
  useEditorStore.getState().loadProject(fixtureProject())
})

afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: nativeMatchMedia })
})

describe('responsive editor panels', () => {
  it('renders real cafe thumbnails and category filters', () => {
    render(<App />)

    expect(screen.getByRole('img', { name: 'L 型咖啡櫃台' })).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '家具' }))
    expect(screen.getByRole('img', { name: '綠絨雙人沙發' })).not.toBeNull()
    expect(screen.queryByRole('img', { name: '大型觀葉盆栽' })).toBeNull()
  })

  it('renders the three accessible desktop regions', () => {
    render(<App />)

    expect(screen.getByRole('complementary', { name: '素材庫' })).not.toBeNull()
    expect(screen.getByRole('main', { name: '地圖畫布' })).not.toBeNull()
    expect(screen.getByRole('complementary', { name: '圖層與屬性' })).not.toBeNull()
  })

  it('selects assets and dispatches reversible object edits', () => {
    render(<App />)

    const asset = screen.getByRole('button', { name: '選取素材 table-asset' })
    fireEvent.click(asset)
    expect(asset.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('button', { name: '隱藏 Table' }))
    fireEvent.click(screen.getByRole('button', { name: '鎖定 Table' }))
    fireEvent.click(screen.getByRole('tab', { name: '物件' }))

    const nameInput = screen.getByRole('textbox', { name: '名稱' })
    fireEvent.change(nameInput, { target: { value: 'Dining table' } })
    fireEvent.keyDown(nameInput, { key: 'Enter' })
    fireEvent.blur(nameInput)

    const state = useEditorStore.getState()
    expect(state.project.scenes[0].objects[0]).toMatchObject({
      name: 'Dining table',
      visible: false,
      locked: true,
    })
    expect(state.past).toHaveLength(3)
  })

  it('commits an Enter property edit as exactly one history command', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('tab', { name: '物件' }))
    const historyLength = useEditorStore.getState().past.length
    const nameInput = screen.getByRole('textbox', { name: '名稱' })

    nameInput.focus()
    fireEvent.change(nameInput, { target: { value: 'Dining table' } })
    fireEvent.keyDown(nameInput, { key: 'Enter' })

    expect(useEditorStore.getState().past).toHaveLength(historyLength + 1)
    expect(useEditorStore.getState().project.scenes[0].objects[0].name).toBe('Dining table')
  })

  it('rotates an unlocked object with accessible reversible direction controls', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('tab', { name: '物件' }))

    const direction = screen.getByRole('group', { name: '方向' })
    const buttons = within(direction).getAllByRole('button')
    expect(buttons).toHaveLength(4)
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true', 'false', 'false', 'false',
    ])

    fireEvent.click(within(direction).getByRole('button', { name: '右 90°' }))
    expect(useEditorStore.getState().project.scenes[0].objects[0].rotation).toBe(90)
    act(() => useEditorStore.getState().undo())
    expect(useEditorStore.getState().project.scenes[0].objects[0].rotation).toBe(0)
    act(() => useEditorStore.getState().redo())
    expect(useEditorStore.getState().project.scenes[0].objects[0].rotation).toBe(90)
  })

  it('disables every direction control for a locked object', () => {
    const project = fixtureProject()
    project.scenes[0].objects[0].locked = true
    useEditorStore.getState().loadProject(project)
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('tab', { name: '物件' }))

    const buttons = within(screen.getByRole('group', { name: '方向' })).getAllByRole('button')
    expect(buttons).toHaveLength(4)
    buttons.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true))
  })

  it('edits coordinates and provides reversible duplicate and delete controls', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '選取物件 Table' }))
    fireEvent.click(screen.getByRole('tab', { name: '物件' }))

    const xInput = screen.getByRole('textbox', { name: 'X 座標' })
    fireEvent.change(xInput, { target: { value: '6' } })
    fireEvent.blur(xInput)
    expect(useEditorStore.getState().project.scenes[0].objects[0].position.x).toBe(6)

    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    fireEvent.click(screen.getByRole('button', { name: '複製 Table' }))
    expect(useEditorStore.getState().project.scenes[0].objects).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: '刪除 Table' }))
    expect(useEditorStore.getState().project.scenes[0].objects).toHaveLength(1)
    expect(useEditorStore.getState().project.scenes[0].objects[0].name).toBe('Table 複製')
  })

  it('exposes mobile panel toggles as modal drawers', () => {
    render(<App />)

    const assetsToggle = screen.getByRole('button', { name: '開啟素材庫' })
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(assetsToggle)
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('dialog', { name: '素材庫' })).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '關閉素材庫' }))
    expect(assetsToggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps property drafts mounted across inspector tabs and supports keyboard tab navigation', () => {
    act(() => useEditorStore.getState().selectObject('table'))
    render(<App />)
    const name = screen.getByRole('textbox', { name: '名稱' })
    fireEvent.change(name, { target: { value: 'Work in progress' } })
    fireEvent.click(screen.getByRole('tab', { name: '圖層' }))
    expect(screen.queryByRole('textbox', { name: '名稱' })).toBeNull()
    const layersTab = screen.getByRole('tab', { name: '圖層' })
    fireEvent.keyDown(layersTab, { key: 'Home' })
    expect(screen.getByRole('tab', { name: '物件' }).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: '物件' }))
    expect((screen.getByRole('textbox', { name: '名稱' }) as HTMLInputElement).value).toBe('Work in progress')
    expect(useEditorStore.getState().project.scenes[0].objects[0].name).toBe('Table')
  })

  it('traps property drawer focus using the active tab and excludes hidden property controls', () => {
    act(() => useEditorStore.getState().selectObject('table'))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '開啟圖層與屬性' }))
    const dialog = screen.getByRole('dialog', { name: '圖層與屬性' })
    const close = within(dialog).getByRole('button', { name: '關閉圖層與屬性' })
    fireEvent.click(within(dialog).getByRole('tab', { name: '圖層' }))
    close.focus()
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '刪除 Table' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' })
    expect(document.activeElement).toBe(close)
  })

  it('traps drawer focus, closes on Escape, and restores the opener', () => {
    const { container } = render(<App />)
    const assetsToggle = screen.getByRole('button', { name: '開啟素材庫' })

    assetsToggle.focus()
    fireEvent.click(assetsToggle)

    const dialog = screen.getByRole('dialog', { name: '素材庫' })
    const close = within(dialog).getByRole('button', { name: '關閉素材庫' })
    const lastAsset = within(dialog).getByRole('button', { name: '選取素材 table-asset' })
    const background = container.querySelector('.editor-background')
    expect(document.activeElement).toBe(close)
    expect(background?.getAttribute('aria-hidden')).toBe('true')
    expect(background?.hasAttribute('inert')).toBe(true)

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(lastAsset)
    fireEvent.keyDown(lastAsset, { key: 'Tab' })
    expect(document.activeElement).toBe(close)

    fireEvent.keyDown(close, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(assetsToggle)
    expect(background?.getAttribute('aria-hidden')).toBeNull()
    expect(background?.hasAttribute('inert')).toBe(false)
  })

  it('keeps heading IDs unique while a property drawer is open', () => {
    const { container } = render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '開啟圖層與屬性' }))

    const ids = Array.from(container.querySelectorAll('[id]'), ({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('closes the drawer and unlocks the editor when switching to desktop', () => {
    const media = controlledMatchMedia(true)
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: media.matchMedia })
    const { container } = render(<App />)
    const assetsToggle = screen.getByRole('button', { name: '開啟素材庫' })
    assetsToggle.focus()
    fireEvent.click(assetsToggle)
    const background = container.querySelector('.editor-background')

    act(() => media.setMatches(false))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(background?.getAttribute('aria-hidden')).toBeNull()
    expect(background?.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('main', { name: '地圖畫布' }))
  })
})
