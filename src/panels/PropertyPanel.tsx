import { useEffect, useState } from 'react'

import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import type { CardinalRotation } from '../domain/mapProject'

const ROTATIONS: { value: CardinalRotation; label: string }[] = [
  { value: 0, label: '上 0°' },
  { value: 90, label: '右 90°' },
  { value: 180, label: '下 180°' },
  { value: 270, label: '左 270°' },
]

interface PropertyPanelProps {
  headingId?: string
}

export function PropertyPanel({ headingId = 'properties-heading' }: PropertyPanelProps) {
  const activeSceneId = useEditorStore((state) => state.activeSceneId)
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId)
  const object = useEditorStore((state) =>
    state.project.scenes
      .find(({ id }) => id === state.activeSceneId)
      ?.objects.find(({ id }) => id === state.selectedObjectId),
  )
  const execute = useEditorStore((state) => state.execute)
  const [name, setName] = useState('')
  const [x, setX] = useState('')
  const [y, setY] = useState('')

  useEffect(() => {
    setName(object?.name ?? '')
    setX(object ? String(object.position.x) : '')
    setY(object ? String(object.position.y) : '')
  }, [object?.id, object?.name, object?.position.x, object?.position.y])

  if (!object || !selectedObjectId) {
    return (
      <section className="panel-section" aria-labelledby={headingId}>
        <h2 id={headingId}>屬性面板</h2>
        <p className="empty-state">請先選取一個物件。</p>
      </section>
    )
  }

  const commitName = () => {
    const nextName = name.trim()
    if (!nextName || nextName === object.name) {
      setName(object.name)
      return
    }
    execute(updateObject(
      activeSceneId,
      selectedObjectId,
      { name: object.name },
      { name: nextName },
    ))
  }

  const commitPosition = () => {
    const next = { x: Number(x), y: Number(y) }
    if (!Number.isInteger(next.x) || !Number.isInteger(next.y)) {
      setX(String(object.position.x))
      setY(String(object.position.y))
      return
    }
    if (next.x === object.position.x && next.y === object.position.y) return
    execute(updateObject(
      activeSceneId,
      selectedObjectId,
      { position: object.position },
      { position: next },
    ))
  }

  return (
    <section className="panel-section" aria-labelledby={headingId}>
      <h2 id={headingId}>屬性面板</h2>
      <label className="field">
        <span>名稱</span>
        <input
          aria-label="名稱"
          onBlur={commitName}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          value={name}
        />
      </label>
      <div className="field-row">
        <label className="field">
          <span>X</span>
          <input aria-label="X 座標" inputMode="numeric" onBlur={commitPosition} onChange={(event) => setX(event.target.value)} value={x} />
        </label>
        <label className="field">
          <span>Y</span>
          <input aria-label="Y 座標" inputMode="numeric" onBlur={commitPosition} onChange={(event) => setY(event.target.value)} value={y} />
        </label>
      </div>
      <div aria-label="方向" className="rotation-control" role="group">
        {ROTATIONS.map(({ value, label }) => (
          <button
            aria-pressed={object.rotation === value}
            disabled={object.locked}
            key={value}
            onClick={() => execute(updateObject(
              activeSceneId,
              object.id,
              { rotation: object.rotation },
              { rotation: value },
            ))}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <dl className="property-summary">
        <div><dt>素材</dt><dd>{object.assetId}</dd></div>
        <div><dt>碰撞區</dt><dd>{object.collision.length}</dd></div>
        <div><dt>互動</dt><dd>{object.interaction?.action ?? '無'}</dd></div>
      </dl>
    </section>
  )
}
