import type { ReactNode } from 'react'
import { render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

const rendered = vi.hoisted(() => ({ group: {} as Record<string, unknown>, image: {} as Record<string, unknown>, layer: {} as Record<string, unknown> }))

vi.mock('react-konva', () => ({
  Layer: ({ children, imageSmoothingEnabled, name }: { children: ReactNode; imageSmoothingEnabled: boolean; name: string }) => {
    rendered.layer = { imageSmoothingEnabled, name }
    return <div>{children}</div>
  },
  Group: (props: Record<string, unknown> & { children: ReactNode }) => {
    rendered.group = props
    return <div>{props.children}</div>
  },
  Image: (props: Record<string, unknown>) => {
    rendered.image = props
    return <span />
  },
  Rect: () => <span />,
  Text: () => <span />,
}))

vi.mock('./assetImage', () => ({ useAssetImage: vi.fn(() => ({})) }))

import { getAsset, getAssetSource } from '../assets/manifest'
import type { MapObject } from '../domain/mapProject'
import { useAssetImage } from './assetImage'
import { ObjectLayer } from './ObjectLayer'

const object = (assetId: string): MapObject => ({
  id: assetId,
  assetId,
  name: assetId,
  position: { x: 20, y: 20 },
  layerId: 'objects',
  visible: true,
  locked: false,
  collision: [],
  interaction: null,
  rotation: 90,
})

const renderObject = (assetId: string, onDragEnd = vi.fn()) => render(
  <ObjectLayer
    gridSize={24}
    objects={[object(assetId)]}
    onDragEnd={onDragEnd}
    onDragMove={vi.fn()}
    onDragStart={vi.fn()}
    onSelect={vi.fn()}
  />,
)

beforeEach(() => vi.clearAllMocks())

it('keeps the logical drag origin while rendering a directional image at its true proportions', () => {
  renderObject('cafe-sofa')

  expect(rendered.layer).toMatchObject({ imageSmoothingEnabled: false, name: 'objects' })
  expect(useAssetImage).toHaveBeenCalledWith(getAssetSource(getAsset('cafe-sofa'), 90))
  expect(rendered.group.x).toBe(12 * 12)
  expect(rendered.group.y).toBe(20 * 12)
  expect(rendered.image.width).toBe(getAsset('cafe-sofa').visualSizeByRotation?.[90]?.width)
  expect(rendered.image.height).toBe(8 * 12)
  expect(Number(rendered.image.x) + Number(rendered.image.width) / 2).toBeCloseTo(4 * 12, 8)
  expect(Number(rendered.image.y) + Number(rendered.image.height)).toBe(12 * 12)
  expect(rendered.image.rotation).toBeUndefined()
})

it('converts a dragged transformed group origin back to the unchanged anchor', () => {
  const onDragEnd = vi.fn()
  renderObject('cafe-sofa', onDragEnd)

  ;(rendered.group.onDragEnd as (event: unknown) => void)({
    target: { x: () => 12 * 12, y: () => 20 * 12 },
  })

  expect(onDragEnd).toHaveBeenCalledWith(expect.anything(), { x: 20, y: 20 })
})

it('uses the original source for a symmetric asset at 90 degrees', () => {
  renderObject('cafe-round-table')

  expect(useAssetImage).toHaveBeenCalledWith(getAsset('cafe-round-table').src)
})

it('routes smooth town objects into the smooth rendering layer', () => {
  render(<ObjectLayer rendering="smooth" gridSize={24} objects={[object('town-tree')]} onDragEnd={vi.fn()} onDragMove={vi.fn()} onDragStart={vi.fn()} onSelect={vi.fn()} />)
  expect(rendered.layer).toMatchObject({ imageSmoothingEnabled: true, name: 'objects-smooth' })
  expect(rendered.image.width).toBe(getAsset('town-tree').visualSizeByRotation?.[90]?.width)
})
