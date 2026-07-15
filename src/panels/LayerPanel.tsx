import { addObject, deleteObject, updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import { createSessionIdAllocator } from '../editor/sessionIds'

interface LayerPanelProps {
  headingId?: string
}

export function LayerPanel({ headingId = 'layers-heading' }: LayerPanelProps) {
  const activeSceneId = useEditorStore((state) => state.activeSceneId)
  const scene = useEditorStore((state) =>
    state.project.scenes.find(({ id }) => id === state.activeSceneId),
  )
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId)
  const selectObject = useEditorStore((state) => state.selectObject)
  const execute = useEditorStore((state) => state.execute)

  if (!scene) return <p className="empty-state">找不到目前場景。</p>

  return (
    <section className="panel-section" aria-labelledby={headingId}>
      <h2 id={headingId}>圖層列表</h2>
      {scene.objects.length === 0 ? (
        <p className="empty-state">目前場景沒有物件。</p>
      ) : (
        <ul className="layer-list">
          {scene.objects.map((object, objectIndex) => (
            <li className="layer-row" key={object.id}>
              <button
                aria-label={`選取物件 ${object.name}`}
                aria-pressed={selectedObjectId === object.id}
                className="layer-name"
                onClick={() => selectObject(object.id)}
                type="button"
              >
                {object.name}
              </button>
              <button
                aria-label={`${object.visible ? '隱藏' : '顯示'} ${object.name}`}
                className="icon-button"
                onClick={() => execute(updateObject(
                  activeSceneId,
                  object.id,
                  { visible: object.visible },
                  { visible: !object.visible },
                ))}
                type="button"
              >
                {object.visible ? '◉' : '○'}
              </button>
              <button
                aria-label={`${object.locked ? '解鎖' : '鎖定'} ${object.name}`}
                className="icon-button"
                onClick={() => execute(updateObject(
                  activeSceneId,
                  object.id,
                  { locked: object.locked },
                  { locked: !object.locked },
                ))}
                type="button"
              >
                {object.locked ? '鎖' : '開'}
              </button>
              <button
                aria-label={`複製 ${object.name}`}
                className="icon-button layer-secondary-action"
                onClick={() => {
                  const ids = createSessionIdAllocator(scene.objects.map(({ id }) => id))
                  execute(addObject(activeSceneId, {
                    ...object,
                    id: ids.next(`${object.id}-copy`),
                    name: `${object.name} 複製`,
                    position: { x: object.position.x + 2, y: object.position.y + 2 },
                    locked: false,
                  }))
                }}
                type="button"
              >
                ⧉
              </button>
              <button
                aria-label={`刪除 ${object.name}`}
                className="icon-button layer-secondary-action layer-delete"
                disabled={object.assetId === 'cafe-room-shell'}
                onClick={() => {
                  execute(deleteObject(activeSceneId, object, objectIndex))
                  if (selectedObjectId === object.id) selectObject(null)
                }}
                type="button"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
