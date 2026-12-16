import type Konva from 'konva'
import type { SceneCanvas } from 'konva/lib/Canvas'
import { memo } from 'react'
import { Shape } from 'react-konva'
import { frontOccluders, residentBox, seatedBox, type Occluder } from './occlusion'

/**
 * 緊跟在一位居民後面畫：把擋在他前面的樹、房子、攤位，只在他身體的範圍裡再畫一次。
 * 物件本身在不會每格重畫的靜態圖層，這裡只補畫被裁切的一小塊；居民由後往前排，站更前面的人會畫在補丁上面。
 * 正面坐著的人腳垂在座位前面：沙發前的茶几照樣補畫，蓋住他的腳，不會像把腳踩在桌上。
 * 背面坐、躺著、釣魚的姿勢（餐椅、床、棧橋）自己處理遮擋，不補。
 */
export const OcclusionPatch = memo(function OcclusionPatch({ residentId, occluders, height }: { residentId: string; occluders: readonly Occluder[]; height: number }) {
  return <Shape listening={false} perfectDrawEnabled={false} name="resident-occlusion" sceneFunc={(context, shape) => {
    const layer = shape.getLayer()
    const stage = shape.getStage()
    if (!layer || !stage || occluders.length === 0) return
    const resident = layer.findOne(`.resident-${residentId}`)
    if (!resident || !resident.isVisible()) return
    const posing = resident.getAttr('posing')
    if (posing && posing !== 'sit') return
    // 坐著的人自己坐的那張椅子不算擋在前面。
    const seat = posing ? resident.getAttr('poseSeat') : resident.getAttr('leisureSeat')
    const { box, footY } = seat ? seatedBox(resident.x(), resident.y(), height) : { box: residentBox(resident.x(), resident.y(), height), footY: resident.y() }
    const front = frontOccluders(occluders, box, footY).filter(({ id }) => id !== seat)
    if (front.length === 0) return
    // 正在畫的那張畫布（平常是螢幕上的圖層，匯出圖片時是另一張）。
    const canvas = context.canvas as SceneCanvas
    const ratio = canvas.getPixelRatio()
    const nodes = objectNodes(stage)
    for (const occluder of front) {
      let node = nodes.get(occluder.id)
      if (!node || !node.getStage()) {
        node = stage.findOne(`.town-object-${occluder.id}`)
        if (node) nodes.set(occluder.id, node)
      }
      if (!node || !node.isVisible()) continue
      context.save()
      context.beginPath()
      context.rect(box.x, box.y, box.width, box.height)
      context.clip()
      // 物件自己會套上舞台的縮放與位置：先回到畫布原本的座標（只留高解析度的倍率）。
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      node.drawScene(canvas)
      context.restore()
    }
  }} />
})

const nodeCache = new WeakMap<Konva.Stage, Map<string, Konva.Node>>()
function objectNodes(stage: Konva.Stage) {
  let nodes = nodeCache.get(stage)
  if (!nodes) { nodes = new Map(); nodeCache.set(stage, nodes) }
  return nodes
}
