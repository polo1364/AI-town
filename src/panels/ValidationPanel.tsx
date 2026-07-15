import { useEditorStore } from '../editor/editorStore'
import type { ValidationIssue } from '../validation/projectValidation'

export function ValidationPanel({ issues }: { issues: readonly ValidationIssue[] }) {
  const setActiveScene = useEditorStore((state) => state.setActiveScene)
  const selectObject = useEditorStore((state) => state.selectObject)
  return (
    <section className="panel-section validation-panel">
      <h2>Validation</h2>
      {issues.length === 0 ? <p className="empty-state">No issues.</p> : (
        <ul className="validation-list">
          {issues.map((issue, index) => (
            <li key={`${issue.sceneId}:${issue.objectId ?? ''}:${issue.code}:${index}`}>
              <button
                className={`validation-issue validation-${issue.severity}`}
                onClick={() => {
                  setActiveScene(issue.sceneId)
                  selectObject(issue.objectId ?? null)
                }}
                type="button"
              >
                <span>{issue.severity}</span>
                {issue.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
