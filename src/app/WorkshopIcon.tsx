type IconName = 'town' | 'tools' | 'assets' | 'object' | 'layers' | 'check' | 'undo' | 'redo' | 'import' | 'export' | 'close'

const paths: Record<IconName, string> = {
  town: 'M2 8h2V6h2V4h4V2h4v2h4v2h2v2h2v2h-2v12H4V10H2V8zm4 2v10h4v-6h4v6h4V10H6zm2-2h8V6H8v2z',
  tools: 'M14 2h6v2h-4v4h4V4h2v6h-2v2h-6l-8 8H2v-4l8-8V4h2V2h2zM4 16v2h2v-2H4z',
  assets: 'M2 3h8v8H2V3zm12 0h8v8h-8V3zM2 15h8v8H2v-8zm12 0h8v8h-8v-8z',
  object: 'M10 2h4v2h4v2h4v12h-4v2h-4v2h-4v-2H6v-2H2V6h4V4h4V2zM4 8v8h4v2h3v-8H8V8H4zm16 0h-4v2h-3v8h3v-2h4V8zM8 6v2h8V6H8z',
  layers: 'M10 2h4v2h4v2h4v4h-4v2h-4v2h-4v-2H6v-2H2V6h4V4h4V2zM2 14h4v2h4v2h4v-2h4v-2h4v4h-4v2h-4v2h-4v-2H6v-2H2v-4z',
  check: 'M18 4h4v4h-4v4h-4v4h-4v4H6v-4H2v-4h4v2h2v-2h4V8h4V4h2z',
  undo: 'M8 2h2v4h8v2h2v2h2v8h-2v2H8v-4h10v-6h-8v4H8v-2H6v-2H4V6h2V4h2V2z',
  redo: 'M14 2h2v2h2v2h2v4h-2v2h-2v2h-2v-4H6v6h10v4H4v-2H2v-8h2V8h2V6h8V2z',
  import: 'M10 2h4v8h4v2h-2v2h-2v2h-4v-2H8v-2H6v-2h4V2zM2 16h4v4h12v-4h4v8H2v-8z',
  export: 'M10 2h4v2h2v2h2v2h-4v8h-4V8H6V6h2V4h2V2zM2 16h4v4h12v-4h4v8H2v-8z',
  close: 'M4 2h2v2h2v2h2v2h4V6h2V4h2V2h4v4h-2v2h-2v2h-2v4h2v2h2v2h2v4h-4v-2h-2v-2h-2v-2h-4v2H8v2H6v2H2v-4h2v-2h2v-2h2v-4H6V8H4V6H2V2h2z',
}

export function WorkshopIcon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg aria-hidden="true" className={`workshop-icon ${className}`} viewBox="0 0 24 24"><path d={paths[name]} fill="currentColor" /></svg>
}
