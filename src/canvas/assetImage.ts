import { useEffect, useState } from 'react'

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

export function useAssetImage(src: string): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    let active = true
    setImage(null)
    void loadAssetImage(src).then((loaded) => {
      if (active) setImage(loaded)
    })
    return () => { active = false }
  }, [src])

  return image
}
