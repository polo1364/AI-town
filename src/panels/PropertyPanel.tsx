import { useEffect, useState } from 'react'

import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'
import type { CardinalRotation } from '../domain/mapProject'
import { getAsset } from '../assets/manifest'
import { WorkshopIcon } from '../app/WorkshopIcon'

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
  const objectName = object?.name
  const objectX = object?.position.x
  const objectY = object?.position.y
  const hasObject = object !== undefined
  const execute = useEditorStore((state) => state.execute)
  const [name, setName] = useState('')
  const [x, setX] = useState('')
  const [y, setY] = useState('')

  useEffect(() => {
    setName(objectName ?? '')
    setX(hasObject ? String(objectX) : '')
    setY(hasObject ? String(objectY) : '')
  }, [hasObject, objectName, objectX, objectY])

  if (!object || !selectedObjectId) {
    return (
      <section className="panel-section" aria-labelledby={headingId}>
        <h2 id={headingId}>物件屬性</h2>
        <div className="property-empty"><div className="empty-object-symbol"><WorkshopIcon name="object" /></div><strong>每件物品都有自己的位置</strong><p>在地圖上點選物件，<br />就能調整名稱、位置與方向。</p><span>也可以從「圖層」挑選</span></div>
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
    // 清空的欄位不是 0：Number('') 會變成 0，物件就被搬到地圖邊上。
    if (!x.trim() || !y.trim() || !Number.isInteger(next.x) || !Number.isInteger(next.y)) {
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
      <h2 id={headingId}>物件屬性</h2>
      <div className="selected-object-card"><img className={`render-${getAsset(object.assetId).rendering}`} alt="" src={getAsset(object.assetId).directionalSources?.[object.rotation] ?? getAsset(object.assetId).src} /><div><span>正在編輯</span><strong>{object.name}</strong><small>{object.locked ? '已鎖定' : '可自由佈置'}</small></div></div>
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
      <div className="property-divider"><span>物件資訊</span><small>唯讀</small></div>
      <dl className="property-summary">
        <div><dt>素材</dt><dd>{object.assetId}</dd></div>
        <div><dt>碰撞區</dt><dd>{object.collision.length} 個</dd></div>
        <div><dt>互動</dt><dd>{object.interaction?.action ?? '無'}</dd></div>
      </dl>
    </section>
  )
}
