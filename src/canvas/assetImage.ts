import { useEffect, useState } from 'react'

const pendingAssetImages = new Map<string, Promise<HTMLImageElement | null>>()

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
  void loading.then(() => {
    if (pendingAssetImages.get(src) === loading) pendingAssetImages.delete(src)
  })
  return loading
}

export function useAssetImage(src: string): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    let active = true
    setImage(null)
    void loadSharedAssetImage(src).then((loaded) => {
      if (active) setImage(loaded)
    })
    return () => { active = false }
  }, [src])

  return image
}
