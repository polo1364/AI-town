import '@testing-library/jest-dom/vitest'

const canvasContext = new Proxy({
  canvas: document.createElement('canvas'),
  measureText: () => ({ width: 0 }),
  createImageData: () => ({ data: new Uint8ClampedArray(), width: 0, height: 0 }),
  getImageData: () => ({ data: new Uint8ClampedArray(), width: 0, height: 0 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  createPattern: () => null,
}, {
  get(target, property) {
    if (property in target) return target[property as keyof typeof target]
    return () => undefined
  },
}) as unknown as CanvasRenderingContext2D

HTMLCanvasElement.prototype.getContext = (() => canvasContext) as typeof HTMLCanvasElement.prototype.getContext
