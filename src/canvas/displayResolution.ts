import Konva from 'konva'

/** Keep text and fractional map zooms sharp, with a bounded backing-store cost. */
export function installDisplayResolution(): () => void {
  const update = () => {
    const ratio = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
    if (Konva.pixelRatio === ratio) return
    Konva.pixelRatio = ratio
    for (const stage of Konva.stages) {
      stage.bufferCanvas.setPixelRatio(ratio)
      for (const layer of stage.getLayers()) layer.getCanvas().setPixelRatio(ratio)
      stage.batchDraw()
    }
  }
  update()
  // Moving between monitors or changing browser zoom can change devicePixelRatio.
  window.addEventListener('resize', update)
  return () => window.removeEventListener('resize', update)
}
