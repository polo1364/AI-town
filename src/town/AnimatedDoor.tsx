import Konva from 'konva'
import { useEffect, useMemo, useRef } from 'react'
import { Group, Image as KonvaImage, Rect } from 'react-konva'
import { useAssetImage } from '../canvas/assetImage'
import { doorAperture, easeDoor, stepDoorProgress, type PixelRect } from './ambientMotion'

const apertureCache = new WeakMap<HTMLImageElement, WeakMap<HTMLImageElement, PixelRect | null>>()

/** 兩張圖逐像素比對，找出門扇的範圍；同一組圖只算一次。 */
function apertureOf(closed: HTMLImageElement, opened: HTMLImageElement): PixelRect | null {
  const cached = apertureCache.get(closed)?.get(opened)
  if (cached !== undefined) return cached
  let result: PixelRect | null = null
  const width = closed.naturalWidth
  const height = closed.naturalHeight
  if (width > 0 && width === opened.naturalWidth && height === opened.naturalHeight) {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (context) {
        context.drawImage(closed, 0, 0)
        const closedPixels = context.getImageData(0, 0, width, height).data
        context.clearRect(0, 0, width, height)
        context.drawImage(opened, 0, 0)
        result = doorAperture(closedPixels, context.getImageData(0, 0, width, height).data, width, height)
      }
    } catch {
      result = null
    }
  }
  const byOpen = apertureCache.get(closed) ?? new WeakMap()
  byOpen.set(opened, result)
  apertureCache.set(closed, byOpen)
  return result
}

/** 開門後至少保持這麼久，居民一走過去門才慢慢關上，不會一閃即逝。 */
const HOLD_OPEN_MS = 900

/**
 * 會開關的門：底圖是開門圖，門扇區域上疊關門圖的門扇。
 * slide＝電梯門從中間往兩側滑開；swing＝住戶大門往左側鉸鍊轉開。
 * 還沒有開門圖（或兩張構圖不同）時，退回直接換圖。
 */
export function AnimatedDoor({ closedSrc, openSrc, hasOpenArt, x, y, width, height, open, mode }: {
  closedSrc: string; openSrc: string; hasOpenArt: boolean
  x: number; y: number; width: number; height: number
  open: boolean; mode: 'slide' | 'swing'
}) {
  const closed = useAssetImage(closedSrc)
  const opened = useAssetImage(openSrc)
  const aperture = useMemo(() => closed && opened && hasOpenArt ? apertureOf(closed, opened) : null, [closed, opened, hasOpenArt])
  const groupRef = useRef<Konva.Group>(null)
  const leftRef = useRef<Konva.Image>(null)
  const rightRef = useRef<Konva.Image>(null)
  const shadeRef = useRef<Konva.Rect>(null)
  const progress = useRef(open ? 1 : 0)

  const scaleX = closed ? width / closed.naturalWidth : 1
  const scaleY = closed ? height / closed.naturalHeight : 1
  const boxX = aperture ? x + aperture.x * scaleX : 0
  const boxY = aperture ? y + aperture.y * scaleY : 0
  const boxWidth = aperture ? aperture.width * scaleX : 0
  const boxHeight = aperture ? aperture.height * scaleY : 0
  const box = aperture ? { x: boxX, y: boxY, width: boxWidth, height: boxHeight } : null

  useEffect(() => {
    const group = groupRef.current
    if (!group || !boxWidth) return
    const box = { x: boxX, y: boxY, width: boxWidth, height: boxHeight }
    const releasedAt = performance.now()
    const paint = () => {
      const eased = easeDoor(progress.current)
      group.setAttr('doorProgress', progress.current)
      if (mode === 'slide') {
        leftRef.current?.x(box.x - eased * box.width / 2)
        rightRef.current?.x(box.x + box.width / 2 + eased * box.width / 2)
      } else {
        // 門扇往左側鉸鍊轉：寬度變窄、稍微變暗，最後淡出換成開門圖。
        const panelWidth = box.width * Math.max(0.12, 1 - eased)
        leftRef.current?.width(panelWidth)
        leftRef.current?.opacity(eased > 0.85 ? (1 - eased) / 0.15 : 1)
        shadeRef.current?.setAttrs({ width: panelWidth, opacity: eased * 0.3 * (eased > 0.85 ? (1 - eased) / 0.15 : 1) })
      }
    }
    paint()
    let last = performance.now()
    const animation = new Konva.Animation(() => {
      const now = performance.now()
      const holding = !open && now - releasedAt < HOLD_OPEN_MS && progress.current > 0
      const target = open || holding
      const next = stepDoorProgress(progress.current, target, now - last)
      last = now
      if (next === progress.current) {
        if (!holding) animation.stop()
        return false
      }
      progress.current = next
      paint()
    }, group.getLayer())
    animation.start()
    return () => { animation.stop() }
  }, [open, mode, boxX, boxY, boxWidth, boxHeight])

  if (!box || !closed || !opened || !aperture) {
    const image = open && hasOpenArt ? opened ?? closed : closed
    return image ? <KonvaImage image={image} x={x} y={y} width={width} height={height} /> : null
  }
  const eased = easeDoor(progress.current)
  const crop = (part: 'left' | 'right' | 'all') => ({
    x: aperture.x + (part === 'right' ? aperture.width / 2 : 0), y: aperture.y,
    width: part === 'all' ? aperture.width : aperture.width / 2, height: aperture.height,
  })
  return <Group ref={groupRef} name={`animated-door ${mode}`}>
    <KonvaImage image={opened} x={x} y={y} width={width} height={height} />
    <Group clipX={box.x} clipY={box.y} clipWidth={box.width} clipHeight={box.height}>
      {mode === 'slide' ? <>
        <KonvaImage ref={leftRef} image={closed} crop={crop('left')} x={box.x - eased * box.width / 2} y={box.y} width={box.width / 2} height={box.height} />
        <KonvaImage ref={rightRef} image={closed} crop={crop('right')} x={box.x + box.width / 2 + eased * box.width / 2} y={box.y} width={box.width / 2} height={box.height} />
      </> : <>
        <KonvaImage ref={leftRef} image={closed} crop={crop('all')} x={box.x} y={box.y} width={box.width * Math.max(0.12, 1 - eased)} height={box.height} />
        <Rect ref={shadeRef} x={box.x} y={box.y} width={box.width * Math.max(0.12, 1 - eased)} height={box.height} fill="#2b1d12" opacity={eased * 0.3} listening={false} />
      </>}
    </Group>
  </Group>
}
