import Konva from 'konva'
import { memo, useEffect, useMemo, useRef } from 'react'
import { Circle, Group, Image as KonvaImage, Line, Rect, Text } from 'react-konva'
import { getTownSprite } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import type { WalkGrid } from '../preview/navigation'
import { activeSpeech } from '../simulation/interactions'
import { aiDialogue } from './aiDialogue'
import { AI_TAG_COLORS, AI_TAGS } from './personas'
import type { AiProvider } from '../../server/aiPricing.ts'
import type { ResidentState } from '../simulation/townSimulation'
import { LAKE } from '../domain/townProject'
import { advanceResidentPose, crowdOffset, isRowingAction, rowingSpot, HALF_GRID_STEPS_PER_MINUTE, IDLE_WALK_FRAME, idleFrameCrop, sampleResidentMotion, walkFrameCrop, type ResidentMotionClock, type ResidentPose } from './residentMotion'

const walkAtlases = import.meta.glob('../assets/town-walk/npc-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const idleAtlases = import.meta.glob('../assets/town-walk/idle-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/** 划船時露出來的上半身比例。 */
const ROWING_BODY = 0.6

type ResidentMotionSnapshot = { residents: ReadonlyMap<string, ResidentState>; clock: ResidentMotionClock }


function ResidentSpriteView({ resident, grid, poseCache, motionSnapshot, indoor, selected, scale, onSelect, ai }: {
  resident: ResidentState; grid: WalkGrid; indoor: boolean
  poseCache: Map<string, ResidentPose>
  motionSnapshot: { current: ResidentMotionSnapshot }
  selected: boolean; scale: number; onSelect(id: string): void
  /** 這位居民由哪一家 AI 思考：頭上標 [C] 或 [D]。 */
  ai?: AiProvider
}) {
  const atlasSource = walkAtlases[`../assets/town-walk/${resident.spriteId}.png`]
  const idleSource = idleAtlases[`../assets/town-walk/idle-${resident.id}.png`]
  const image = useAssetImage(atlasSource ?? getTownSprite(resident.spriteId))
  const idleImage = useAssetImage(idleSource ?? getTownSprite(resident.spriteId))
  const groupRef = useRef<Konva.Group>(null)
  const spriteRef = useRef<Konva.Image>(null)
  const boatRef = useRef<Konva.Image>(null)
  const boatImage = useAssetImage(getTownSprite('town-rowboat'))
  const bubbleRef = useRef<Konva.Group>(null)
  const bubbleBoxRef = useRef<Konva.Rect>(null)
  const bubbleTailRef = useRef<Konva.Line>(null)
  const bubbleTextRef = useRef<Konva.Text>(null)
  const poseRef = useRef<ResidentPose | null>(poseCache.get(resident.id) ?? null)
  const crowdRef = useRef(0)
  // 划船的時鐘：小鎮暫停時船也停下來，加速時划得比較快。
  const rowClock = useRef({ ms: 0, at: 0 })
  const initialFacing = useRef(resident.facing)
  const initialCrop = useMemo(() => image && atlasSource ? walkFrameCrop(initialFacing.current, 1, image.width, image.height) : undefined, [image, atlasSource])
  const initialPosition = useRef({ x: resident.position.x * 12 + 6, y: resident.position.y * 12 + 12 })
  const height = indoor ? 72 : 36
  const width = height * 2 / 3
  const bubbleFontSize = Math.max(11, 10.5 / scale)
  // 選取時頭上已有名牌，泡泡往上疊，避免互相遮住。
  const bubbleLift = selected ? Math.max(12, 11 / scale) + 14 / scale : 6 / scale

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    const paint = () => {
      const currentResident = motionSnapshot.current.residents.get(resident.id) ?? resident
      const currentClock = motionSnapshot.current.clock
      // AI 台詞優先；沒有 AI 對話時（undefined）才用模擬的內建台詞。
      const aiSpeech = aiDialogue.speechFor(currentResident.id)
      const bubbleChanged = updateBubble(aiSpeech !== undefined ? aiSpeech : activeSpeech(currentResident.speech, currentClock.timeMinutes))
      const now = performance.now()
      const sample = sampleResidentMotion(currentResident, currentClock, now, grid)
      // 走一個半格要幾秒：平滑追隨的快慢跟著小鎮速度走。
      const stepSeconds = 1 / Math.max(0.01, HALF_GRID_STEPS_PER_MINUTE * currentClock.minutesPerSecond * currentClock.speed)
      const pose = advanceResidentPose(poseRef.current, sample, currentResident.sceneId, currentClock.running, width, { now, stepSeconds })
      const previous = poseRef.current
      poseRef.current = pose
      poseCache.set(currentResident.id, pose)
      // 在鏡湖划船：人坐在船上，繞著湖慢慢划。
      const rowing = !indoor && !pose.walking && !currentResident.path.length && isRowingAction(currentResident.currentAction)
      const stoppedRowing = !rowing && Boolean(group.getAttr('rowing'))
      if (rowing || stoppedRowing) {
        group.setAttr('rowing', rowing)
        boatRef.current?.visible(rowing)
        // 坐在船艙裡只看得到上半身。
        spriteRef.current?.y(rowing ? -height * 0.42 : -height)
        spriteRef.current?.height(rowing ? height * ROWING_BODY : height)
      }
      if (rowing) {
        const clock = rowClock.current
        if (clock.at && currentClock.running) clock.ms += Math.min(250, now - clock.at) * Math.max(1, currentClock.speed)
        clock.at = now
        const spot = rowingSpot(currentResident.id, clock.ms, LAKE)
        group.position({ x: spot.x, y: spot.y })
        boatRef.current?.scaleX(spot.facing === 'left' ? -1 : 1)
        const crop = idleImage && idleSource ? idleFrameCrop(spot.facing, idleImage.width, idleImage.height)
          : image && atlasSource ? walkFrameCrop(spot.facing, IDLE_WALK_FRAME, image.width, image.height) : null
        if (crop) {
          spriteRef.current?.image(idleImage && idleSource ? idleImage : image)
          spriteRef.current?.crop({ ...crop, height: crop.height * ROWING_BODY })
        }
        group.setAttrs({ residentId: currentResident.id, motionSceneId: pose.sceneId, motionPose: 'rowing', motionWalking: false })
        return true
      }
      // 和別人站在同一格時往旁邊挪一點（慢慢滑過去，不會突然跳）。
      const crowdTarget = crowdOffset(currentResident.id, pose, poseCache, (id) => motionSnapshot.current.residents.has(id), width * 0.8)
      const crowdBefore = crowdRef.current
      // 暫停時畫面整個停住，連挪位置也等繼續後再滑；剛畫出來時直接站到挪好的位置。
      if (!previous) crowdRef.current = crowdTarget
      else if (currentClock.running) crowdRef.current = Math.abs(crowdTarget - crowdBefore) < 0.3 ? crowdTarget : crowdBefore + (crowdTarget - crowdBefore) * 0.18
      if (previous && crowdRef.current === crowdBefore && !stoppedRowing && previous.position.x === pose.position.x && previous.position.y === pose.position.y
        && previous.frame === pose.frame && previous.facing === pose.facing && previous.walking === pose.walking
        && group.getAttr('motionPaused') === !currentClock.running
        && group.getAttr('motionAtlasReady') === Boolean(image && atlasSource)
        && group.getAttr('motionIdleReady') === Boolean(idleImage && idleSource)) return bubbleChanged
      group.position({ x: pose.position.x * 12 + 6 + crowdRef.current, y: pose.position.y * 12 + 12 })
      group.setAttrs({
        residentId: currentResident.id, motionSceneId: pose.sceneId,
        motionFacing: pose.facing, motionFrame: pose.frame,
        motionWalking: pose.walking && currentClock.running, motionPaused: !currentClock.running,
        motionDistance: pose.distance, motionAtlasReady: Boolean(image && atlasSource),
        motionIdleReady: Boolean(idleImage && idleSource), motionPose: pose.walking ? 'walk' : 'idle',
      })
      if (!pose.walking && idleImage && idleSource) {
        spriteRef.current?.image(idleImage)
        spriteRef.current?.crop(idleFrameCrop(pose.facing, idleImage.width, idleImage.height))
      } else if (image) {
        spriteRef.current?.image(image)
        if (atlasSource) spriteRef.current?.crop(walkFrameCrop(pose.facing, pose.frame, image.width, image.height))
      }
      return true
    }
    // 對話泡泡跟著居民移動；文字只在模擬時間進入或離開一句話的時段時才重排。
    function updateBubble(text: string | null) {
      const bubble = bubbleRef.current
      const box = bubbleBoxRef.current
      const tail = bubbleTailRef.current
      const label = bubbleTextRef.current
      if (!bubble || !box || !tail || !label) return false
      if (bubble.getAttr('speechText') === text) return false
      bubble.setAttr('speechText', text)
      bubble.visible(Boolean(text))
      group?.setAttr('speechText', text)
      if (!text) return true
      label.width(undefined as unknown as number)
      label.text(text)
      const padding = bubbleFontSize * 0.55
      const maxTextWidth = bubbleFontSize * 11
      if (label.width() > maxTextWidth) { label.width(maxTextWidth); label.wrap('char') } else label.wrap('none')
      const boxWidth = label.width() + padding * 2
      const boxHeight = label.height() + padding * 1.6
      const bottom = -height - bubbleLift
      box.setAttrs({ x: -boxWidth / 2, y: bottom - boxHeight, width: boxWidth, height: boxHeight })
      label.setAttrs({ x: -boxWidth / 2 + padding, y: bottom - boxHeight + padding * 0.8 })
      const tailSize = bubbleFontSize * 0.45
      tail.points([-tailSize, bottom - tailSize, 0, bottom + tailSize, tailSize, bottom - tailSize])
      return true
    }
    // 縮放或選取改變時重新排版泡泡。
    bubbleRef.current?.setAttr('speechText', '__reset__')
    paint()
    // Only these six small sprites update each display frame. The map and React
    // tree retain the normal simulation sampling rate, with no per-frame state.
    const animation = new Konva.Animation(paint, group.getLayer())
    animation.start()
    return () => { animation.stop() }
  }, [image, atlasSource, idleImage, idleSource, width, height, indoor, poseCache, motionSnapshot, grid, resident, bubbleFontSize, bubbleLift])

  const hit = Math.max(width, 44 / scale)
  const labelFontSize = Math.max(12, 11 / scale)
  const labelText = ai ? `${resident.name} ${AI_TAGS[ai]}` : resident.name
  const labelWidth = Math.max(76, labelFontSize * (labelText.length + 1))
  const tagFontSize = Math.max(9, 8.5 / scale)
  const tagWidth = tagFontSize * 2.1
  const tagHeight = tagFontSize * 1.3
  const labelHeight = labelFontSize + 8 / scale
  return <Group name={`resident-${resident.id}`} ref={groupRef} {...initialPosition.current} onClick={() => onSelect(resident.id)} onTap={() => onSelect(resident.id)}>
    <Circle radius={height * 0.2} scaleY={0.3} fill="#4d593a" opacity={0.2} listening={false} />
    {selected && <Circle radius={height * 0.28} scaleY={0.35} stroke="#fff1b8" strokeWidth={3} listening={false} />}
    <Rect x={-hit / 2} y={-Math.max(height, hit)} width={hit} height={Math.max(height, hit)} fill="#ffffff" opacity={0.001} />
    {boatImage && <KonvaImage ref={boatRef} visible={false} x={0} y={-height * 0.45} offsetX={width * 0.85} width={width * 1.7} height={width * 1.7 * boatImage.height / boatImage.width} image={boatImage} listening={false} name="resident-boat" />}
    {image && <KonvaImage ref={spriteRef} x={-width / 2} y={-height} width={width} height={height} image={image} crop={initialCrop} listening={false} />}
    {ai && !selected && <Group x={width * 0.12} y={-height - tagHeight * 0.35} listening={false} name="resident-ai-tag" aiTag={AI_TAGS[ai]}>
      <Rect width={tagWidth} height={tagHeight} cornerRadius={tagHeight * 0.3} fill={AI_TAG_COLORS[ai]} stroke="#fffaf0" strokeWidth={1 / scale} />
      <Text width={tagWidth} height={tagHeight} text={AI_TAGS[ai]} align="center" verticalAlign="middle" fill="#ffffff" fontStyle="bold" fontSize={tagFontSize} fontFamily="ui-monospace, Consolas, monospace" />
    </Group>}
    <Group ref={bubbleRef} visible={false} listening={false} name="resident-speech">
      <Line ref={bubbleTailRef} closed fill="#fffdf4" stroke="#b9a678" strokeWidth={1 / scale} lineJoin="round" />
      <Rect ref={bubbleBoxRef} fill="#fffdf4" stroke="#b9a678" strokeWidth={1 / scale} cornerRadius={bubbleFontSize * 0.7} shadowColor="#5e4b2c" shadowOpacity={0.18} shadowBlur={4 / scale} shadowOffsetY={1.5 / scale} />
      <Text ref={bubbleTextRef} fontSize={bubbleFontSize} lineHeight={1.25} fontFamily="Microsoft JhengHei" fill="#5c4a2c" />
    </Group>
    {selected && <>
      <Rect x={-labelWidth / 2} y={-height - labelHeight - 4 / scale} width={labelWidth} height={labelHeight} fill="#5b7247" stroke="#ebf2d2" strokeWidth={1 / scale} listening={false} />
      <Text x={-labelWidth / 2} y={-height - labelHeight} width={labelWidth} text={labelText} align="center" fill="#fff9e8" fontSize={labelFontSize} fontFamily="Microsoft JhengHei" listening={false} />
    </>}
  </Group>
}

export const ResidentSprite = memo(ResidentSpriteView, (previous, next) =>
  previous.resident.id === next.resident.id
  && previous.resident.spriteId === next.resident.spriteId
  && previous.motionSnapshot === next.motionSnapshot
  && previous.grid === next.grid
  && previous.poseCache === next.poseCache
  && previous.indoor === next.indoor
  && previous.ai === next.ai
  && previous.selected === next.selected
  && previous.scale === next.scale
  && previous.onSelect === next.onSelect)
