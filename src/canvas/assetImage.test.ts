import { describe, expect, it, vi } from 'vitest'
import { loadAssetImage, loadSharedAssetImage } from './assetImage'

describe('asset images', () => {
  it('falls back when an asset image cannot load', async () => {
    const image = { onload: null, onerror: null, src: '' } as unknown as HTMLImageElement
    const loading = loadAssetImage('/missing.svg', () => image)
    image.onerror?.(new Event('error'))
    await expect(loading).resolves.toBeNull()
  })

  it('shares concurrent loads for the same asset source', async () => {
    const image = { onload: null, onerror: null, src: '' } as unknown as HTMLImageElement
    const createImage = vi.fn(() => image)
    const firstLoad = loadSharedAssetImage('/shared.png', createImage)
    const secondLoad = loadSharedAssetImage('/shared.png', createImage)
    expect(firstLoad).toBe(secondLoad)
    expect(createImage).toHaveBeenCalledTimes(1)
    image.onload?.(new Event('load'))
    await expect(firstLoad).resolves.toBe(image)
  })
})
