interface AssetLibraryProps {
  assetIds: readonly string[]
  activeAssetId: string | null
  onSelectAsset(assetId: string): void
  onAddAsset(): void
}

export function AssetLibrary({
  assetIds,
  activeAssetId,
  onSelectAsset,
  onAddAsset,
}: AssetLibraryProps) {
  const [category, setCategory] = useState<'all' | 'building' | 'furniture' | 'decor'>('all')
  const definitions = useMemo(
    () => assetIds.map(getAsset).filter((asset) => {
      if (category === 'all') return true
      if (category === 'building') return ['terrain', 'building'].includes(asset.category)
      if (category === 'decor') return ['decor', 'interaction', 'portal', 'spawn'].includes(asset.category)
      return asset.category === 'furniture'
    }),
    [assetIds, category],
  )

  return (
    <section className="panel-content">
      <h2>素材庫</h2>
      <div aria-label="素材分類" className="asset-filters" role="group">
        {([
          ['all', '全部'],
          ['building', '建築'],
          ['furniture', '家具'],
          ['decor', '裝飾'],
        ] as const).map(([id, label]) => (
          <button aria-pressed={category === id} key={id} onClick={() => setCategory(id)} type="button">
            {label}
          </button>
        ))}
      </div>
      {definitions.length === 0 ? (
        <p className="empty-state">目前沒有可用素材。</p>
      ) : (
        <div className="asset-grid">
          {definitions.map((asset) => (
            <button
              aria-label={`選取素材 ${asset.id}`}
              aria-pressed={activeAssetId === asset.id}
              className="asset-button"
              key={asset.id}
              onClick={() => onSelectAsset(asset.id)}
              type="button"
            >
              <span className="asset-preview"><img alt={asset.name} src={asset.src} /></span>
              <span>{asset.name}</span>
            </button>
          ))}
        </div>
      )}
      <button className="add-asset-button" disabled={!activeAssetId} onClick={onAddAsset} type="button">
        放置選取素材
      </button>
    </section>
  )
}
import { useMemo, useState } from 'react'

import { getAsset } from '../assets/manifest'
