import { useEditorStore } from '../editor/editorStore'
import type { ValidationIssue } from '../validation/projectValidation'

export function ValidationPanel({ issues }: { issues: readonly ValidationIssue[] }) {
  const setActiveScene = useEditorStore((state) => state.setActiveScene)
  const selectObject = useEditorStore((state) => state.selectObject)
  return (
    <section className="panel-section validation-panel">
      <h2>小鎮健檢</h2>
      <p className="validation-intro">檢查場景配置、素材與入口連結。點選項目即可定位。</p>
      {issues.length === 0 ? <div className="validation-success"><span aria-hidden="true">✓</span><strong>一切準備就緒</strong><p>目前沒有需要修正的項目。</p></div> : (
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
                <span>{issue.severity === 'error' ? '需要修正' : '提醒'}</span>
                {issue.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
