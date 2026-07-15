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
  return (
    <section className="panel-content">
      <h2>素材庫</h2>
      {assetIds.length === 0 ? (
        <p className="empty-state">目前沒有可用素材。</p>
      ) : (
        <div className="asset-grid">
          {assetIds.map((assetId) => (
            <button
              aria-label={`選取素材 ${assetId}`}
              aria-pressed={activeAssetId === assetId}
              className="asset-button"
              key={assetId}
              onClick={() => onSelectAsset(assetId)}
              type="button"
            >
              <span aria-hidden="true" className="asset-preview">◇</span>
              <span>{assetId}</span>
            </button>
          ))}
        </div>
      )}
      <button className="add-asset-button" disabled={!activeAssetId} onClick={onAddAsset} type="button">
        Add selected asset
      </button>
    </section>
  )
}
