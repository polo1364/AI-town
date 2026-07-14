import { useEffect, useState } from 'react'

import { updateObject } from '../editor/commands'
import { useEditorStore } from '../editor/editorStore'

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

  useEffect(() => setName(object?.name ?? ''), [object?.id, object?.name])

  if (!object || !selectedObjectId) {
    return (
      <section className="panel-section" aria-labelledby={headingId}>
        <h2 id={headingId}>屬性</h2>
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

  return (
    <section className="panel-section" aria-labelledby={headingId}>
      <h2 id={headingId}>屬性</h2>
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
      <dl className="property-summary">
        <div><dt>素材</dt><dd>{object.assetId}</dd></div>
        <div><dt>位置</dt><dd>{object.position.x}, {object.position.y}</dd></div>
      </dl>
    </section>
  )
}
