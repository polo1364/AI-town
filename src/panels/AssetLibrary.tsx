import { useMemo, useState } from 'react'

import { getAsset } from '../assets/manifest'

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
      if (category === 'building') return ['terrain', 'building'].includes(asset.category) || asset.id.startsWith('town-') && asset.category === 'portal'
      if (category === 'decor') return ['decor', 'interaction', 'portal', 'spawn'].includes(asset.category)
      return asset.category === 'furniture'
    }),
    [assetIds, category],
  )
  const selectedAsset = activeAssetId ? getAsset(activeAssetId) : null

  return (
    <section className="panel-content asset-library">
      <div className="asset-library-heading"><div><span className="panel-eyebrow">COLLECTION</span><h2>素材收藏</h2></div><span className="collection-count">{assetIds.length}<small>款素材</small></span></div>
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
        <div className="asset-scroll"><div className="asset-grid">
          {definitions.map((asset) => (
            <button
              aria-label={`選取素材 ${asset.id}`}
              aria-pressed={activeAssetId === asset.id}
              className="asset-button"
              key={asset.id}
              onClick={() => onSelectAsset(asset.id)}
              type="button"
            >
              <span className="asset-preview"><img className={`render-${asset.rendering}`} alt={asset.name} src={asset.src} /></span>
              <span className="asset-name">{asset.name}</span>
              {activeAssetId === asset.id && <span aria-hidden="true" className="asset-selected-mark">✓</span>}
            </button>
          ))}
        </div></div>
      )}
      <div className="asset-placement"><p>{selectedAsset ? selectedAsset.category === 'terrain' ? '已選取地形，使用畫筆在地圖繪製。' : `準備放置 · ${selectedAsset.name}` : '挑一件喜歡的，放進小鎮。'}</p><button className="add-asset-button" disabled={!activeAssetId || selectedAsset?.category === 'terrain'} onClick={onAddAsset} type="button">
        <span aria-hidden="true">＋</span> 放置選取素材
      </button></div>
    </section>
  )
}
