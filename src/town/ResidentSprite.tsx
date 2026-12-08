import Konva from 'konva'
import { memo, useEffect, useMemo, useRef } from 'react'
import { Circle, Group, Image as KonvaImage, Rect, Text } from 'react-konva'
import { getTownSprite } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import type { WalkGrid } from '../preview/navigation'
import { activeSpeech } from '../simulation/interactions'
import { aiDialogue } from './aiDialogue'
import { liftBubble } from './bubbleLayout'
import { residentColor, roleLabels } from './residentLabels'
import { actionPoseFor, BED_COVER_FROM, POSE_CELL, POSE_CELL_SIZE, POSE_PIVOT, poseAtlasOf, poseSpotKey, SIT_BACK_CUT, type ActionPose, type PoseSpot } from './actionPoses'
import type { ResidentState } from '../simulation/townSimulation'
import { LAKE } from '../domain/townProject'
import { advanceResidentPose, crowdOffset, isRowingAction, rowingSpot, HALF_GRID_STEPS_PER_MINUTE, IDLE_WALK_FRAME, idleFrameCrop, sampleResidentMotion, walkFrameCrop, type ResidentMotionClock, type ResidentPose } from './residentMotion'

const walkAtlases = import.meta.glob('../assets/town-walk/npc-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const idleAtlases = import.meta.glob('../assets/town-walk/idle-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
/** 坐著、睡覺、釣魚的動作圖集（還沒有圖的居民就照舊站著）。 */

/** 划船時露出來的上半身比例。 */
const ROWING_BODY = 0.6

type ResidentMotionSnapshot = { residents: ReadonlyMap<string, ResidentState>; clock: ResidentMotionClock }


function ResidentSpriteView({ resident, grid, poseCache, motionSnapshot, indoor, selected, scale, onSelect, spots }: {
  resident: ResidentState; grid: WalkGrid; indoor: boolean
  poseCache: Map<string, ResidentPose>
  motionSnapshot: { current: ResidentMotionSnapshot }
  selected: boolean; scale: number; onSelect(id: string): void
  /** 這個場景裡能坐、能睡、能釣魚的地點（用站的位置找）。 */
  spots?: ReadonlyMap<string, PoseSpot>
}) {
  const atlasSource = walkAtlases[`../assets/town-walk/${resident.spriteId}.png`]
  const idleSource = idleAtlases[`../assets/town-walk/idle-${resident.id}.png`]
  const image = useAssetImage(atlasSource ?? getTownSprite(resident.spriteId))
  const idleImage = useAssetImage(idleSource ?? getTownSprite(resident.spriteId))
  const groupRef = useRef<Konva.Group>(null)
  const spriteRef = useRef<Konva.Image>(null)
  const boatRef = useRef<Konva.Image>(null)
  const boatImage = useAssetImage(getTownSprite('town-rowboat'))
  const poseSource = poseAtlasOf(resident.id)
  const poseImage = useAssetImage(poseSource ?? getTownSprite(resident.spriteId))
  const bedImage = useAssetImage(getTownSprite('town-bed'))
  const coverRef = useRef<Konva.Image>(null)
  const shadowRef = useRef<Konva.Circle>(null)
  const sleepRef = useRef<Konva.Text>(null)
  const bubbleRef = useRef<Konva.Group | null>(null)
  const bubbleBoxRef = useRef<Konva.Rect | null>(null)
  const bubbleTailRef = useRef<Konva.Line | null>(null)
  const bubbleTextRef = useRef<Konva.Text | null>(null)
  const poseRef = useRef<ResidentPose | null>(poseCache.get(resident.id) ?? null)
  const crowdRef = useRef(0)
  const slidRef = useRef(false)
  // 划船的時鐘：小鎮暫停時船也停下來，加速時划得比較快。
  const rowClock = useRef({ ms: 0, at: 0 })
  const initialFacing = useRef(resident.facing)
  const initialCrop = useMemo(() => image && atlasSource ? walkFrameCrop(initialFacing.current, 1, image.width, image.height) : undefined, [image, atlasSource])
  const initialPosition = useRef({ x: resident.position.x * 12 + 6, y: resident.position.y * 12 + 12 })
  const height = indoor ? 72 : 36
  const width = height * 2 / 3
  const bubbleFontSize = Math.max(11, 10.5 / scale)
  // 選取時頭上的名牌：代表色小圓點＋名字＋職業，貼在頭頂上方；字在螢幕上大小固定。
  const tagFontSize = Math.max(11, 11 / scale)
  const tagRoleSize = tagFontSize * 0.82
  const tagRole = roleLabels[resident.role] ?? ''
  const tagPad = tagFontSize * 0.6
  const tagDot = tagFontSize * 0.5
  const tagGap = tagFontSize * 0.35
  const tagNameWidth = [...resident.name].length * tagFontSize
  const tagWidth = tagPad * 2 + tagDot + tagGap + tagNameWidth + (tagRole ? tagGap + [...tagRole].length * tagRoleSize : 0)
  const tagHeight = tagFontSize * 1.75
  const tagTop = -height - 2 / scale - tagHeight
  // 選取時頭上已有名牌，泡泡往上疊，避免互相遮住。
  const bubbleLift = selected ? tagHeight + 7 / scale : 6 / scale

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    // 對話泡泡不放在居民自己身上，而是放在所有居民上面的「泡泡層」：站在前面的人不會把別人的話擋住。
    // 泡泡每一格跟著居民的位置走。
    const overlay = group.getLayer()?.findOne<Konva.Group>('.speech-overlay')
    const bubble = new Konva.Group({ visible: false, listening: false, name: 'resident-speech' })
    const bubbleTail = new Konva.Line({ name: 'bubble-tail', closed: true, fill: '#fffdf4', stroke: '#b9a678', strokeWidth: 1 / scale, lineJoin: 'round' })
    const bubbleBox = new Konva.Rect({ fill: '#fffdf4', stroke: '#b9a678', strokeWidth: 1 / scale, cornerRadius: bubbleFontSize * 0.7, shadowColor: '#5e4b2c', shadowOpacity: 0.18, shadowBlur: 4 / scale, shadowOffsetY: 1.5 / scale, shadowForStrokeEnabled: false })
    const bubbleText = new Konva.Text({ fontSize: bubbleFontSize, lineHeight: 1.25, fontFamily: 'Microsoft JhengHei', fill: '#5c4a2c' })
    // 框和字放在同一組：和別人的泡泡疊在一起時，整組往上移（見 BubbleLayer）。
    const bubbleContent = new Konva.Group({ name: 'bubble-content' })
    bubbleContent.add(bubbleBox, bubbleText)
    bubble.add(bubbleTail, bubbleContent)
    ;(overlay ?? group).add(bubble)
    bubbleRef.current = bubble
    bubbleTailRef.current = bubbleTail
    bubbleBoxRef.current = bubbleBox
    bubbleTextRef.current = bubbleText
    const followBubble = () => {
      if (!overlay) return
      const shown = Boolean(bubble.getAttr('speechText')) && bubble.getAttr('speechText') !== '__reset__' && group.isVisible()
      if (bubble.visible() !== shown) bubble.visible(shown)
      if (shown && (bubble.x() !== group.x() || bubble.y() !== group.y())) bubble.position(group.position())
    }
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
        group.setAttr('poseKey', null)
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
      // 坐著、睡覺、釣魚：停在長椅、沙發、床、釣魚點時換成那個動作。
      const action = poseSource && poseImage && !pose.walking && !currentResident.path.length
        ? actionPoseFor(currentResident, spots?.get(poseSpotKey(currentResident.position))) : null
      if (action) {
        // 坐著、釣魚是靜止畫面：姿勢沒變就不用每一幀重畫整個居民圖層。只有睡覺飄的 z 需要持續更新。
        const poseKey = `${action.kind}:${action.x}:${action.y}:${action.mirror ? 1 : 0}:${currentClock.running ? 1 : 0}`
        if (group.getAttr('poseKey') === poseKey && !(action.kind === 'sleep' && currentClock.running)) return bubbleChanged
        group.setAttr('poseKey', poseKey)
        paintAction(action, now, currentClock.running)
        group.setAttrs({ residentId: currentResident.id, motionSceneId: pose.sceneId, motionPose: action.kind, motionWalking: false, motionPaused: !currentClock.running })
        return true
      }
      const stoppedPosing = Boolean(group.getAttr('posing'))
      if (stoppedPosing) clearAction()
      // 和別人站在同一格時往旁邊挪一點（慢慢滑過去，不會突然跳）。
      const crowdTarget = crowdOffset(currentResident.id, pose, poseCache, (id) => motionSnapshot.current.residents.has(id), width * 0.8)
      const crowdBefore = crowdRef.current
      // 暫停時畫面整個停住，連挪位置也等繼續後再滑；剛畫出來時直接站到挪好的位置。
      // 暫停中才走進這個場景的話，其他人的位置要晚一兩幀才量得到：還沒在時間流動時畫過，就一直直接站到位，不會疊成一個人。
      if (currentClock.running) slidRef.current = true
      if (!previous || (!currentClock.running && !slidRef.current)) crowdRef.current = crowdTarget
      else if (currentClock.running) crowdRef.current = Math.abs(crowdTarget - crowdBefore) < 0.3 ? crowdTarget : crowdBefore + (crowdTarget - crowdBefore) * 0.18
      if (previous && crowdRef.current === crowdBefore && !stoppedRowing && !stoppedPosing && previous.position.x === pose.position.x && previous.position.y === pose.position.y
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
    /** 擺動作：人放到椅面、枕頭或釣魚點上，換成動作圖集的那一格。 */
    function paintAction(action: ActionPose, now: number, running: boolean) {
      const sprite = spriteRef.current
      if (!group || !sprite || !poseImage) return
      group.setAttr('posing', action.kind)
      // 坐在椅子上、躺在床上時，腳下的影子會落在椅墊或被子上：先藏起來。
      shadowRef.current?.visible(false)
      group.position({ x: action.x, y: action.y })
      const cellWidth = poseImage.width / 4
      const pivot = POSE_PIVOT[action.kind]
      const px = pivot.x / POSE_CELL_SIZE.width * width
      const py = pivot.y / POSE_CELL_SIZE.height * height
      sprite.image(poseImage)
      // 背面坐：腳在座位另一側，只畫到臀部。
      const shown = action.kind === 'sitBack' ? SIT_BACK_CUT / POSE_CELL_SIZE.height : 1
      sprite.crop({ x: POSE_CELL[action.kind] * cellWidth, y: 0, width: cellWidth, height: poseImage.height * shown })
      placeSprite(sprite, action.mirror ? -1 : 1, action.mirror ? px : -px, -py, height * shown)
      // 睡覺：把床的被子那一段再畫一次，蓋住肩膀以下；頭上飄著 z。
      const cover = coverRef.current
      const sleeping = action.kind === 'sleep' && Boolean(bedImage)
      cover?.visible(sleeping)
      if (cover && sleeping && bedImage) {
        const { bounds } = action.spot
        cover.image(bedImage)
        cover.crop({ x: 0, y: bedImage.height * BED_COVER_FROM, width: bedImage.width, height: bedImage.height * (1 - BED_COVER_FROM) })
        cover.position({ x: bounds.x - action.x, y: bounds.y + bounds.height * BED_COVER_FROM - action.y })
        cover.size({ width: bounds.width, height: bounds.height * (1 - BED_COVER_FROM) })
      }
      const zzz = sleepRef.current
      zzz?.visible(action.kind === 'sleep')
      if (zzz && action.kind === 'sleep') {
        const drift = running ? (now / 900) % 1 : 0.5
        zzz.setAttrs({ x: width * 0.22, y: -height * (0.2 + drift * 0.12), opacity: 0.35 + 0.6 * Math.sin(drift * Math.PI), fontSize: Math.max(7, height * 0.17) })
      }
      // 釣魚的釣線和浮標畫在環境動畫層（AmbientLayer），從竿尖垂到真正的水面。
    }
    function placeSprite(sprite: Konva.Image, scaleX: number, x: number, y: number, shownHeight = height) {
      sprite.size({ width, height: shownHeight })
      sprite.scaleX(scaleX)
      sprite.position({ x, y })
    }
    function clearAction() {
      if (!group) return
      group.setAttr('posing', null)
      group.setAttr('poseKey', null)
      shadowRef.current?.visible(true)
      if (spriteRef.current) placeSprite(spriteRef.current, 1, -width / 2, -height)
      coverRef.current?.visible(false)
      sleepRef.current?.visible(false)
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
      // 記下泡泡的範圍，給泡泡層排開互相重疊的泡泡。
      bubble.setAttrs({ bubbleWidth: boxWidth, bubbleHeight: boxHeight, bubbleBottom: bottom, tailSize, bubbleLift: -1 })
      liftBubble(bubble, 0)
      return true
    }
    // 縮放或選取改變時重新排版泡泡。
    bubbleRef.current?.setAttr('speechText', '__reset__')
    // 圖片或尺寸換了：動作姿勢也要重擺一次。
    group.setAttr('poseKey', null)
    const step = () => {
      const changed = paint()
      followBubble()
      return changed
    }
    step()
    // Only these six small sprites update each display frame. The map and React
    // tree retain the normal simulation sampling rate, with no per-frame state.
    const animation = new Konva.Animation(step, group.getLayer())
    animation.start()
    return () => {
      animation.stop()
      bubble.destroy()
      if (bubbleRef.current === bubble) bubbleRef.current = bubbleTailRef.current = bubbleBoxRef.current = bubbleTextRef.current = null
    }
  }, [image, atlasSource, idleImage, idleSource, poseImage, poseSource, bedImage, spots, width, height, indoor, poseCache, motionSnapshot, grid, resident, bubbleFontSize, bubbleLift, scale])

  const hit = Math.max(width, 44 / scale)
  const color = residentColor(resident.id)
  return <Group name={`resident-${resident.id}`} ref={groupRef} {...initialPosition.current} onClick={() => onSelect(resident.id)} onTap={() => onSelect(resident.id)}>
    <Circle ref={shadowRef} radius={height * 0.2} scaleY={0.3} fill="#4d593a" opacity={0.2} listening={false} />
    {selected && <Circle radius={height * 0.28} scaleY={0.35} stroke="#fff1b8" strokeWidth={3} listening={false} />}
    <Rect x={-hit / 2} y={-Math.max(height, hit)} width={hit} height={Math.max(height, hit)} fill="#ffffff" opacity={0.001} />
    {boatImage && <KonvaImage ref={boatRef} visible={false} x={0} y={-height * 0.45} offsetX={width * 0.85} width={width * 1.7} height={width * 1.7 * boatImage.height / boatImage.width} image={boatImage} listening={false} name="resident-boat" />}
    {image && <KonvaImage ref={spriteRef} x={-width / 2} y={-height} width={width} height={height} image={image} crop={initialCrop} listening={false} />}
    {bedImage && <KonvaImage ref={coverRef} image={bedImage} visible={false} listening={false} name="resident-bed-cover" />}
    <Text ref={sleepRef} visible={false} text="z Z" fill="#6f7fa8" fontStyle="bold" fontFamily="Microsoft JhengHei" listening={false} name="resident-zzz" />
    {selected && <Group y={tagTop} listening={false} name="resident-name-tag">
      <Rect x={-tagWidth / 2} width={tagWidth} height={tagHeight} cornerRadius={tagHeight / 2} fill="#fffaf0" stroke={color} strokeWidth={1.5 / scale}
        shadowColor="#4b3a1f" shadowOpacity={0.22} shadowBlur={3 / scale} shadowOffsetY={1 / scale} shadowForStrokeEnabled={false} />
      <Circle x={-tagWidth / 2 + tagPad + tagDot / 2} y={tagHeight / 2} radius={tagDot / 2} fill={color} />
      <Text x={-tagWidth / 2 + tagPad + tagDot + tagGap} y={(tagHeight - tagFontSize) / 2 + tagFontSize * 0.04} text={resident.name} fontSize={tagFontSize} fontStyle="bold" fill="#4a3b22" fontFamily="Microsoft JhengHei" />
      {tagRole && <Text x={-tagWidth / 2 + tagPad + tagDot + tagGap + tagNameWidth + tagGap} y={(tagHeight - tagRoleSize) / 2 + tagRoleSize * 0.04} text={tagRole} fontSize={tagRoleSize} fill="#8a7650" fontFamily="Microsoft JhengHei" />}
    </Group>}
  </Group>
}

export const ResidentSprite = memo(ResidentSpriteView, (previous, next) =>
  previous.resident.id === next.resident.id
  && previous.resident.spriteId === next.resident.spriteId
  && previous.motionSnapshot === next.motionSnapshot
  && previous.grid === next.grid
  && previous.poseCache === next.poseCache
  && previous.indoor === next.indoor
  && previous.spots === next.spots
  && previous.selected === next.selected
  && previous.scale === next.scale
  && previous.onSelect === next.onSelect)

