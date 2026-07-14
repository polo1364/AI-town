import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'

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
      <h2 id={headingId}>圖層</h2>
      {scene.objects.length === 0 ? (
        <p className="empty-state">目前場景沒有物件。</p>
      ) : (
        <ul className="layer-list">
          {scene.objects.map((object) => (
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
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
