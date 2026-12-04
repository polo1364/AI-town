import { LayerPanel } from '../panels/LayerPanel'
import { PropertyPanel } from '../panels/PropertyPanel'
import { ValidationPanel } from '../panels/ValidationPanel'
import type { ValidationIssue } from '../validation/projectValidation'
import { WorkshopIcon } from './WorkshopIcon'

export type InspectorTab = 'object' | 'layers' | 'validation'

export function InspectorTabs({ id, activeTab, onChange, issues }: {
  id: string
  activeTab: InspectorTab
  onChange(tab: InspectorTab): void
  issues: readonly ValidationIssue[]
}) {
  const tabs = [
    { value: 'object', label: '物件', icon: 'object' },
    { value: 'layers', label: '圖層', icon: 'layers' },
    { value: 'validation', label: '檢查', icon: 'check' },
  ] as const

  return <div className="inspector">
    <div className="panel-eyebrow">WORKBENCH <span>工作台</span></div>
    <div aria-label="工作台面板" className="inspector-tabs" role="tablist">
      {tabs.map((tab, index) => <button
        aria-controls={`${id}-${tab.value}-panel`}
        aria-label={tab.label}
        aria-selected={activeTab === tab.value}
        id={`${id}-${tab.value}-tab`}
        key={tab.value}
        onClick={() => onChange(tab.value)}
        onKeyDown={(event) => {
          const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
          if (!offset && event.key !== 'Home' && event.key !== 'End') return
          event.preventDefault()
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + offset + tabs.length) % tabs.length
          onChange(tabs[next].value)
          document.getElementById(`${id}-${tabs[next].value}-tab`)?.focus()
        }}
        role="tab"
        tabIndex={activeTab === tab.value ? 0 : -1}
        type="button"
      ><WorkshopIcon name={tab.icon} />{tab.label}{tab.value === 'validation' && issues.length > 0 && <span className="tab-count">{issues.length}</span>}</button>)}
    </div>
    <div aria-labelledby={`${id}-object-tab`} className="inspector-tab-content" hidden={activeTab !== 'object'} id={`${id}-object-panel`} role="tabpanel">
      <PropertyPanel headingId={`${id}-properties-heading`} />
    </div>
    <div aria-labelledby={`${id}-layers-tab`} className="inspector-tab-content" hidden={activeTab !== 'layers'} id={`${id}-layers-panel`} role="tabpanel">
      <LayerPanel headingId={`${id}-layers-heading`} />
    </div>
    <div aria-labelledby={`${id}-validation-tab`} className="inspector-tab-content" hidden={activeTab !== 'validation'} id={`${id}-validation-panel`} role="tabpanel">
      <ValidationPanel issues={issues} />
    </div>
    <div className="inspector-footnote"><span aria-hidden="true">✦</span> 每個細節，都讓小鎮更像你。</div>
  </div>
}
