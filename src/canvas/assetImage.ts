import { useEffect, useState } from 'react'

const pendingAssetImages = new Map<string, Promise<HTMLImageElement | null>>()
// 載入完成的圖留著：換場景、回到小鎮時同一張圖可以同步取用，不會先空一幀再補上。
const loadedAssetImages = new Map<string, HTMLImageElement>()

export interface AssetImageState {
  image: HTMLImageElement | null
  /** 已經試過而且載入失敗（還在載入中時是 false）。 */
  failed: boolean
}

export function loadAssetImage(
  src: string,
  createImage: () => HTMLImageElement = () => new window.Image(),
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = createImage()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

export function loadSharedAssetImage(
  src: string,
  createImage?: () => HTMLImageElement,
): Promise<HTMLImageElement | null> {
  const pending = pendingAssetImages.get(src)
  if (pending) return pending

  const loading = loadAssetImage(src, createImage)
  pendingAssetImages.set(src, loading)
  void loading.then((image) => {
    if (pendingAssetImages.get(src) === loading) pendingAssetImages.delete(src)
    // 只有預設的瀏覽器圖片才進快取；測試注入的假圖不留。
    if (image && !createImage) loadedAssetImages.set(src, image)
  })
  return loading
}

export function useAssetImageState(src: string): AssetImageState {
  const [state, setState] = useState<AssetImageState & { src: string }>(() => ({ src, image: loadedAssetImages.get(src) ?? null, failed: false }))

  useEffect(() => {
    const cached = loadedAssetImages.get(src)
    if (cached) {
      setState((current) => current.src === src && current.image === cached ? current : { src, image: cached, failed: false })
      return
    }
    let active = true
    setState((current) => current.src === src && !current.image && !current.failed ? current : { src, image: null, failed: false })
    void loadSharedAssetImage(src).then((loaded) => {
      if (active) setState({ src, image: loaded, failed: !loaded })
    })
    return () => { active = false }
  }, [src])

  // src 剛換、effect 還沒跑的那一次 render：不沿用上一張圖，改查快取。
  if (state.src !== src) return { image: loadedAssetImages.get(src) ?? null, failed: false }
  return state
}

export function useAssetImage(src: string): HTMLImageElement | null {
  return useAssetImageState(src).image
}
