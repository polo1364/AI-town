import { addObject, deleteObject, updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import { createSessionIdAllocator } from '../editor/sessionIds'
import { getAsset, getAssetSource } from '../assets/manifest'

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
      <div className="section-heading"><h2 id={headingId}>場景物件</h2><span>{scene.objects.length} 件</span></div>
      {scene.objects.length === 0 ? (
        <p className="empty-state">目前場景沒有物件。</p>
      ) : (
        <ul className="layer-list">
          {scene.objects.map((object, objectIndex) => (
            <li className={`layer-row${selectedObjectId === object.id ? ' is-selected' : ''}`} key={object.id}>
              <button
                aria-label={`選取物件 ${object.name}`}
                aria-pressed={selectedObjectId === object.id}
                className="layer-name"
                onClick={() => selectObject(object.id)}
                type="button"
              >
                <img className={`render-${getAsset(object.assetId).rendering}`} alt="" src={getAssetSource(getAsset(object.assetId), object.rotation)} /><span>{object.name}<small>{object.locked ? '已鎖定' : object.visible ? '顯示中' : '已隱藏'}</small></span>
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
                <span aria-hidden="true">{object.visible ? '◉' : '○'}</span><small>{object.visible ? '隱藏' : '顯示'}</small>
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
                <span aria-hidden="true">{object.locked ? '▣' : '□'}</span><small>{object.locked ? '解鎖' : '鎖定'}</small>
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
                <span aria-hidden="true">⧉</span><small>複製</small>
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
                <span aria-hidden="true">×</span><small>刪除</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
