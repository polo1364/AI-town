import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { createEmptyProject } from '../domain/mapProject'
import { useEditorStore } from '../editor/editorStore'
import { ValidationPanel } from './ValidationPanel'

describe('ValidationPanel', () => {
  beforeEach(() => {
    const project = createEmptyProject('Test')
    project.scenes[1].objects.push({
      id: 'table-1', assetId: 'table', name: 'Table', position: { x: 0, y: 0 },
      layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
    })
    useEditorStore.getState().loadProject(project)
  })

  it('opens the scene and selects the object referenced by an issue', () => {
    render(<ValidationPanel issues={[{
      severity: 'warning', code: 'ASSET_MISSING', message: 'Missing asset', sceneId: 'indoor', objectId: 'table-1',
    }]} />)
    fireEvent.click(screen.getByRole('button', { name: /Missing asset/ }))
    expect(useEditorStore.getState()).toMatchObject({ activeSceneId: 'indoor', selectedObjectId: 'table-1' })
  })
})
