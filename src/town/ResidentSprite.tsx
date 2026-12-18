import { drawLeisure, leisureFor, trackStride, type LeisureFrame } from './leisureMotion'
import { bobberPosition } from './ambientMotion'
import Konva from 'konva'
import { memo, useEffect, useMemo, useRef } from 'react'
import { Circle, Group, Image as KonvaImage, Rect, Shape, Text } from 'react-konva'
import { getTownSprite, hasTownSprite, townSource } from '../assets/manifest'
import { useAssetImage } from '../canvas/assetImage'
import type { WalkGrid } from '../preview/navigation'
import { activeSpeech } from '../simulation/interactions'
import { aiDialogue } from './aiDialogue'
import { liftBubble } from './bubbleLayout'
import { residentColor, roleLabels } from './residentLabels'
import { actionPoseFor, BED_COVER_FROM, POSE_CELL, POSE_CELL_SIZE, POSE_PIVOT, poseAtlasOf, poseSpotKey, SEAT_IN_FRONT, SIT_BACK_CUT, TABLEWARE_SPRITES, tablewareFor, type ActionPose, type PoseSpot } from './actionPoses'
import { UMBRELLA, type ResidentState } from '../simulation/townSimulation'
import { drawUmbrellaPole } from './umbrella'
import { RIDE_CELL, type TrafficActor } from './roadTraffic'
import { rideSpeedOf, type RideKind } from '../simulation/vehicles'
import { drawVehicleBeacons, RIDE_SPRITES, rideSize } from './vehicleSprites'
import { LAKE } from '../domain/townProject'
import { advanceResidentPose, crowdOffset, passingOffset, rowingSpot, HALF_GRID_STEPS_PER_MINUTE, IDLE_WALK_FRAME, idleFrameCrop, sampleResidentMotion, walkFrameCrop, type ResidentMotionClock, type ResidentPose } from './residentMotion'

const walkAtlases = import.meta.glob('../assets/town-walk/npc-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const idleAtlases = import.meta.glob('../assets/town-walk/idle-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
/** 坐著、睡覺、釣魚的動作圖集（還沒有圖的居民就照舊站著）。 */

/**
 * 騎腳踏車的圖集，都是一列 2 格（踩踏的兩個瞬間）、每格正方形：
 * ride-<id>.png 側面（人和車都朝右）、ride-down-<id>.png 正面（往下騎、朝著鏡頭）、ride-up-<id>.png 背影（往上騎）。
 */
const rideAtlases = import.meta.glob('../assets/town-ride/ride-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const rideAtlasOf = (kind: 'side' | 'down' | 'up', id: string) => {
  const name = `ride-${kind === 'side' ? '' : `${kind}-`}${id}`
  return townSource(name) ?? rideAtlases[`../assets/town-ride/${name}.png`]
}

/** 划船時露出來的上半身比例。 */
const ROWING_BODY = 0.6

type ResidentMotionSnapshot = {
  residents: ReadonlyMap<string, ResidentState>
  clock: ResidentMotionClock
  boats: ReadonlyMap<string, 0 | 1>
  traffic: Map<string, TrafficActor>
}


function ResidentSpriteView({ resident, grid, poseCache, motionSnapshot, indoor, selected, scale, onSelect, spots, water }: {
  resident: ResidentState; grid: WalkGrid; indoor: boolean
  poseCache: Map<string, ResidentPose>
  motionSnapshot: { current: ResidentMotionSnapshot }
  selected: boolean; scale: number; onSelect(id: string): void
  /** 這個場景裡能坐、能睡、能釣魚的地點（用站的位置找）。 */
  water: ReadonlySet<string>
  spots?: ReadonlyMap<string, PoseSpot>
}) {
  const atlasSource = townSource(`walk-${resident.id}`) ?? walkAtlases[`../assets/town-walk/${resident.spriteId}.png`]
  const idleSource = townSource(`idle-${resident.id}`) ?? idleAtlases[`../assets/town-walk/idle-${resident.id}.png`]
  const image = useAssetImage(atlasSource ?? getTownSprite(resident.spriteId))
  const idleImage = useAssetImage(idleSource ?? getTownSprite(resident.spriteId))
  const groupRef = useRef<Konva.Group>(null)
  const spriteRef = useRef<Konva.Image>(null)
  const leisureRef = useRef<Konva.Shape>(null)
  const leisureClock = useRef<{ kind: LeisureFrame['kind'] | null; ms: number; at: number }>({ kind: null, ms: 0, at: 0 })
  const boatRef = useRef<Konva.Image>(null)
  const boatImage = useAssetImage(getTownSprite('town-rowboat'))
  // 騎腳踏車、開警車或消防車。
  const bikeRef = useRef<Konva.Image>(null)
  const carRef = useRef<Konva.Image>(null)
  const beaconRef = useRef<Konva.Shape>(null)
  const bikeImage = useAssetImage(getTownSprite(RIDE_SPRITES.bike))
  const rideSource = rideAtlasOf('side', resident.id)
  const rideImage = useAssetImage(rideSource ?? getTownSprite(RIDE_SPRITES.bike))
  const rideDownSource = rideAtlasOf('down', resident.id)
  const rideDownImage = useAssetImage(rideDownSource ?? getTownSprite(RIDE_SPRITES.bike))
  const rideUpSource = rideAtlasOf('up', resident.id)
  const rideUpImage = useAssetImage(rideUpSource ?? getTownSprite(RIDE_SPRITES.bike))
  const policeCarImage = useAssetImage(getTownSprite(RIDE_SPRITES['police-car']))
  const fireEngineImage = useAssetImage(getTownSprite(RIDE_SPRITES['fire-engine']))
  const poseSource = poseAtlasOf(resident.id)
  const poseImage = useAssetImage(poseSource ?? getTownSprite(resident.spriteId))
  const bedImage = useAssetImage(getTownSprite('town-bed'))
  // 坐在桌前吃飯、喝咖啡時桌上的碗盤（圖還沒畫好就不擺）。
  const mealImage = useAssetImage(getTownSprite(TABLEWARE_SPRITES.meal))
  const cafeImage = useAssetImage(getTownSprite(TABLEWARE_SPRITES.cafe))
  const tablewareRef = useRef<Konva.Image>(null)
  // 背對我們坐的椅子：椅背要擋在人的前面。
  const backChairImage = useAssetImage(getTownSprite('town-home-chair-back'))
  const chairFrontRef = useRef<Konva.Image>(null)
  const coverRef = useRef<Konva.Image>(null)
  const shadowRef = useRef<Konva.Circle>(null)
  const sleepRef = useRef<Konva.Text>(null)
  // 下雨天在外面撐的傘（顏色是這個人的代表色）。
  const umbrellaRef = useRef<Konva.Shape>(null)
  const bubbleRef = useRef<Konva.Group | null>(null)
  const bubbleBoxRef = useRef<Konva.Rect | null>(null)
  const hitRef = useRef<Konva.Rect>(null)
  const bubbleTailRef = useRef<Konva.Line | null>(null)
  const bubbleTextRef = useRef<Konva.Text | null>(null)
  const poseRef = useRef<ResidentPose | null>(poseCache.get(resident.id) ?? null)
  // 和別人靠太近時，畫面上往旁邊挪多少（像素）。
  const shiftRef = useRef({ x: 0, y: 0 })
  const slidRef = useRef(false)
  // 划船的時鐘：小鎮暫停時船也停下來，加速時划得比較快。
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
    if (!group || !hitRef.current) return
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
      const now = performance.now()
      const sample = sampleResidentMotion(currentResident, currentClock, now, grid)
      // 走一個半格要幾秒：平滑追隨的快慢跟著小鎮速度走。
      const stepSeconds = 1 / Math.max(0.01, HALF_GRID_STEPS_PER_MINUTE * currentClock.minutesPerSecond * currentClock.speed * rideSpeedOf(currentResident))
      const pose = advanceResidentPose(poseRef.current, sample, currentResident.sceneId, currentClock.running, width, { now, stepSeconds })
      const previous = poseRef.current
      poseRef.current = pose
      poseCache.set(currentResident.id, pose)
      const pier = currentResident.impulse?.outing?.venue === 'lake-pier' ? currentResident.impulse.outing.anchor : null
      let action = poseSource && poseImage && !pose.walking && !currentResident.path.length
        ? actionPoseFor(currentResident, spots?.get(poseSpotKey(pier ?? currentResident.position))) : null
      if (pier && action?.kind === 'fish') action.x += (currentResident.position.x - pier.x) * 12
      // 舊存檔可能有兩人已坐在同一張椅子，後到者站在旁邊。
      if (!indoor && action?.kind === 'sit' && group.getLayer()?.getChildren().some(node =>
        node instanceof Konva.Group && node !== group && node.getAttr('posing') && node.getAttr('poseSeat') === action?.spot.objectId)) action = null
      const leisure = !indoor && !pose.walking ? leisureFor(currentResident, action) : null
      const slot = motionSnapshot.current.boats.get(currentResident.id)
      const kind = leisure === 'row' && slot === undefined ? null : leisure
      const boat = kind === 'row' && slot !== undefined
        ? rowingSpot(slot, (sample.sampleMinutes ?? currentClock.timeMinutes) * 1000 / currentClock.minutesPerSecond, LAKE) : null
      const umbrella = !indoor && !action && !kind && currentResident.currentAction.startsWith(UMBRELLA) && currentResident.travel?.stage !== 'riding'
      const umbrellaChanged = Boolean(umbrellaRef.current) && umbrellaRef.current!.visible() !== umbrella
      if (umbrellaChanged) umbrellaRef.current!.visible(umbrella)
      const bubbleChanged = updateBubble(aiSpeech !== undefined ? aiSpeech : activeSpeech(currentResident.speech, currentClock.timeMinutes)) || umbrellaChanged
      const seated = kind === 'row' || kind === 'picnic' || Boolean(action)
      const sheet = seated ? poseSource && poseImage : atlasSource && image
      const clock = leisureClock.current
      const stoppedLeisure = Boolean(clock.kind && (!kind || !sheet || (kind === 'row' && !boatImage)))
      if (stoppedLeisure) {
        clock.kind = null
        leisureRef.current?.visible(false)
        spriteRef.current?.visible(true)
        shadowRef.current?.visible(true)
        boatRef.current?.visible(false)
        group.setAttrs({ leisure: null, leisureSeat: null, poseKey: null })
      }
      if (kind && sheet && leisureRef.current && (kind !== 'row' || boatImage)) {
        actor.target = undefined
        if (group.getAttr('ride')) paintRide(null, pose, currentResident, now, currentClock.running)
        if (group.getAttr('posing')) clearAction()
        if (clock.kind !== kind) {
          clock.kind = kind
          clock.ms = 0
        } else if (currentClock.running) {
          clock.ms += Math.min(250, now - clock.at) * currentClock.speed
        }
        clock.at = now
        if (!currentClock.running && leisureRef.current.getAttr('frame')?.kind === kind
          && leisureRef.current.visible() && group.getAttr('motionPaused') && leisureRef.current.getAttr('sheet') === sheet
          && group.getAttr('leisureSpot') === poseSpotKey(currentResident.position)) return bubbleChanged
        const target = kind === 'fish' ? bobberPosition(currentResident, water) : null
        const x = boat?.x ?? action?.x ?? pose.position.x * 12 + 6
        const y = boat ? boat.y - height * 0.18 : action?.y ?? pose.position.y * 12 + 12
        group.position({ x: kind === 'sprint' ? x + trackStride(clock.ms / 1000).x : x, y })
        boatRef.current?.visible(Boolean(boat))
        if (boat) {
          boatRef.current?.scaleX(boat.facing === 'left' ? -1 : 1)
          boatRef.current?.y(-height * 0.27)
        }
        spriteRef.current?.visible(false)
        shadowRef.current?.visible(false)
        const frame: LeisureFrame = {
          kind, seated, seconds: clock.ms / 1000, mirror: Boolean(action?.mirror),
          water: target ? { x: target.x - x, y: target.y - y } : undefined,
        }
        leisureRef.current.setAttrs({ visible: true, frame, sheet })
        group.setAttrs({ residentId: currentResident.id, motionSceneId: pose.sceneId, leisure: kind, leisureSpot: poseSpotKey(currentResident.position),
          leisureSeat: action?.kind === 'sit' ? action.spot.objectId : null,
          motionPose: boat ? 'rowing' : action?.kind ?? kind, motionWalking: false, motionPaused: !currentClock.running })
        return true
      }
      // 自訂居民若沒有坐姿圖，保留原本的半身划船顯示。
      const rowing = kind === 'row' && !poseSource
      const stoppedRowing = !rowing && Boolean(group.getAttr('rowing'))
      if (rowing || stoppedRowing) {
        group.setAttr('rowing', rowing)
        boatRef.current?.visible(rowing)
        // 坐在船艙裡只看得到上半身。
        spriteRef.current?.y(rowing ? -height * 0.42 : -height)
        spriteRef.current?.height(rowing ? height * ROWING_BODY : height)
      }
      if (rowing && boat) {
        actor.target = undefined
        group.setAttr('poseKey', null)
        const spot = boat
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
      // 騎腳踏車、開車：在街上騎，下車就恢復走路。
      const ride: RideKind | null = !indoor && currentResident.travel?.stage === 'riding' ? currentResident.travel.kind : null
      const seen = (id: string) => motionSnapshot.current.residents.has(id)
      // 走在路上、騎在路上：同方向的人排開、對向的各靠右邊，不會疊成一個人。
      const passing = pose.walking ? passingOffset(currentResident.id, pose, poseCache, seen, (ride ? rideSize(ride).width : width) * 0.8) : null
      /**
       * 慢慢滑到挪好的位置，不會突然跳。暫停時畫面整個停住，等繼續後再滑；剛畫出來時直接站到位。
       * 暫停中才走進這個場景的話，其他人的位置要晚一兩幀才量得到：還沒在時間流動時畫過，就一直直接站到位，不會疊成一個人。
       */
      const slide = (target: { x: number; y: number }) => {
        // 戶外先小幅靠邊，同一格的大隊人馬交給全街的外框檢查分流。
        if (!indoor) target = { x: Math.max(-12, Math.min(12, target.x)), y: Math.max(-12, Math.min(12, target.y)) }
        const before = shiftRef.current
        const ease = (from: number, to: number) => Math.abs(to - from) < 0.3 ? to : from + (to - from) * 0.18
        if (currentClock.running) slidRef.current = true
        if (!previous || (!currentClock.running && !slidRef.current)) shiftRef.current = target
        else if (currentClock.running) shiftRef.current = { x: ease(before.x, target.x), y: ease(before.y, target.y) }
        return shiftRef.current.x !== before.x || shiftRef.current.y !== before.y
      }
      if (ride || group.getAttr('ride')) {
        if (ride) slide(passing ?? { x: 0, y: 0 })
        if (paintRide(ride, pose, currentResident, now, currentClock.running)) return true
      }
      // 坐著、睡覺、釣魚：停在長椅、沙發、床、釣魚點時換成那個動作。
      if (action) {
        actor.target = undefined
        // 坐著、釣魚是靜止畫面：姿勢沒變就不用每一幀重畫整個居民圖層。只有睡覺飄的 z 需要持續更新。
        const ware = tablewareFor(action, currentResident.currentAction)?.kind ?? ''
        const poseKey = `${action.kind}:${action.x}:${action.y}:${action.mirror ? 1 : 0}:${currentClock.running ? 1 : 0}:${ware}`
        if (group.getAttr('poseKey') === poseKey && !(action.kind === 'sleep' && currentClock.running)) return bubbleChanged
        group.setAttr('poseKey', poseKey)
        paintAction(action, now, currentClock.running, currentResident.currentAction)
        group.setAttrs({ residentId: currentResident.id, motionSceneId: pose.sceneId, motionPose: action.kind, motionWalking: false, motionPaused: !currentClock.running })
        return true
      }
      const stoppedPosing = Boolean(group.getAttr('posing'))
      if (stoppedPosing) clearAction()
      // 和別人站在同一格時往旁邊挪一點；走路中的照上面算好的錯開。
      const shifted = slide(passing ?? { x: indoor ? crowdOffset(currentResident.id, pose, poseCache, seen, width * 0.8) : 0, y: 0 })
      const unchanged = previous && !shifted && !stoppedLeisure && !stoppedRowing && !stoppedPosing && previous.position.x === pose.position.x && previous.position.y === pose.position.y
        && previous.frame === pose.frame && previous.facing === pose.facing && previous.walking === pose.walking
        && group.getAttr('motionPaused') === !currentClock.running
        && group.getAttr('motionAtlasReady') === Boolean(image && atlasSource)
        && group.getAttr('motionIdleReady') === Boolean(idleImage && idleSource)
      const anchor = { x: pose.position.x * 12 + 6 + shiftRef.current.x, y: pose.position.y * 12 + 12 + shiftRef.current.y }
      if (!indoor) actor.target = anchor
      if (unchanged) return bubbleChanged
      if (indoor) group.position(anchor)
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
    /**
     * 騎腳踏車：人坐在座墊上，下半身用走路的畫格輪流換，看起來就是在踩踏板；身體跟著踩踏一上一下。
     * 開車：人坐進車裡（看不到），畫車子；車身輕輕晃，出勤時警示燈閃。
     * 回傳 false 表示剛下車，交給一般走路的畫法。
     */
    function paintRide(ride: RideKind | null, pose: ResidentPose, current: ResidentState, now: number, running: boolean) {
      const sprite = spriteRef.current
      if (!group || !sprite) return false
      const bike = bikeRef.current
      const car = carRef.current
      const beacon = beaconRef.current
      if (!ride) {
        // 下車了：恢復站姿。
        group.setAttr('ride', null)
        bike?.visible(false)
        car?.visible(false)
        beacon?.visible(false)
        sprite.visible(true)
        shadowRef.current?.visible(true)
        placeSprite(sprite, 1, -width / 2, -height)
        // 讓下面一般的畫法一定重畫一次（換回站姿的畫格）。
        group.setAttr('motionAtlasReady', null)
        return false
      }
      group.setAttrs({ ride, poseKey: null })
      // 往上、往下騎的時候車頭還是朝著剛才左右的方向。
      const side: 'left' | 'right' = pose.facing === 'left' || pose.facing === 'right' ? pose.facing : group.getAttr('rideSide') ?? 'right'
      group.setAttr('rideSide', side)
      actor.target = { x: pose.position.x * 12 + 6 + shiftRef.current.x, y: pose.position.y * 12 + 12 + shiftRef.current.y }
      const moving = running && pose.walking
      if (ride === 'bike') {
        car?.visible(false)
        beacon?.visible(false)
        shadowRef.current?.visible(true)
        sprite.visible(true)
        const size = rideSize('bike')
        // 踩一圈走 14 像素：腿換四格、身體上下晃兩次。
        const pedal = pose.distance / 14
        const bob = moving ? Math.abs(Math.sin(pedal * Math.PI)) * 1.1 : 0
        if (rideSource && rideImage) {
          // 有這個人自己的騎車圖：兩格輪流換就是在踩踏板。
          bike?.visible(false)
          // 往上騎看到背影、往下騎看到正面；沒有那個方向的圖就用側面。
          const front = pose.facing === 'down' && rideDownSource && rideDownImage ? rideDownImage
            : pose.facing === 'up' && rideUpSource && rideUpImage ? rideUpImage : null
          const atlas = front ?? rideImage
          const cell = atlas.width / 2
          sprite.image(atlas)
          sprite.crop({ x: (moving ? Math.floor(pedal * 2) % 2 : 0) * cell, y: 0, width: cell, height: atlas.height })
          sprite.size({ width: RIDE_CELL, height: RIDE_CELL })
          // 側面圖朝右；往左騎就左右翻過來。
          const flip = !front && side === 'left'
          sprite.scaleX(flip ? -1 : 1)
          sprite.position({ x: flip ? RIDE_CELL / 2 : -RIDE_CELL / 2, y: -RIDE_CELL + 1 - bob * 0.5 })
        } else if (bike && bikeImage) {
          bike.visible(true)
          bike.image(bikeImage)
          // 圖上的車頭朝左。
          bike.size(size)
          bike.offsetX(size.width / 2)
          // 人坐在座墊和龍頭中間：座墊在車尾那一側，車子往車頭方向挪一點。
          bike.position({ x: (side === 'left' ? -1 : 1) * size.width * 0.1, y: -size.height })
          bike.scaleX(side === 'left' ? 1 : -1)
        }
        if (!(rideSource && rideImage)) {
          // 腳踩在踏板上：腳底切掉一點，臀部剛好落在座墊上。
          const shown = 0.95
          const frame = moving ? Math.floor(pedal * 2) % 4 : IDLE_WALK_FRAME
          if (image && atlasSource) {
            sprite.image(image)
            const crop = walkFrameCrop(side, frame, image.width, image.height)
            sprite.crop({ ...crop, height: crop.height * shown })
          }
          placeSprite(sprite, 1, -width / 2, -height * 1.05 - bob, height * shown)
        }
      } else {
        bike?.visible(false)
        sprite.visible(false)
        shadowRef.current?.visible(false)
        const size = rideSize(ride)
        const carImage = ride === 'fire-engine' ? fireEngineImage : policeCarImage
        // 開在路上車身微微顛簸。
        const bump = moving ? Math.sin(now / 70) * 0.5 : 0
        if (car && carImage) {
          car.visible(true)
          car.image(carImage)
          // 圖上的車頭朝右下。
          car.size(size)
          car.offsetX(size.width / 2)
          car.position({ x: 0, y: -size.height + 4 + bump })
          car.scaleX(side === 'left' ? -1 : 1)
        }
        // 出勤（要去處理事件）時警示燈一直閃；把車開回局裡就不閃。
        const flashing = current.impulse?.incidentId !== undefined
        beacon?.visible(flashing)
        if (beacon && flashing) beacon.setAttrs({ vehicleKind: ride, side, seconds: now / 1000, size, lift: -size.height + 4 + bump })
      }
      group.setAttrs({ residentId: current.id, motionSceneId: pose.sceneId, motionPose: ride, motionWalking: moving, motionPaused: !running, motionFacing: side })
      return true
    }
    /** 擺動作：人放到椅面、枕頭或釣魚點上，換成動作圖集的那一格。 */
    function paintAction(action: ActionPose, now: number, running: boolean, doing: string) {
      const sprite = spriteRef.current
      if (!group || !sprite || !poseImage) return
      group.setAttrs({ posing: action.kind, poseSeat: action.spot.objectId })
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
      // 睡姿縮到枕頭大小，以肩膀切口為中心等比縮放。
      const poseScale = action.kind === 'sleep' ? 0.85 : 1
      placeSprite(sprite, action.mirror ? -1 : 1, (action.mirror ? px : -px) * poseScale, -py * poseScale, height * shown * poseScale, width * poseScale)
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
        zzz.setAttrs({ x: width * 0.22, y: -height * (0.2 + drift * 0.12), opacity: 0.35 + 0.6 * Math.sin(drift * Math.PI), fontSize: Math.max(7, height * 0.13) })
      }
      // 坐進椅背朝我們的椅子：把椅子再畫一次蓋在人前面，只看得到椅背上露出來的頭和肩膀。
      const chairFront = chairFrontRef.current
      const behindBackrest = action.kind === 'sitBack' && SEAT_IN_FRONT.has(action.spot.assetId) && Boolean(backChairImage)
      chairFront?.visible(behindBackrest)
      if (chairFront && behindBackrest) {
        const { bounds } = action.spot
        chairFront.position({ x: bounds.x - action.x, y: bounds.y - action.y })
        chairFront.size({ width: bounds.width, height: bounds.height })
      }
      // 坐在桌前吃飯：碗盤擺在桌上這個人面前（畫在人的後面，頭擋住中間那一段）。
      const dishes = tablewareRef.current
      const ware = tablewareFor(action, doing)
      const wareImage = ware && hasTownSprite(TABLEWARE_SPRITES[ware.kind]) ? (ware.kind === 'meal' ? mealImage : cafeImage) : undefined
      dishes?.visible(Boolean(ware && wareImage))
      if (dishes && ware && wareImage) {
        const wareHeight = ware.width * wareImage.height / wareImage.width
        dishes.image(wareImage)
        dishes.size({ width: ware.width, height: wareHeight })
        dishes.position({ x: ware.x - action.x - ware.width / 2, y: ware.y - action.y - wareHeight })
      }
      // 釣魚的釣線和浮標畫在環境動畫層（AmbientLayer），從竿尖垂到真正的水面。
    }
    function placeSprite(sprite: Konva.Image, scaleX: number, x: number, y: number, shownHeight = height, shownWidth = width) {
      sprite.size({ width: shownWidth, height: shownHeight })
      sprite.scaleX(scaleX)
      sprite.position({ x, y })
    }
    function clearAction() {
      if (!group) return
      group.setAttrs({ posing: null, poseSeat: null })
      group.setAttr('poseKey', null)
      shadowRef.current?.visible(true)
      if (spriteRef.current) placeSprite(spriteRef.current, 1, -width / 2, -height)
      coverRef.current?.visible(false)
      tablewareRef.current?.visible(false)
      chairFrontRef.current?.visible(false)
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
    const actor: TrafficActor = { group, paint, followBubble, hit: hitRef.current, hitSize: hit }
    const traffic = motionSnapshot.current.traffic
    const step = () => {
      const changed = paint()
      followBubble()
      return changed
    }
    const animation = indoor ? new Konva.Animation(step, group.getLayer()) : null
    if (animation) {
      step()
      animation.start()
    } else traffic.set(resident.id, actor)
    return () => {
      animation?.stop()
      traffic.delete(resident.id)
      bubble.destroy()
      if (bubbleRef.current === bubble) bubbleRef.current = bubbleTailRef.current = bubbleBoxRef.current = bubbleTextRef.current = null
    }
  }, [water, boatImage, image, atlasSource, idleImage, idleSource, poseImage, poseSource, bedImage, mealImage, cafeImage, backChairImage, bikeImage, rideImage, rideSource, rideDownImage, rideDownSource, rideUpImage, rideUpSource, policeCarImage, fireEngineImage, spots, width, height, indoor, poseCache, motionSnapshot, grid, resident, bubbleFontSize, bubbleLift, scale])

  const hit = Math.max(width, 44 / scale)
  const color = residentColor(resident.id)
  const paintPole = (ctx: CanvasRenderingContext2D, front: boolean) => {
    const pose = poseRef.current
    if (pose && umbrellaRef.current?.visible()) {
      const idle = !pose.walking && idleSource && idleImage
      drawUmbrellaPole(ctx, resident.id, pose.facing, idle ? 0 : pose.frame, height, front)
    }
  }
  return <Group name={`resident-${resident.id}`} ref={groupRef} {...initialPosition.current} onClick={() => onSelect(resident.id)} onTap={() => onSelect(resident.id)}>
    <Circle ref={shadowRef} radius={height * 0.2} scaleY={0.3} fill="#4d593a" opacity={0.2} listening={false} />
    {selected && <Circle radius={height * 0.28} scaleY={0.35} stroke="#fff1b8" strokeWidth={3} listening={false} />}
    <Rect ref={hitRef} x={-hit / 2} y={-Math.max(height, hit)} width={hit} height={Math.max(height, hit)} fill="#ffffff" opacity={0.001} />
    {boatImage && <KonvaImage ref={boatRef} visible={false} x={0} y={-height * 0.45} offsetX={width * 0.85} width={width * 1.7} height={width * 1.7 * boatImage.height / boatImage.width} image={boatImage} listening={false} name="resident-boat" />}
    {(mealImage || cafeImage) && <KonvaImage ref={tablewareRef} image={(mealImage ?? cafeImage)!} visible={false} listening={false} name="resident-tableware" />}
    <Shape ref={leisureRef} visible={false} listening={false} name="resident-leisure" sceneFunc={(context, shape) => {
      drawLeisure(context._context, shape.getAttr('frame'), resident.id, shape.getAttr('sheet'), height)
    }} />
    <Shape listening={false} sceneFunc={context => paintPole(context._context, false)} />
    {image && <KonvaImage ref={spriteRef} x={-width / 2} y={-height} width={width} height={height} image={image} crop={initialCrop} listening={false} />}
    {/* 腳踏車畫在人前面：車架、龍頭擋住腿，看起來就是坐在車上踩。 */}
    {bikeImage && <KonvaImage ref={bikeRef} image={bikeImage} visible={false} listening={false} name="resident-bike" />}
    {/* 傘：傘面在頭上，傘柄握在手上（畫在人前面）。 */}
    <Shape ref={umbrellaRef} visible={false} listening={false} name="resident-umbrella" sceneFunc={(context) => {
      const ctx = context._context
      // 傘緣在頭頂上方一點：臉露出來，傘面不會蓋住整顆頭。
      const radius = width * 0.78
      const rim = -height
      ctx.save()
      paintPole(ctx, true)
      // 傘面：上面圓頂，下緣一段一段的波浪。
      ctx.fillStyle = color
      ctx.strokeStyle = 'rgba(60, 45, 30, 0.55)'
      ctx.lineWidth = Math.max(0.8, width * 0.04)
      ctx.beginPath()
      ctx.ellipse(0, rim, radius, radius * 0.62, 0, Math.PI, 0)
      const ribs = 4
      for (let rib = ribs; rib > 0; rib -= 1) {
        const x = -radius + (radius * 2 * rib) / ribs
        ctx.quadraticCurveTo(x - radius / ribs, rim - radius * 0.14, x - (radius * 2) / ribs, rim)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      // 傘骨和頂端。
      ctx.beginPath()
      for (let rib = 1; rib < ribs; rib += 1) {
        const x = -radius + (radius * 2 * rib) / ribs
        ctx.moveTo(0, rim - radius * 0.62)
        ctx.lineTo(x, rim)
      }
      ctx.stroke()
      ctx.fillStyle = '#5b4a33'
      ctx.beginPath()
      ctx.arc(0, rim - radius * 0.66, Math.max(0.8, width * 0.05), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }} />
    {(policeCarImage || fireEngineImage) && <KonvaImage ref={carRef} image={(policeCarImage ?? fireEngineImage)!} visible={false} listening={false} name="resident-vehicle" />}
    <Shape ref={beaconRef} visible={false} listening={false} name="resident-vehicle-beacon" sceneFunc={(context, shape) => {
      const size = shape.getAttr('size')
      if (size) drawVehicleBeacons(context._context, shape.getAttr('vehicleKind'), shape.getAttr('side'), 0, shape.getAttr('lift'), size, shape.getAttr('seconds'))
    }} />
    {bedImage && <KonvaImage ref={coverRef} image={bedImage} visible={false} listening={false} name="resident-bed-cover" />}
    {backChairImage && <KonvaImage ref={chairFrontRef} image={backChairImage} visible={false} listening={false} name="resident-chair-front" />}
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
  && previous.water === next.water
  && previous.spots === next.spots
  && previous.selected === next.selected
  && previous.scale === next.scale
  && previous.onSelect === next.onSelect)

