import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { WorkshopIcon } from './WorkshopIcon'
import { getTownSprite } from '../assets/manifest'
import { apartmentFloors, apartmentUnits, homeCapacity, isTowerScene, towerLevelOf, towerOf, townBuildings } from '../domain/townProject'
import { withThemeDecor } from '../domain/themeDecor'
import { memoryLine, rememberedNeighbors } from '../simulation/relationshipMemory'
import { activeSpeech, friendshipLabel, friendshipOf } from '../simulation/interactions'
import { aiDialogue, chatKey } from './aiDialogue'
import { residentMinds, type MindActions } from './residentMinds'
import { BOARD_ORIGIN, newsKnownBy, newsTextAt } from '../simulation/news'
import { applyResidentDecision, applyResidentPlan, applyResidentThought, boardPosts, createTownSimulation, queueMayorNotice, setAiThoughts, tellResident, tickTownSimulation, type TownSimulationState } from '../simulation/townSimulation'
import { weatherAt, weatherInfo, type WeatherKind } from '../simulation/weather'
import { activeIncidents } from '../simulation/incidents'
import { parseTownCommand, runTownCommand } from './townCommands'
import { TownCanvas } from './TownCanvas'
import { AiSettingsPanel } from './AiSettingsPanel'
import { MOTION_SAMPLE_INTERVAL_MS } from './residentMotion'
import { castDefinitions, definitionOf, MAYOR_ID, newcomerOf, originalOf, setCast } from '../simulation/residents'
import { endingDue } from '../simulation/endings'
import { personalityFor, traitTags, uniquePersonalities } from '../simulation/personalities'
import { AI_TAGS, aiOf, setAiChoices, setPersonaChoices, setStory, workOf } from './personas'
import { canDecideAt, scriptGoalOf, storyCues, storyStyle } from '../story/storyMode'
import { sleepTag } from '../simulation/nightHabits'
import { storyPackSchema, type StoryPack } from '../story/storyPack'
import { residentColor, roleLabels } from './residentLabels'
import { DigestLine, TownToday } from './TownToday'
import { createMarker, LANDMARKS } from './textMarks'
import { loadSetup, saveSetup, SETUP_RESIDENT_IDS, type GameSetup } from './gameSetup'
import { townThemeFor } from '../simulation/themes'
import { NewGamePanel } from './NewGamePanel'
import { EndingPanel } from './EndingPanel'
import { JournalPanel } from './JournalPanel'
import { clearTown, loadTown, saveTown } from './townSave'
import { EVENT_LIMIT, todayDigest, type DigestItem, type TownEvent } from './townEvents'
import type { MapProject } from '../domain/mapProject'
import { dayOf, EPISODE_END_MINUTE, EPISODE_START_MINUTE, episodeTitle, isFinalEpisode, recapLine, recapOf, teaserOf, withEpisodeCopy, type EpisodeCopy } from '../simulation/episodes'
import { directorPick, type DirectorShot } from './director'
import { EpisodeCard } from './EpisodeCard'
import { loadSeries, saveSeries } from './seriesSetting'
import { townFetch } from './townFetch'
import './town.css'

const clockLabel = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutes) % 60).padStart(2, '0')}`
/** 居民簿上「平常的一天」。 */
const dailyLives: Record<string, string> = {
  lin: '喜歡替熟客準備咖啡，也會找個角落安靜讀書。',
  yu: '習慣先照顧花草，再到小鎮裡採買與散步。',
  chen: '每天整理雜貨與招呼客人，閒下來會去廣場坐坐。',
  an: '喜歡書頁與安靜的下午，也會和鄰居喝杯咖啡。',
  mu: '一邊觀察小鎮，一邊尋找下一幅畫的靈感。',
  xia: '喜歡家常料理與讀書，用自己的步調過日子。',
  bo: '天還沒亮就起來揉麵團，烤好的可頌會先分給鄰居嚐。',
  mei: '每天把信件分好，沿著新舊街區一戶一戶送。',
  tie: '顧著大樓大廳的櫃台，誰家東西壞了都找他修。',
  qin: '退休後想過慢一點的日子，最常待在書屋和噴泉邊。',
  le: '背著吉他到處走，在噴泉旁和咖啡館唱自己寫的歌。',
  hai: '一早就到溪邊釣魚，把漁獲送到雜貨鋪。',
  kui: '在市集街顧手作攤，閒下來就調釉色、染毛線。',
  sen: '每天巡視松風山步道和鏡湖，提醒大家注意安全。',
  zheng: '在湖畔警察局值勤，騎腳踏車沿街巡邏、整理失物招領。',
  yong: '在湖畔消防局保養裝備，有火警或有人受困就馬上出動。',
  lun: '在東橋邊的維修站保養公共腳踏車，哪站有車壞了就趕去修，也幫警車、消防車做保養。',
  hu: '在市集街擺古董攤，笑咪咪地打聽每個人的祕密。小心他挑撥離間。',
  bao: '沒有正經工作，整天在廣場晃來晃去找人麻煩。其實有點寂寞。',
  wei: '到處拍照打卡寫部落格，當面很甜，背後卻愛造謠搏版面。',
  mi: '在咖啡館烤甜點，總是多做一份分給鄰居。',
  mayor: '由你扮演。平常會自己巡視小鎮、整理布告欄、和居民聊天；你偶爾交代他做點事，他就照著去做。',
}
/** 給鎮長的指令範例，點一下就填進去。 */
const orderExamples = () => {
  const name = (id: string, fallback: string) => definitionOf(id)?.name ?? fallback
  return ['去咖啡館看看', `${name('lin', '小霖')}去書屋看書`, '大家到噴泉集合', `跟${name('chen', '阿辰')}說番茄很好吃`, '下午三點廣場有市集', '徵求新鄰居']
}
/** 居民簿上的「平常的一天」：開新遊戲換了職業的人，照新職業的工作描述。 */
const dailyLifeOf = (id: string) => definitionOf(id)?.role !== originalOf(id)?.role ? `${workOf(id)}。` : dailyLives[id]
/** 搬來一天內的居民在居民簿上標「新搬來」。 */
const NEW_BADGE_MINUTES = 1440

/** 每隔幾秒把小鎮的進度存進瀏覽器（離開或重新整理頁面時也會存）。 */
const SAVE_INTERVAL_MS = 3000

const randomSeed = () => Math.floor(Math.random() * 0x100000000)
/** 照新遊戲設定開一座小鎮：每次種子不同，居民的偶遇與臨時行程每次都不同。 */
function startTown(project: MapProject, setup: GameSetup, story?: StoryPack | null) {
  // 一場遊戲裡每種性格只給一個人。
  const personalities = uniquePersonalities(SETUP_RESIDENT_IDS, setup.personalities)
  setPersonaChoices(personalities)
  setAiChoices(setup.ais)
  // 先套用名字和職業，主題裡的名字和每個人的主題目標才會對。
  setCast(setup.cast)
  // 小說劇場：書中角色的人設與地點的劇中名稱（沒演就清掉）；主題由劇本每天一章給。
  setStory(story ?? undefined)
  const theme = story ? null : townThemeFor(setup.theme, castDefinitions())
  return createTownSimulation(project, { seed: randomSeed(), newcomers: true, weather: true, incidents: true, personalities, gameDays: setup.gameDays, theme, cast: setup.cast, ...(story ? { story, randomIncidents: setup.story?.incidents === true } : {}) })
}

/** 接著上次存下來的小鎮：把那場遊戲的性格和 AI 分配套回去。 */
function resumeTown(simulation: TownSimulationState, setup: GameSetup) {
  setPersonaChoices(simulation.personalities ?? uniquePersonalities(SETUP_RESIDENT_IDS, setup.personalities))
  setAiChoices(setup.ais)
  setCast(simulation.cast)
  // 劇本整份存在進度裡；壞掉的就當成沒在演。
  const story = simulation.story && storyPackSchema.safeParse(simulation.story.pack).success ? simulation.story : undefined
  setStory(story?.pack)
  return story === simulation.story ? simulation : { ...simulation, story }
}

export default function TownApp({ project: baseProject }: { project: MapProject }) {
  // 現在正在看的場景（小鎮廣場或某一間屋子）。
  const [activeSceneId, setActiveScene] = useState(() => baseProject.scenes[0]?.id ?? '')
  const [setup, setSetup] = useState<GameSetup>(loadSetup)
  // 有存檔就接著上次的進度；沒有（或按了新遊戲）才從第 1 天開始。
  const [restored] = useState(() => loadTown(baseProject))
  const [simulation, setSimulation] = useState<TownSimulationState>(() => restored ? resumeTown(restored.simulation, setup) : startTown(baseProject, setup))
  // 這場的主題會在街上擺些應景的東西（例如祭典的舞台和燈籠）；模擬和畫面都用擺好的這張地圖。
  const project = useMemo(() => withThemeDecor(baseProject, simulation.theme?.id), [baseProject, simulation.theme?.id])
  const [newGameOpen, setNewGameOpen] = useState(false)
  const [endingOpen, setEndingOpen] = useState(false)
  const endingDoneRef = useRef(restored?.endingDone ?? false)
  const [simulationGeneration, setSimulationGeneration] = useState(0)
  // 進遊戲先暫停：看清楚小鎮、按「▶ 繼續」才開始過日子。
  const [paused, setPaused] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [panel, setPanel] = useState<'residents' | 'buildings' | 'journal'>('residents')
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [following, setFollowing] = useState(false)
  // 影集模式：每天一集（片頭、前情提要、片尾預告），導播自動切鏡頭，畫面下方有字幕。
  const [series, setSeries] = useState(loadSeries)
  const [director, setDirector] = useState(series)
  const [card, setCard] = useState<{ kind: 'open' | 'end'; day: number } | null>(null)
  const shownCardsRef = useRef(new Set<string>())
  const shotRef = useRef<DirectorShot | null>(null)
  const episodeRequestsRef = useRef(new Set<number>())
  const [events, setEvents] = useState<TownEvent[]>(() => restored?.events ?? [])
  const eventsRef = useRef(events)
  eventsRef.current = events
  const [aiMode, setAiMode] = useState(aiDialogue.mode)
  const [aiVersion, setAiVersion] = useState(0)
  const [arrival, setArrival] = useState<{ id: string; text: string } | null>(null)
  const [boardOpen, setBoardOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  // 在設定面板換了金鑰、模型或上限後，重新問伺服器 AI 能不能用。
  const refreshAi = useCallback(() => { void aiDialogue.checkAvailability(); void residentMinds.checkAvailability() }, [])
  const [boardDraft, setBoardDraft] = useState('')
  const [boardReply, setBoardReply] = useState<{ text: string; ok: boolean; residentIds: string[] } | null>(null)
  const boardInputRef = useRef<HTMLInputElement>(null)
  const boardReadersRef = useRef(new Set<string>())
  // 小說劇場：已經請居民想過的劇本事件（讀檔前就觸發過的，不再想一次）。
  const storyCuesRef = useRef(new Set(storyCues(simulation.story, simulation.timeMinutes).map(({ id }) => id)))
  const populationRef = useRef(simulation.residents.length)
  const [, setMindVersion] = useState(0)
  const simulationRef = useRef(simulation)
  simulationRef.current = simulation

  // AI 想好的事先檢查；可以用才放進模擬（模擬會再檢查一次並記進決策紀錄）。
  const mindActions = useMemo<MindActions>(() => ({
    applyPlan(residentId, input) {
      if (!applyResidentPlan(simulationRef.current, projectRef.current, residentId, input).plan) return false
      setSimulation((current) => applyResidentPlan(current, projectRef.current, residentId, input).state)
      return true
    },
    applyDecision(residentId, input) {
      if (!applyResidentDecision(simulationRef.current, projectRef.current, residentId, input).stop) return false
      setSimulation((current) => applyResidentDecision(current, projectRef.current, residentId, input).state)
      return true
    },
    share(residentId, input) {
      // 鎮長想讓大家知道的事，會走到布告欄貼成公告。
      if (residentId === MAYOR_ID) {
        if (!queueMayorNotice(simulationRef.current, projectRef.current, input).ok) return false
        setSimulation((current) => queueMayorNotice(current, projectRef.current, input).state)
        return true
      }
      if (!tellResident(simulationRef.current, projectRef.current, residentId, input, 'share').news) return false
      setSimulation((current) => tellResident(current, projectRef.current, residentId, input, 'share').state)
      return true
    },
    applyThought(residentId, text) {
      if (!applyResidentThought(simulationRef.current, residentId, text).thought) return false
      setSimulation((current) => applyResidentThought(current, residentId, text).state)
      return true
    },
    setAiThoughts(on) { setSimulation((current) => setAiThoughts(current, on)) },
  }), [])

  const sampledAtRef = useRef(performance.now())
  const projectRef = useRef(baseProject)
  const actionsRef = useRef(new Map<string, string>())
  const eventId = useRef(0)
  const journalSeqRef = useRef(0)
  // 接著玩：存檔裡已經記過的事不再記一次。
  const resumedRef = useRef(false)
  if (restored && !resumedRef.current) {
    resumedRef.current = true
    journalSeqRef.current = restored.simulation.journalSeq
    eventId.current = restored.events.reduce((highest, { id }) => Math.max(highest, id), 0)
    for (const resident of restored.simulation.residents) actionsRef.current.set(resident.id, resident.currentAction)
    // 重新整理時已經是晚上：今晚的片尾不再播一次（早上的片頭照樣當成「前情提要」再播）。
    if (restored.simulation.timeMinutes % 1440 >= EPISODE_END_MINUTE) shownCardsRef.current.add(`end:${dayOf(restored.simulation.timeMinutes)}`)
    for (const item of restored.simulation.news) {
      if (item.origin !== BOARD_ORIGIN) continue
      for (const [residentId, heard] of Object.entries(item.heard)) if (heard.from === BOARD_ORIGIN) boardReadersRef.current.add(`${item.id}:${residentId}`)
    }
  }
  const sheetRef = useRef<HTMLElement>(null)
  const worldRef = useRef<HTMLElement>(null)
  const sheetOpenerRef = useRef<HTMLButtonElement | null>(null)

  // 換一座小鎮或開新遊戲：小鎮從第 1 天重新開始。
  const resetTown = useCallback((fresh: TownSimulationState) => {
    sampledAtRef.current = performance.now()
    setSimulation(fresh)
    populationRef.current = fresh.residents.length
    setArrival(null)
    journalSeqRef.current = 0
    aiDialogue.reset()
    residentMinds.load(projectRef.current.projectId)
    // Reset the pose cache in the same render as the new simulation. Keying on
    // projectId alone mounts it one render early with the old paused residents.
    setSimulationGeneration((generation) => generation + 1)
    actionsRef.current.clear()
    boardReadersRef.current.clear()
    storyCuesRef.current.clear()
    setBoardReply(null)
    setEvents([])
    endingDoneRef.current = false
    setEndingOpen(false)
    shownCardsRef.current.clear()
    shotRef.current = null
    episodeRequestsRef.current.clear()
    setCard(null)
  }, [])

  useEffect(() => {
    if (projectRef.current === baseProject) return
    const sameTown = projectRef.current.projectId === baseProject.projectId
    projectRef.current = baseProject
    if (sameTown) return
    resetTown(startTown(baseProject, setup))
  }, [baseProject, setup, resetTown])

  function startNewGame(next: GameSetup, story: StoryPack | null) {
    saveSetup(next)
    clearTown()
    setSetup(next)
    resetTown(startTown(projectRef.current, next, story))
    // 新的一場遊戲：居民重新認識彼此，AI 的記憶也清空。
    residentMinds.forget()
    setSelectedId(null)
    setFollowing(false)
    setDirector(series)
    setNewGameOpen(false)
    // 新的一場也先暫停，等玩家按「▶ 繼續」。
    setPaused(true)
  }

  const halted = paused || endingOpen || newGameOpen || card !== null
  useEffect(() => {
    if (halted) return
    let previous = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = Math.min(0.5, (now - previous) / 1000) * speed
      previous = now
      sampledAtRef.current = now
      setSimulation((current) => tickTownSimulation(current, project, delta))
    // Simulation state changes at quarter-minute steps; polling twice per
    // sprite sample avoids rebuilding the React map at the animation rate.
    }, MOTION_SAMPLE_INTERVAL_MS * 2)
    return () => clearInterval(timer)
  }, [project, halted, speed])

  // 只在開發模式：給瀏覽器測試快轉小鎮時間（連續跑模擬、不畫畫面）。正式版沒有。
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const target = window as unknown as { __townFastForward?: (minutes: number) => void }
    target.__townFastForward = (minutes) => setSimulation((current) => {
      let next = current
      for (let step = 0; step < minutes / next.minutesPerSecond; step += 1) next = tickTownSimulation(next, projectRef.current, 1)
      return next
    })
    // 換一個這個時段剛好是指定天氣的種子，用來在瀏覽器裡檢查天氣畫面。
    const weatherTarget = window as unknown as { __townWeather?: (kind: WeatherKind) => boolean }
    weatherTarget.__townWeather = (kind) => {
      let found = false
      setSimulation((current) => {
        for (let seed = 1; seed < 20000; seed += 1) {
          if (weatherAt(seed, current.timeMinutes) !== kind) continue
          found = true
          return { ...current, weatherEnabled: true, weatherSeed: seed }
        }
        return current
      })
      return found
    }
    // 一直快轉到小鎮出事為止（最多三天），用來在瀏覽器裡檢查事件畫面。
    const incidentTarget = window as unknown as { __townUntilIncident?: () => void }
    incidentTarget.__townUntilIncident = () => setSimulation((current) => {
      let next = current
      for (let step = 0; step < 4320 / next.minutesPerSecond && !activeIncidents(next).length; step += 1) next = tickTownSimulation(next, projectRef.current, 1)
      return next
    })
    // 讀目前的模擬狀態（只給瀏覽器測試看）。
    const peekTarget = window as unknown as { __townPeek?: () => TownSimulationState }
    peekTarget.__townPeek = () => simulationRef.current
    return () => { delete target.__townFastForward; delete weatherTarget.__townWeather; delete incidentTarget.__townUntilIncident; delete peekTarget.__townPeek }
  }, [])

  // 居民閒聊的 AI 台詞：開啟小鎮時確認本機伺服器是否設定好金鑰。
  useEffect(() => {
    const unsubscribe = aiDialogue.subscribe(() => { setAiMode(aiDialogue.mode); setAiVersion((value) => value + 1) })
    void aiDialogue.checkAvailability()
    // 居民的思考跟著同一個 AI 開關；記憶依小鎮分開保存。
    residentMinds.setEnabledSource(() => aiDialogue.userEnabled)
    residentMinds.load(projectRef.current.projectId, restored?.simulation)
    const unsubscribeMinds = residentMinds.subscribe(() => setMindVersion((value) => value + 1))
    void residentMinds.checkAvailability()
    aiDialogue.mindSource = (residentId, partnerId, partnerName, timeMinutes) => residentMinds.musingFor(residentId, partnerId, partnerName, timeMinutes)
    aiDialogue.onLines = (lines) => {
      const current = simulationRef.current
      residentMinds.rememberChat(lines, Object.fromEntries(current.residents.map(({ id, name }) => [id, name])), current.timeMinutes)
    }
    const saveMinds = () => residentMinds.save(true)
    window.addEventListener('pagehide', saveMinds)
    return () => {
      unsubscribe(); unsubscribeMinds(); aiDialogue.reset(); aiDialogue.onLines = null; aiDialogue.mindSource = null
      window.removeEventListener('pagehide', saveMinds); saveMinds()
    }
  }, [restored])

  // 自動存檔：重新整理或關掉分頁後，下次打開接著過日子。
  const savedSimulationRef = useRef<TownSimulationState | null>(restored?.simulation ?? null)
  useEffect(() => {
    const save = () => {
      const current = simulationRef.current
      if (savedSimulationRef.current === current) return
      if (saveTown(projectRef.current, { simulation: current, events: eventsRef.current, endingDone: endingDoneRef.current })) savedSimulationRef.current = current
    }
    const saveWhenHidden = () => { if (document.visibilityState === 'hidden') save() }
    const timer = window.setInterval(save, SAVE_INTERVAL_MS)
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', saveWhenHidden)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', saveWhenHidden)
      save()
    }
  }, [])

  // 暫停時 AI 台詞停在同一句，不會自己播完。
  useEffect(() => { aiDialogue.setPaused(halted) }, [halted])

  useEffect(() => {
    // 暫停（或在選新遊戲、看結局）時不向 AI 要新的台詞和計畫；已經送出的回來了照樣收。
    if (!halted) {
      aiDialogue.observe(simulation)
      residentMinds.observe(simulation, projectRef.current, mindActions)
    }
    const updates: typeof events = []
    for (const entry of [...simulation.journal].reverse()) {
      if (entry.seq <= journalSeqRef.current) continue
      journalSeqRef.current = entry.seq
      const [first, second] = entry.residentIds
      const key = second ? chatKey(first, second, entry.time) : undefined
      updates.push({ id: ++eventId.current, residentId: first ?? '', residentIds: entry.residentIds, kind: entry.kind ?? 'event', text: entry.text, time: clockLabel(entry.time), day: Math.floor(entry.time / 1440) + 1, ref: entry.ref, chatKey: key && aiDialogue.has(key) ? key : undefined })
    }
    for (const resident of simulation.residents) {
      // 聊天已由互動紀錄寫入；聊完回到原本的事也不重複記一次。
      if (resident.interaction) continue
      if (actionsRef.current.get(resident.id) === resident.currentAction) continue
      actionsRef.current.set(resident.id, resident.currentAction)
      updates.push({ id: ++eventId.current, residentId: resident.id, residentIds: [resident.id], kind: 'action', text: `${resident.name} · ${resident.currentAction}`, time: clockLabel(simulation.timeMinutes), day: Math.floor(simulation.timeMinutes / 1440) + 1 })
    }
    // 新的在前；先排好再交給 setEvents（開發模式下更新函式會跑兩次，不能在裡面改陣列）。
    const newest = [...updates].reverse()
    if (newest.length) setEvents((previous) => [...newest, ...previous].slice(0, EVENT_LIMIT))
    // 最後一天晚上：揭曉小鎮的結局（只揭曉一次）。
    if (!endingDoneRef.current && endingDue(simulation)) { endingDoneRef.current = true; setEndingOpen(true) }
    // 有新居民搬來：在地圖上方提示一下，可以點去看看。
    if (simulation.residents.length > populationRef.current) {
      const newcomer = simulation.residents.at(-1)!
      const definition = newcomerOf(newcomer.id)
      if (definition) setArrival({ id: newcomer.id, text: `${newcomer.name}從${definition.origin}搬來了！` })
    }
    populationRef.current = simulation.residents.length
  }, [simulation, mindActions, halted])

  // 影集：早上 6 點播片頭（集名＋前情提要），晚上 10 點播片尾（本集完＋下集預告）；最後一天晚上直接揭曉結局。
  useEffect(() => {
    if (!series || card || endingOpen || newGameOpen) return
    const day = dayOf(simulation.timeMinutes)
    const minute = simulation.timeMinutes % 1440
    const shown = shownCardsRef.current
    if (minute >= EPISODE_END_MINUTE && simulation.episodes?.some((record) => record.day === day) && !endingDue(simulation) && !shown.has(`end:${day}`)) {
      shown.add(`end:${day}`)
      setCard({ kind: 'end', day })
    } else if (minute >= EPISODE_START_MINUTE && minute < EPISODE_END_MINUTE && !shown.has(`open:${day}`)) {
      shown.add(`open:${day}`)
      setCard({ kind: 'open', day })
    }
  }, [simulation, series, card, endingOpen, newGameOpen])

  // 開著 AI：一集收尾時請 AI 把前情提要、下集預告和下一集的名字寫得更像影集（沒寫好就用規則寫的）。
  useEffect(() => {
    if (aiMode !== 'on') return
    const latest = simulation.episodes?.at(-1)
    if (!latest || latest.copy || episodeRequestsRef.current.has(latest.day)) return
    episodeRequestsRef.current.add(latest.day)
    const { day } = latest
    const body = {
      ai: aiOf(MAYOR_ID), day: day + 1, title: [...latest.title].slice(0, 24).join(''),
      highlights: latest.highlights.map(recapLine), teaser: latest.teaser.slice(0, 2).map((line) => [...line].slice(0, 60).join('')),
      final: isFinalEpisode(simulationRef.current, day + 1), ...(simulationRef.current.theme ? { theme: simulationRef.current.theme.prompt.slice(0, 120) } : {}),
      ...storyStyle(simulationRef.current.story),
    }
    void townFetch('/api/mind/episode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((response) => response.ok ? response.json() as Promise<EpisodeCopy> : null).catch(() => null)
      .then((copy) => {
        if (!copy || !Array.isArray(copy.recap) || typeof copy.teaser !== 'string' || typeof copy.nextTitle !== 'string') return
        setSimulation((current) => withEpisodeCopy(current, day, { recap: copy.recap.filter((line) => typeof line === 'string'), teaser: copy.teaser, nextTitle: copy.nextTitle }))
      })
  }, [simulation.episodes, aiMode])

  // 導播：鏡頭自動跟著小鎮現在最有戲的人（自己點居民或進房屋就交回給你）。
  useEffect(() => {
    if (!series || !director || halted) return
    const shot = directorPick(simulation.residents, simulation.journal, simulation.timeMinutes, shotRef.current)
    shotRef.current = shot
    if (shot && shot.residentId !== selectedId) { setSelectedId(shot.residentId); setFollowing(true) }
  }, [simulation, series, director, halted, selectedId])

  const toggleSeries = () => {
    const next = !series
    setSeries(next)
    saveSeries(next)
    setDirector(next)
    shotRef.current = null
    if (!next) setCard(null)
  }
  const closeCard = () => {
    if (card?.kind === 'open') setPaused(false)
    setCard(null)
  }

  // 玩家的悄悄話：只告訴這位居民；之後聊天時會一個傳一個。
  const [whisper, setWhisper] = useState({ text: '', sceneId: '', hour: '' })
  function sendWhisper(residentId: string) {
    const current = simulationRef.current
    const dayStart = Math.floor(current.timeMinutes / 1440) * 1440
    const input = { text: whisper.text, sceneId: whisper.sceneId || null, at: whisper.hour ? dayStart + Number(whisper.hour) * 60 : null }
    const result = tellResident(current, projectRef.current, residentId, input)
    if (!result.news) return
    setSimulation((latest) => tellResident(latest, projectRef.current, residentId, input).state)
    residentMinds.decideNow(residentId, `剛剛有人悄悄告訴我：「${result.news.text}」`)
    setWhisper({ text: '', sceneId: '', hour: '' })
  }

  // 給鎮長的指令：鎮長自己去、請居民去、去轉告，其他的當成公告由鎮長貼到布告欄。
  function orderMayor(text: string) {
    const current = simulationRef.current
    const command = parseTownCommand(text, current.residents, current.timeMinutes)
    if (!command) return
    const preview = runTownCommand(current, projectRef.current, command)
    setBoardReply({ text: preview.reply, ok: preview.ok, residentIds: preview.residentIds })
    if (!preview.ok) return
    setSimulation((latest) => runTownCommand(latest, projectRef.current, command).state)
    setBoardDraft('')
  }
  const openBoard = useCallback(() => { setBoardOpen(true); setMobilePanelOpen(false) }, [])
  useEffect(() => { if (boardOpen) boardInputRef.current?.focus() }, [boardOpen])

  // 居民在布告欄看到公告：開著 AI 時讓他想想要不要去。
  useEffect(() => {
    for (const item of simulation.news) {
      if (item.origin !== BOARD_ORIGIN) continue
      for (const [residentId, heard] of Object.entries(item.heard)) {
        const key = `${item.id}:${residentId}`
        if (heard.from !== BOARD_ORIGIN || boardReadersRef.current.has(key)) continue
        boardReadersRef.current.add(key)
        residentMinds.decideNow(residentId, `在布告欄看到公告：「${newsTextAt(item, heard.at)}」`)
      }
    }
  }, [simulation.news])

  // 小說劇場：劇本的悄悄話與改主意觸發後，請那個人想想要不要改行程（每個事件一次；太晚就不改了）。
  useEffect(() => {
    for (const cue of storyCues(simulation.story, simulation.timeMinutes)) {
      if (storyCuesRef.current.has(cue.id)) continue
      storyCuesRef.current.add(cue.id)
      if (canDecideAt(simulation.timeMinutes)) residentMinds.decideNow(cue.residentId, cue.trigger)
    }
  }, [simulation.story, simulation.timeMinutes])

  // AI 台詞回來後，把「小鎮正在發生」裡那段聊天的引言換成實際說的第一句。
  useEffect(() => {
    if (!aiVersion) return
    setEvents((previous) => {
      let changed = false
      const next = previous.map((event) => {
        const line = event.chatKey ? aiDialogue.lineFor(event.chatKey) : undefined
        if (!line) return event
        const text = event.text.replace(/：「[^」]*」$/, `：「${line.text}」`)
        if (text === event.text) return event
        changed = true
        return { ...event, text }
      })
      return changed ? next : previous
    })
  }, [aiVersion])

  const selected = simulation.residents.find(({ id }) => id === selectedId)
  const mayor = simulation.residents.find(({ id }) => id === MAYOR_ID)
  const posts = boardPosts(simulation)
  const selectedMind = selected ? residentMinds.mindOf(selected.id) : undefined
  const neighbors = selected ? rememberedNeighbors(simulation, selected.id) : []
  const selectedPersonality = selected && simulation.personalities ? personalityFor(selected.id, simulation.personalities[selected.id]) : null
  const selectedNews = selected ? newsKnownBy(simulation, selected.id, simulation.timeMinutes) : []
  const currentHour = Math.floor((simulation.timeMinutes % 1440) / 60)
  const whisperHours = Array.from({ length: Math.max(0, 21 - (currentHour + 1)) }, (_, index) => currentHour + 1 + index)
  const selectedAiSpeech = selected ? aiDialogue.speechFor(selected.id) : undefined
  const selectedSpeech = selected ? (selectedAiSpeech !== undefined ? selectedAiSpeech : activeSpeech(selected.speech, simulation.timeMinutes)) : null
  useEffect(() => {
    if (following && selected && selected.sceneId !== activeSceneId) setActiveScene(selected.sceneId)
  }, [following, selected, activeSceneId, setActiveScene])

  useEffect(() => {
    if (mobilePanelOpen) sheetRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    else if (sheetOpenerRef.current) {
      if (sheetOpenerRef.current.getClientRects().length) sheetOpenerRef.current.focus()
      else worldRef.current?.focus()
    }
  }, [mobilePanelOpen])

  // 寬螢幕（≥1180px）改成三欄：左邊今日動態、中間地圖、右邊居民。
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1180px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1180px)')
    const update = () => setWide(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const query = window.matchMedia('(min-width: 901px)')
    const close = () => { if (query.matches) setMobilePanelOpen(false) }
    query.addEventListener('change', close)
    return () => query.removeEventListener('change', close)
  }, [])

  const enterScene = useCallback((id: string) => {
    if (!project.scenes.some((scene) => scene.id === id)) return
    setFollowing(false)
    setDirector(false)
    setActiveScene(id)
    setMobilePanelOpen(false)
  }, [project, setActiveScene])
  const selectResident = useCallback((id: string) => {
    setSelectedId(id)
    setFollowing(true)
    setDirector(false)
    setPanel('residents')
    setMobilePanelOpen(false)
  }, [])
  const outdoor = project.scenes.find(({ kind }) => kind === 'outdoor')!
  // 字幕：鏡頭上的人和正在跟他說話的人，說了什麼。
  const speechOf = (resident: TownSimulationState['residents'][number]) => {
    const line = aiDialogue.speechFor(resident.id)
    return line !== undefined ? line : activeSpeech(resident.speech, simulation.timeMinutes)
  }
  const partner = selected?.interaction ? simulation.residents.find(({ id }) => id === selected.interaction!.partnerId) : undefined
  const subtitles = (selected && selected.sceneId === activeSceneId ? [selected, ...(partner && partner.sceneId === selected.sceneId ? [partner] : [])] : [])
    .map((resident) => ({ id: resident.id, name: resident.name, text: speechOf(resident) }))
    .filter((line): line is { id: string; name: string; text: string } => Boolean(line.text))
  const cardRecord = card ? simulation.episodes?.find((record) => record.day === card.day) : undefined
  const cardProps = !card ? null : card.kind === 'open'
    ? { kind: 'open' as const, number: card.day + 1, title: episodeTitle(simulation, card.day), final: isFinalEpisode(simulation, card.day), lines: recapOf(simulation.episodes?.find((record) => record.day === card.day - 1)), theme: simulation.theme }
    : cardRecord ? { kind: 'end' as const, number: card.day + 1, title: cardRecord.title, final: isFinalEpisode(simulation, card.day), lines: teaserOf(cardRecord), nextTitle: (simulation.story ? '' : cardRecord.copy?.nextTitle) || cardRecord.nextTitle, nextFinal: isFinalEpisode(simulation, card.day + 1), theme: simulation.theme } : null
  const scene = project.scenes.find(({ id }) => id === activeSceneId) ?? outdoor
  const rooms = project.scenes.filter(({ kind }) => kind === 'indoor')
  // 房屋簿只列一樓，樓上的人也算在同一棟。
  const lobbies = new Set(apartmentFloors.filter(({ level }) => level === 1).map(({ sceneId }) => sceneId))
  const houses = rooms.filter(({ id, portals }) => isTowerScene(id) ? lobbies.has(id) : !portals.some((portal) => portal.id.endsWith('-stairs-down')))
  const groundId = scene.portals.find(({ id }) => id.endsWith('-stairs-down'))?.targetSceneId ?? scene.id
  const upperId = houses.find(({ id }) => id === groundId)?.portals.find(({ id }) => id.endsWith('-stairs-up'))?.targetSceneId
  const houseCount = houses.length
  const towerLevel = towerLevelOf(scene.id)
  const sceneTower = towerOf(scene.id)
  const present = simulation.residents.filter(({ sceneId }) => sceneId === scene.id)

  const today = Math.floor(simulation.timeMinutes / 1440) + 1
  const residentNames = simulation.residents.map(({ id, name }) => `${name}=${id}`).join('|')
  const mark = useMemo(() => createMarker(
    new Map(residentNames.split('|').map((pair) => pair.split('=') as [string, string]).map(([name, id]) => [name, id])),
    [...project.scenes.map(({ name }) => name), ...LANDMARKS],
  ), [residentNames, project.scenes])
  const selectDigest = (item: DigestItem) => { if (item.residentId) selectResident(item.residentId); else openBoard() }
  const sideContent = <>
    <div className="town-notebook-tabs" role="tablist" aria-label="小鎮手冊">
      <button role="tab" aria-selected={panel === 'residents'} onClick={() => setPanel('residents')}>居民簿 <span>{simulation.residents.length}</span></button>
      <button role="tab" aria-selected={panel === 'buildings'} onClick={() => setPanel('buildings')}>房屋簿 <span>{houseCount}</span></button>
      <button role="tab" aria-selected={panel === 'journal'} onClick={() => setPanel('journal')}>日誌</button>
    </div>
    <div className="town-notebook-content">
      {panel === 'residents' ? <>
        <p className="town-panel-intro">每個人，都有自己的日常。<small>點選居民，跟著他看看小鎮。</small></p>
        <div className="resident-list">{simulation.residents.map((resident) => <button key={resident.id} aria-label={`觀看${resident.name}`} aria-pressed={selectedId === resident.id} onClick={() => selectResident(resident.id)} className="resident-card" style={{ '--resident-color': residentColor(resident.id) } as CSSProperties} data-resident-id={resident.id} data-scene-id={resident.sceneId} data-position={`${resident.position.x},${resident.position.y}`} data-activity={resident.activity}>
          <span className="resident-portrait"><img src={getTownSprite(resident.spriteId)} alt="" /></span>
          <span className="resident-copy"><strong>{resident.name}<em className="resident-ai-tag" data-ai={aiOf(resident.id)} title={aiOf(resident.id) === 'claude' ? '由 Claude 思考' : '由 DeepSeek 思考'}>{AI_TAGS[aiOf(resident.id)]}</em><small>{roleLabels[resident.role]}</small>{resident.arrivedAt !== undefined && simulation.timeMinutes - resident.arrivedAt < NEW_BADGE_MINUTES && <em className="resident-new-badge">新搬來</em>}{resident.id === MAYOR_ID && <em className="resident-you-badge">你</em>}</strong><span>{resident.currentAction}</span><small>{project.scenes.find(({ id }) => id === resident.sceneId)?.name ?? '小鎮'}</small></span>
          <span className={`resident-state-dot ${resident.activity}`} aria-hidden="true" />
        </button>)}</div>
        {selected && <div className="resident-story"><span>認識 {selected.name}{<em className="resident-ai-badge" data-ai={aiOf(selected.id)} title="這位居民的想法和說的話由這一家 AI 寫（有設定金鑰時）">{aiOf(selected.id) === 'claude' ? '[C] Claude' : '[D] DeepSeek'}</em>}</span>
          {selectedPersonality && <p className="resident-personality"><b>{selectedPersonality.emoji} {selectedPersonality.name}</b>{selectedPersonality.summary}{[...traitTags(selectedPersonality.traits), ...(sleepTag(selectedPersonality.id) ? [`🌙 ${sleepTag(selectedPersonality.id)}`] : [])].map((tag) => <i key={tag}>{tag}</i>)}</p>}
          <p>{dailyLifeOf(selected.id)}</p><small>家在 {project.scenes.find(({ id }) => id === selected.homeSceneId)?.name ?? '小鎮'}{selected.arrivedAt !== undefined && ` · 第 ${Math.floor(selected.arrivedAt / 1440) + 1} 天從${newcomerOf(selected.id)?.origin ?? '外地'}搬來`}</small>
          <div className="resident-friends" aria-label={`${selected.name}的鄰里關係`}><b>最要好的鄰居</b>{simulation.residents.filter(({ id }) => id !== selected.id)
            .map((other) => ({ other, value: friendshipOf(simulation, selected.id, other.id) }))
            .sort((left, right) => right.value - left.value).slice(0, 3)
            .map(({ other, value }) => <button key={other.id} onClick={() => selectResident(other.id)} aria-label={`觀看${other.name}，${friendshipLabel(value)}`} data-friendship={value}>
              <span>{other.name}</span><small>{friendshipLabel(value)}</small><i style={{ width: `${value}%` }} aria-hidden="true" />
            </button>)}</div>
          <details className="resident-history" key={selected.id}>
            <summary>共同回憶（{neighbors.length}）</summary>
            <div>
              {!neighbors.length && <span>還沒有共同回憶</span>}
              {neighbors.map(other => <button key={other.id} onClick={() => selectResident(other.id)} aria-label={`查看居民${other.name}`}>
                <b>{other.name} · {friendshipLabel(friendshipOf(simulation, selected.id, other.id))}</b>
                {memoryLine(simulation, selected.id, other)}
              </button>)}
            </div>
          </details>
          <div className="resident-mind" data-testid="resident-mind" aria-label={`${selected.name}心裡想的事`}>
            {selectedMind && (selectedMind.thought || selectedMind.reflections.length > 0 || selectedMind.lastDecision) && <>
              <b>心裡想的</b>
              {selectedMind.thought && <p className="resident-thought">「{selectedMind.thought}」{selectedMind.mood && <small>心情：{selectedMind.mood}</small>}</p>}
              {selectedMind.lastDecision && selectedMind.lastDecision.day === residentMinds.lifeDayAt(simulation.timeMinutes) && <p className="resident-decision" data-changed={selectedMind.lastDecision.changed}>
                <small>{selectedMind.lastDecision.clock} {selectedMind.lastDecision.changed ? '改變主意' : '想了想，照原本的安排'}</small>{selectedMind.lastDecision.text}
              </p>}
              {selectedMind.plan && selectedMind.plan.day === residentMinds.lifeDayAt(simulation.timeMinutes) && <ol className="resident-plan" aria-label="今天的計畫">{selectedMind.plan.stops.map((stop, index) =>
                <li key={index} aria-current={!selected.impulse && selected.plan && selected.plan.index % selected.plan.stops.length === index && selected.plan.started ? 'step' : undefined} title={stop.note}>
                  <span>{stop.action}</span><small>{stop.place}{stop.meet ? ` · 想見${stop.meet}` : ''}</small>
                </li>)}</ol>}
              {(() => {
                // 劇場裡今天的劇本目標排第一個。
                const script = scriptGoalOf(simulation.story, selected.id, dayOf(simulation.timeMinutes))
                const goals = [...(script ? [script] : []), ...selectedMind.goals.filter((goal) => goal !== script)]
                return goals.length > 0 && <p className="resident-goals"><small>{script ? '劇本與想做的事' : '想做的事'}</small>{goals.join('、')}</p>
              })()}
              {selectedMind.reflections.length > 0 && <div className="resident-reflections"><small>最近的心得</small>{selectedMind.reflections.slice(-2).reverse().map((reflection, index) => <p key={index}>第 {reflection.day} 天 · {reflection.text}</p>)}</div>}
            </>}
            {selectedNews.length > 0 && <div className="resident-news" aria-label={`${selected.name}知道的消息`}><small>知道的消息</small><ul>{selectedNews.slice(0, 3).map((item) => {
              const from = item.heard[selected.id]?.from
              const source = from === 'player' ? '你悄悄告訴的' : from === selected.id ? '自己想分享的' : `聽${simulation.residents.find(({ id }) => id === from)?.name ?? '鄰居'}說的`
              const where = item.sceneId ? ` · ${project.scenes.find(({ id }) => id === item.sceneId)?.name ?? ''}` : ''
              const when = item.at !== null ? ` · ${clockLabel(item.at)}` : ''
              return <li key={item.id} data-news-id={item.id}>{newsTextAt(item, simulation.timeMinutes)}<small>{source}{where}{when} · {Object.keys(item.heard).length} 人知道</small></li>
            })}</ul></div>}
            {selected.id === MAYOR_ID ? <button className="mayor-order-open" onClick={openBoard}>給鎮長下指令</button>
            : <form className="resident-whisper" onSubmit={(event) => { event.preventDefault(); sendWhisper(selected.id) }}>
              <label htmlFor="resident-whisper-text">對{selected.name}說悄悄話</label>
              <input id="resident-whisper-text" maxLength={40} value={whisper.text} placeholder="例如：下午三點廣場有市集" onChange={(event) => setWhisper((value) => ({ ...value, text: event.target.value }))} />
              <div>
                <select aria-label="跟哪裡有關" value={whisper.sceneId} onChange={(event) => setWhisper((value) => ({ ...value, sceneId: event.target.value }))}>
                  <option value="">不指定地點</option>{project.scenes.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                </select>
                <select aria-label="今天幾點" value={whisper.hour} onChange={(event) => setWhisper((value) => ({ ...value, hour: event.target.value }))}>
                  <option value="">不指定時間</option>{whisperHours.map((hour) => <option key={hour} value={hour}>今天 {String(hour).padStart(2, '0')}:00</option>)}
                </select>
              </div>
              <button type="submit" disabled={!whisper.text.trim()}>悄悄告訴{selected.name}</button>
            </form>}
          </div>
        </div>}
      </> : panel === 'journal' ? <>
        <p className="town-panel-intro">每個人做了什麼、心裡在想什麼。<small>點上面的名字只看那個人；點一則可以跟著他。</small></p>
        <JournalPanel events={events} residents={simulation.residents} personalities={simulation.personalities} mindOf={(id) => residentMinds.mindOf(id)} lifeDay={residentMinds.lifeDayAt(simulation.timeMinutes)} onSelectResident={selectResident} mark={mark} />
      </> : <>
        <p className="town-panel-intro">推開門，是另一段生活。<small>每棟房屋都有獨立空間與家具。</small></p>
        <div className="house-list">{houses.map((room) => {
          const building = townBuildings.find(({ sceneId }) => sceneId === room.id)
          const capacity = homeCapacity[room.id]
          const tenants = simulation.residents.filter(({ homeSceneId }) => homeSceneId === room.id)
          const tower = lobbies.has(room.id) ? towerOf(room.id) : undefined
          const upstairs = room.portals.find(({ id }) => id.endsWith('-stairs-up'))?.targetSceneId
          const inside = simulation.residents.filter(({ sceneId }) => tower ? towerOf(sceneId) === tower : sceneId === room.id || sceneId === upstairs).length
          return <div key={room.id} className="house-entry">
            <button className="house-card" data-scene-id={room.id} onClick={() => enterScene(room.id)} aria-label={`進入${room.name}`}>
              {building && <img src={getTownSprite(building.assetId)} alt="" />}
              <span><strong>{room.name}</strong><small>{building?.subtitle ?? '獨立室內空間'}</small>
                {capacity !== undefined && <small className="house-tenants">{tenants.length ? `住著 ${tenants.map(({ name }) => name).join('、')}` : '還沒有人住'}{capacity > tenants.length ? ` · 空房 ${capacity - tenants.length}` : ' · 住滿了'}</small>}
                <em>{inside} 位居民在{tower ? '大樓裡' : '這裡'}</em></span><b aria-hidden="true">↗</b>
            </button>
            {tower && <div className="tower-units" aria-label={`${room.name.replace(/ 1F 大廳$/, '')}住戶`}>{apartmentUnits.filter((unit) => unit.tower === tower && project.scenes.some(({ id }) => id === unit.sceneId)).map((unit) => {
              const people = simulation.residents.filter(({ homeSceneId }) => homeSceneId === unit.sceneId)
              return <button key={unit.sceneId} data-scene-id={unit.sceneId} data-vacant={!people.length} onClick={() => enterScene(unit.sceneId)} aria-label={`進入${unit.name}${people.length ? `，住著${people.map(({ name }) => name).join('、')}` : '，空房'}`}>
                <b>{unit.number}</b><small>{people.length ? people.map(({ name }) => name).join('、') : '空房'}</small>
              </button>
            })}</div>}
          </div>
        })}</div>
      </>}
    </div>
    {!wide && panel !== 'journal' && <div className="town-journal"><span className="town-kicker">小鎮正在發生<button className="town-journal-more" onClick={() => setPanel('journal')}>看完整日誌 ›</button></span>{todayDigest(events, today).slice(0, 3).map((item) => <DigestLine key={item.id} item={item} onSelect={selectDigest} mark={mark} />)}</div>}
  </>

  return <>
    <div className="town-experience" data-testid="town-experience">
    <div className="town-page" inert={mobilePanelOpen ? true : undefined} aria-hidden={mobilePanelOpen || undefined}>
      <header className="town-header">
        <div className="town-brand"><span><WorkshopIcon name="town" /></span><div><small>A LITTLE LIFE OF ITS OWN</small><h1>{project.name}</h1></div></div>
        <div className="town-clock"><span aria-hidden="true">{simulation.timeMinutes % 1440 >= 420 && simulation.timeMinutes % 1440 < 1080 ? '☀' : '☾'}</span><div><small>第 {Math.floor(simulation.timeMinutes / 1440) + 1} 天{simulation.gameDays ? (Math.floor(simulation.timeMinutes / 1440) < simulation.gameDays ? ` / ${simulation.gameDays}` : ' · 結局後') : ''}</small><time data-testid="town-clock">{clockLabel(simulation.timeMinutes)}</time></div>{simulation.weather && <span className="town-weather" data-weather={simulation.weather} title={`天氣：${weatherInfo[simulation.weather].label}`} aria-label={`天氣：${weatherInfo[simulation.weather].label}`}><img src={getTownSprite(`weather-${simulation.weather}`)} alt="" /><span className="town-weather-label">{weatherInfo[simulation.weather].label}</span></span>}{simulation.theme && <span className="town-theme" title={`這場的主題：${simulation.theme.name}\n${simulation.theme.prompt}`} aria-label={`這場的主題：${simulation.theme.name}`}>{simulation.theme.emoji}<span className="town-theme-label">{simulation.theme.name}</span></span>}</div>
        <div className="town-time-controls" aria-label="小鎮時間"><button onClick={() => setPaused((value) => !value)} aria-label={paused ? '繼續小鎮時間' : '暫停小鎮時間'}>{paused ? '▶ 繼續' : 'Ⅱ 暫停'}</button><button aria-label="調整小鎮速度" onClick={() => setSpeed((value) => value === 1 ? 2 : value === 2 ? 4 : 1)}>{speed}×</button><button className="town-series-toggle" aria-pressed={series} onClick={toggleSeries} title="影集模式：每天一集，有片頭、前情提要、下集預告，導播自動切鏡頭，畫面下方有字幕">📺<span className="town-series-label"> 影集</span> {series ? '開' : '關'}</button><button className="town-ai-toggle" data-ai-mode={aiMode} disabled={aiMode === 'unavailable' || aiMode === 'checking'} aria-pressed={aiMode === 'on'} onClick={() => aiDialogue.setEnabled(aiMode !== 'on')} title={aiMode === 'unavailable' ? '尚未設定 Claude API 金鑰（或已達花費上限）：點右上角「AI 設定」。居民先用內建台詞與固定作息' : '居民的閒聊、反思與每日計畫由 Claude 即時生成；模型與花費在右上角「AI 設定」'}>AI<span className="town-ai-long"> 對話</span> {aiMode === 'on' ? '開' : aiMode === 'off' ? '關' : aiMode === 'checking' ? '…' : '未設定'}</button></div>
        <button className="town-order-button" aria-expanded={boardOpen} onClick={() => boardOpen ? setBoardOpen(false) : openBoard()}><span aria-hidden="true">✎</span>給鎮長下指令</button>
        <button className="town-new-game-button" aria-label="開新遊戲" aria-haspopup="dialog" onClick={() => setNewGameOpen(true)} title="替居民挑性格，開始新的一場"><span aria-hidden="true">🎲</span><span className="town-new-game-label">開新遊戲</span></button>
        <button className="town-settings-button" aria-expanded={settingsOpen} aria-haspopup="dialog" data-ai-mode={aiMode} onClick={() => setSettingsOpen((open) => !open)} title="AI 設定：金鑰、模型與花費"><span aria-hidden="true">⚙</span><span className="town-settings-label">AI 設定</span></button>
        {settingsOpen && <AiSettingsPanel onClose={closeSettings} onChanged={refreshAi} />}
      </header>
      <div className="town-content" data-wide={wide || undefined}>
        {wide && <TownToday events={events} day={today} weather={simulation.weather} incidents={activeIncidents(simulation)} residents={simulation.residents} mark={mark} onSelect={selectDigest} onOpenJournal={() => setPanel('journal')} />}
        <main className="town-world" ref={worldRef} tabIndex={-1}>
          {arrival && <div className="town-arrival" role="status"><span aria-hidden="true">✉</span><p><strong>新鄰居搬來了</strong>{arrival.text}</p><button onClick={() => { selectResident(arrival.id); setArrival(null) }}>去看看</button><button className="town-arrival-close" aria-label="關閉搬家通知" onClick={() => setArrival(null)}>×</button></div>}
          <div className="town-location"><div><span className="town-kicker">{scene.kind === 'outdoor' ? '街道上的日常' : '屋簷下的生活'}</span><h2>{scene.name}</h2></div>
            {upperId && <nav className="town-floor-nav" aria-label="房屋樓層">
              {[groundId, upperId].map((id, index) => <button key={id} aria-current={scene.id === id ? 'page' : undefined} onClick={() => enterScene(id)}>{index + 1}F</button>)}
            </nav>}
            {towerLevel !== undefined && <nav className="town-floor-nav" aria-label={`${apartmentFloors.find(({ tower }) => tower === sceneTower)?.towerName ?? '大樓'}樓層`}>{[...apartmentFloors].reverse().filter(({ sceneId, tower }) => tower === sceneTower && project.scenes.some(({ id }) => id === sceneId)).map((floor) =>
              <button key={floor.sceneId} aria-current={floor.level === towerLevel ? 'page' : undefined} onClick={() => enterScene(floor.sceneId)}>{floor.level}F</button>)}</nav>}{scene.kind === 'indoor' ? <button onClick={() => enterScene(outdoor.id)}>← 回到小鎮</button> : <span className="town-population">{houseCount} 間房屋 · {simulation.residents.length} 位居民</span>}</div>
          {boardOpen && <section className="mayor-orders" aria-label="給鎮長的指令" onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); setBoardOpen(false) } }}>
            <header><span className="mayor-orders-portrait"><img src={getTownSprite('npc-mayor')} alt="" /></span><div><strong>給鎮長的指令</strong><small>{mayor ? `鎮長現在：${mayor.currentAction} · ${project.scenes.find(({ id }) => id === mayor.sceneId)?.name ?? ''}` : '小鎮還沒有鎮長'}</small></div>
              <button className="mayor-orders-close" aria-label="關閉指令面板" onClick={() => setBoardOpen(false)}>×</button></header>
            <form onSubmit={(event) => { event.preventDefault(); orderMayor(boardDraft) }}>
              <label htmlFor="mayor-order-text">想請鎮長做什麼？<span aria-hidden="true">{boardDraft.length} / 40</span></label>
              <div><input id="mayor-order-text" ref={boardInputRef} maxLength={40} value={boardDraft} placeholder="例如：大家到噴泉集合" onChange={(event) => setBoardDraft(event.target.value)} />
                <button type="submit" disabled={!boardDraft.trim()}>交代</button></div>
            </form>
            <div className="mayor-orders-examples" aria-label="指令範例">
              <strong>快捷指令</strong>
              {orderExamples().map((example) => <button key={example} type="button" aria-pressed={boardDraft === example} onClick={() => { setBoardDraft(example); boardInputRef.current?.focus() }}>{example}</button>)}
            </div>
            {boardReply && <p className="mayor-orders-reply" role="status" data-ok={boardReply.ok}>{boardReply.text}{boardReply.residentIds.length > 0 && boardReply.residentIds.length <= 3 && boardReply.residentIds.map((id) => {
              const resident = simulation.residents.find((item) => item.id === id)
              return resident && <button key={id} type="button" onClick={() => selectResident(id)}>看{resident.name}</button>
            })}</p>}
            <p className="mayor-orders-help">沒點名時鎮長會親自前往。輸入「○○去書屋」可指派居民，「跟○○說…」可請鎮長轉告。其他內容會貼到噴泉旁的布告欄。</p>
            {(posts.length > 0 || simulation.pendingNotices.length > 0) && <div className="mayor-orders-board"><small>布告欄上的公告</small><ul aria-label="布告欄上的公告">
              {simulation.pendingNotices.map(({ input, queuedAt }) => <li key={`pending-${queuedAt}-${input.text}`} data-pending="true">{input.text}<small>鎮長正拿去貼</small></li>)}
              {[...posts].reverse().map((post) => {
                const readers = Object.keys(simulation.news.find(({ id }) => id === post.newsId)?.heard ?? {}).filter((id) => id !== post.by).length
                return <li key={post.id} data-post-id={post.id}>{newsTextAt({ text: post.text, createdAt: post.postedAt }, simulation.timeMinutes)}<small>{Math.floor(post.postedAt / 1440) < Math.floor(simulation.timeMinutes / 1440) ? '昨天 ' : ''}{clockLabel(post.postedAt)} 貼上 · {readers ? `${readers} 位居民知道了` : '還沒有人看到'}</small></li>
              })}
            </ul></div>}
          </section>}
          <TownCanvas key={simulationGeneration} scene={scene} residents={simulation.residents} board={posts} weather={simulation.weather} incidents={activeIncidents(simulation)} vehicles={simulation.vehicles} bikes={simulation.bikes} brokenBikes={simulation.brokenBikes} onOpenBoard={openBoard} motionClock={{ timeMinutes: simulation.timeMinutes, remainderMinutes: simulation.remainderMinutes, minutesPerSecond: simulation.minutesPerSecond, speed, running: !halted, sampledAt: sampledAtRef.current }} selectedId={selectedId} onSelectResident={selectResident} onEnter={enterScene}>
            {series && subtitles.length > 0 && !card && <div className="town-subtitles" aria-live="polite" data-testid="town-subtitles">{subtitles.map((line) => <p key={line.id}><b>{line.name}</b>「{line.text}」</p>)}</div>}
            {card && cardProps && <EpisodeCard {...cardProps} onContinue={closeCard} />}
          </TownCanvas>
          <div className="town-observation" data-testid="town-observation">
            {selected ? <><img src={getTownSprite(selected.spriteId)} alt="" /><div><strong>{following ? '正在跟隨' : '正在關注'} · {selected.name}</strong><span>{selectedSpeech ? `「${selectedSpeech}」` : `${selected.currentAction} · ${project.scenes.find(({ id }) => id === selected.sceneId)?.name ?? ''}`}</span></div><button onClick={() => { setFollowing((value) => !value); setDirector(false) }}>{following ? '停止跟隨' : '跟隨居民'}</button></> : <><span className="town-observation-icon">✦</span><div><strong>{paused ? '時間暫停，細看每一個角落。' : '小鎮的一天，正在慢慢展開。'}</strong><span>{present.length} 位居民在這裡 · 點選房屋或居民，開始觀看。</span></div></>}
            {series && <button className="town-director-toggle" aria-pressed={director} onClick={() => { setDirector((value) => !value); shotRef.current = null }} title="導播會自動把鏡頭切到現在最有戲的人；自己點居民或進房屋就會交回給你">{director ? '🎬 導播中' : '🎬 交給導播'}</button>}
          </div>
        </main>
        <aside className="town-notebook" aria-label="居民與房屋">{sideContent}</aside>
      </div>
      <footer className="town-footer"><span>晨光、鄰里，還有每一天的小事。</span><span>{paused ? '時間已暫停' : '居民自主生活中'}<i className={paused ? 'paused' : ''} /></span></footer>
      <nav className="town-mobile-nav" aria-label="小鎮導覽"><button onClick={() => enterScene(outdoor.id)}><WorkshopIcon name="town" />小鎮</button><button onClick={(event) => { sheetOpenerRef.current = event.currentTarget; setPanel('residents'); setMobilePanelOpen(true) }}><WorkshopIcon name="object" />居民</button><button onClick={(event) => { sheetOpenerRef.current = event.currentTarget; setPanel('buildings'); setMobilePanelOpen(true) }}><WorkshopIcon name="layers" />房屋</button><button onClick={(event) => { sheetOpenerRef.current = event.currentTarget; setPanel('journal'); setMobilePanelOpen(true) }}><WorkshopIcon name="assets" />日誌</button><button onClick={openBoard}><WorkshopIcon name="tools" />指令</button></nav>
    </div>
    {mobilePanelOpen && <div className="town-sheet-backdrop" onMouseDown={() => setMobilePanelOpen(false)}><section ref={sheetRef} className="town-mobile-sheet" role="dialog" aria-modal="true" aria-label="小鎮手冊" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); setMobilePanelOpen(false) }
      if (event.key !== 'Tab') return
      const elements = Array.from(sheetRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
      const first = elements[0], last = elements.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }}><button className="town-sheet-close" aria-label="關閉小鎮手冊" onClick={() => setMobilePanelOpen(false)}>關閉 ×</button>{sideContent}</section></div>}
    {newGameOpen && <NewGamePanel initial={setup} onStart={startNewGame} onClose={() => setNewGameOpen(false)} />}
    {endingOpen && <EndingPanel simulation={simulation} onContinue={() => setEndingOpen(false)} onNewGame={() => { setEndingOpen(false); setNewGameOpen(true) }} />}
  </div></>
}
