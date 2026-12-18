import { expect, test } from '@playwright/test'
import { captureUnhandledErrors, mockQuietAi, openTown } from './helpers'

const captureDirectory = process.env.TOWN_CAPTURE_DIR ?? 'artifacts/town/after'

for (const [device, width, height] of [['desktop', 1440, 900], ['tablet', 768, 1024], ['mobile', 390, 844]] as const) {
  test(`${device}: explores an independent town and every furnished house`, async ({ page }) => {
    // This walkthrough captures six interiors, then verifies the editor round trip.
    test.setTimeout(60000)
    const errors = captureUnhandledErrors(page)
    await page.setViewportSize({ width, height })
    await openTown(page)
    await expect(page.getByRole('heading', { name: '晨光小鎮', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
    await page.waitForLoadState('networkidle')
    await expect.poll(() => page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })) ).toEqual({ width, height })
    await page.screenshot({ path: `${captureDirectory}/${device}.png` })
    const canvas = page.locator('.town-canvas')
    expect((await canvas.boundingBox())!.height).toBeGreaterThan(320)
    for (const [id, name] of [
      ['cafe-interior', '小麥咖啡館'], ['market-interior', '山谷雜貨鋪'], ['library-interior', '森林書屋'],
      ['florist-interior', '花房工坊'], ['home-hill', '山坡小屋'], ['home-river', '溪畔小屋'],
      ['home-pine', '松林小屋'], ['apartment-lobby', '晨光大樓 1F 大廳'],
    ]) {
      if (width <= 900) await page.getByRole('button', { name: '房屋', exact: true }).click()
      else await page.getByRole('tab', { name: '房屋簿', exact: false }).click()
      await page.getByRole('button', { name: `進入${name}`, exact: true }).click()
      await expect(canvas).toHaveAttribute('data-scene-id', id)
      await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible()
      if (id === 'home-hill' || id === 'cafe-interior') {
        const floors = page.getByRole('navigation', { name: '房屋樓層' })
        await floors.getByRole('button', { name: '2F' }).click()
        await expect(canvas).toHaveAttribute('data-scene-id', `${id}-2f`)
        await floors.getByRole('button', { name: '1F' }).click()
        await expect(canvas).toHaveAttribute('data-scene-id', id)
      }
      if (device === 'desktop') {
        await page.waitForLoadState('networkidle')
        await page.screenshot({ path: `${captureDirectory}/${id}.png` })
      }
      await page.getByRole('button', { name: '回到小鎮', exact: false }).click()
      await expect(canvas).toHaveAttribute('data-scene-id', 'town-square')
    }
    if (width <= 900) {
      const opener = page.getByRole('button', { name: '居民', exact: true })
      await opener.click()
      const close = page.getByRole('button', { name: '關閉小鎮手冊', exact: true })
      await expect(close).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(close).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(opener).toBeFocused()
    }
    await expect(page.getByTestId('town-experience')).toBeVisible()
    await expect(canvas.locator('canvas').first()).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('residents act autonomously, enter rooms, can be followed, and pause', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  const lin = page.locator('.town-notebook [data-resident-id="lin"]')
  await page.getByRole('button', { name: '觀看小霖', exact: true }).click()
  await expect(page.getByTestId('town-observation')).toContainText('正在跟隨 · 小霖')
  await expect(lin).toHaveAttribute('data-scene-id', 'cafe-interior', { timeout: 15000 })
  await expect(page.locator('.town-canvas')).toHaveAttribute('data-scene-id', 'cafe-interior')
  await expect(lin).toHaveAttribute('data-activity', 'working', { timeout: 15000 })
  await expect(lin).toContainText('沖泡咖啡')
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  const pausedClock = await page.getByTestId('town-clock').textContent()
  const pausedPosition = await lin.getAttribute('data-position')
  await page.waitForTimeout(700)
  expect(await page.getByTestId('town-clock').textContent()).toBe(pausedClock)
  expect(await lin.getAttribute('data-position')).toBe(pausedPosition)
  await page.screenshot({ path: `${captureDirectory}/follow-resident.png` })
  await page.getByRole('button', { name: '繼續小鎮時間', exact: true }).click()
  await expect(page.getByTestId('town-clock')).not.toHaveText(pausedClock!)
  expect(errors).toEqual([])
})

test('a house can be entered by clicking its actual map image', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.waitForLoadState('networkidle')
  const canvas = page.locator('.town-canvas')
  const box = await canvas.boundingBox()
    const image = await page.locator('.town-canvas canvas').first().evaluate(() => {
      const stage = (window as unknown as { Konva: { stages: Array<{ find(selector: string): Array<{ image(): HTMLImageElement; getClientRect(): { x: number; y: number; width: number; height: number } }> }> } }).Konva.stages[0]
      return stage.find('Image').find((node) => node.image().src.includes('town-cafe'))?.getClientRect()
    })
    expect(image).toBeTruthy()
    await page.mouse.click(box!.x + image!.x + image!.width / 2, box!.y + image!.y + image!.height * 0.3)
  await expect(canvas).toHaveAttribute('data-scene-id', 'cafe-interior')
})

for (const width of [1440, 390]) {
  test(`${width}px: clicking a resident on the map starts watching that resident`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await openTown(page)
    await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '放大地圖', exact: true }).click()
    await page.getByRole('button', { name: '放大地圖', exact: true }).click()
    const resident = await page.evaluate(() => {
      type Shape = { name(): string; getParent(): Shape | null }
      const stage = (window as unknown as { Konva: { stages: Array<{ width(): number; height(): number; findOne(selector: string): { getClientRect(): { x: number; y: number; width: number; height: number } } | undefined; getIntersection(point: { x: number; y: number }): Shape | null }> } }).Konva.stages[0]
      for (const card of document.querySelectorAll('.town-notebook .resident-card')) {
        const id = card.getAttribute('data-resident-id')!
        const bounds = stage.findOne(`.resident-${id}`)?.getClientRect()
        if (!bounds) continue
        for (const fy of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95]) for (const fx of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95]) {
          const point = { x: bounds.x + bounds.width * fx, y: bounds.y + bounds.height * fy }
          const shape = stage.getIntersection(point)
          let parent: Shape | null = shape
          while (parent && !parent.name().split(' ').includes(`resident-${id}`)) parent = parent.getParent()
          if (parent) return { id, point }
        }
      }
      return null
    })
    expect(resident).toBeTruthy()
    await page.locator('.town-canvas canvas').first().click({ position: resident!.point, force: true })
    await expect(page.getByTestId('town-observation')).toContainText(/正在跟隨 · (小霖|阿雨|阿辰|小安|小沐|小夏)/)
  })
}

test('residents meet each other: friendships are listed and chats show what they talk about', async ({ page }) => {
  test.setTimeout(120000)
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.getByRole('button', { name: '觀看小霖', exact: true }).click()
  const friends = page.locator('.resident-friends > button')
  await expect(friends).toHaveCount(3)
  await expect(friends.first()).toHaveAttribute('data-friendship', /\d+/)
  await friends.first().click()
  await expect(page.getByTestId('town-observation')).not.toContainText('小霖')
  // 加速到 4×，等到任何一位居民進入聊天，聊天內容會寫進「小鎮正在發生」。
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  const chatting = page.locator('.town-notebook [data-activity="chatting"]').first()
  await expect(chatting).toBeAttached({ timeout: 100000 })
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  await expect(page.locator('.town-notebook [data-activity="chatting"]').first()).toContainText(/和.+(聊|交換|分享|一起)/)
  expect(errors).toEqual([])
})

test('with Claude connected, chats use AI-written lines in bubbles and the journal', async ({ page }) => {
  test.setTimeout(120000)
  const errors = captureUnhandledErrors(page)
  // 不呼叫真正的 API：攔截本機端點，回傳固定格式的台詞。
  await page.route('**/api/talk/status', (route) => route.fulfill({ json: { enabled: true, model: 'claude-haiku-5-5' } }))
  let requests = 0
  await page.route('**/api/talk', async (route) => {
    requests += 1
    const { speakers } = route.request().postDataJSON() as { speakers: { id: string; name: string }[] }
    await route.fulfill({ json: { lines: [
      { speakerId: speakers[0].id, text: `AI台詞：${speakers[1].name}，晚點一起散步？` },
      { speakerId: speakers[1].id, text: 'AI台詞：好呀，去河邊吧！' },
    ] } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  const toggle = page.locator('.town-ai-toggle')
  await expect(toggle).toHaveAttribute('data-ai-mode', 'on')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await expect(page.locator('.town-journal')).toContainText('AI台詞：', { timeout: 100000 })
  expect(requests).toBeGreaterThan(0)
  // 聊天可能在屋裡：點這則動態跟著說話的人，畫面才會切到他們聊天的地方。
  await page.locator('.town-today button', { hasText: 'AI台詞：' }).first().click()
  // 泡泡掛在居民的畫布節點上；聊天的一方頭上會出現 AI 台詞。
  await expect.poll(() => page.evaluate(() => {
    const konva = (window as unknown as { Konva: { stages: Array<{ find(selector: string): Array<{ getAttr(name: string): unknown }> }> } }).Konva
    return konva.stages.flatMap((stage) => stage.find('Group')).some((node) => String(node.getAttr('speechText') ?? '').startsWith('AI台詞：'))
  }), { timeout: 20000 }).toBe(true)
  // 關掉後不再送出請求。
  await toggle.click()
  await expect(toggle).toHaveAttribute('data-ai-mode', 'off')
  const before = requests
  await page.waitForTimeout(6000)
  expect(requests).toBe(before)
  expect(errors).toEqual([])
})

test('without an API key the town keeps its built-in lines and shows the switch as not set up', async ({ page }) => {
  await openTown(page)
  const toggle = page.locator('.town-ai-toggle')
  await expect(toggle).toHaveAttribute('data-ai-mode', 'unavailable')
  await expect(toggle).toBeDisabled()
  await expect(toggle).toHaveAttribute('title', /尚未設定/)
})

test('residents think for themselves: an AI plan shows in the panel and the resident follows it', async ({ page }) => {
  test.setTimeout(120000)
  const errors = captureUnhandledErrors(page)
  // 新居民搬來的消息也會讓人當下想一想；這個測試只看每日計畫，一律照原本的安排（mockQuietAi 的 decide）。
  await mockQuietAi(page)
  const planned: string[] = []
  await page.route('**/api/mind/plan', async (route) => {
    const body = route.request().postDataJSON() as { resident: { id: string }; forToday: boolean }
    planned.push(body.resident.id)
    // 店員若先收到散步行程，書屋尚未開門，小霖會依規則改去廣場。
    if (body.resident.id === 'an') return route.fulfill({ json: { thought: '先去書屋開門。', stops: [
      { sceneId: 'library-interior', activity: 'working', action: '整理圖書', minutes: 90, meetId: null, note: '' },
      { sceneId: 'library-interior', activity: 'working', action: '借還書', minutes: 30, meetId: null, note: '' },
    ] } })
    if (body.resident.id !== 'lin') return route.fulfill({ json: { thought: '照平常的步調過一天。', stops: [
      { sceneId: 'town-square', activity: 'visiting', action: '散步', minutes: 30, meetId: null, note: '' },
      { sceneId: 'market-interior', activity: 'visiting', action: '採買', minutes: 30, meetId: null, note: '' },
    ] } })
    await route.fulfill({ json: { thought: '今天想去書屋找本詩集，再回店裡。', stops: [
      { sceneId: 'library-interior', activity: 'visiting', action: '讀詩集', minutes: 40, meetId: 'an', note: '想安靜一下' },
      { sceneId: 'cafe-interior', activity: 'working', action: '沖泡咖啡', minutes: 90, meetId: null, note: '' },
    ] } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.getByRole('button', { name: '觀看小霖', exact: true }).click()
  const mind = page.getByTestId('resident-mind')
  await expect(mind).toContainText('今天想去書屋找本詩集，再回店裡。')
  await expect(mind.locator('.resident-plan li')).toHaveCount(2)
  await expect(mind.locator('.resident-plan li').first()).toContainText('讀詩集')
  await expect(mind.locator('.resident-plan li').first()).toContainText('想見小安')
  expect(planned).toContain('lin')
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await expect(page.locator('.resident-card[data-resident-id="lin"]')).toHaveAttribute('data-scene-id', 'library-interior', { timeout: 90000 })
  await expect(mind.locator('.resident-plan li[aria-current="step"]')).toContainText('讀詩集')
  // 記憶存在瀏覽器裡。
  const saved = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('town-minds:v1:')))
  expect(saved.length).toBe(1)
  expect(errors).toEqual([])
})

test('a whisper spreads from resident to resident, even without an API key', async ({ page }) => {
  test.setTimeout(150000)
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.getByRole('button', { name: '觀看小夏', exact: true }).click()
  const mind = page.getByTestId('resident-mind')
  await mind.getByLabel('對小夏說悄悄話').fill('下午三點廣場有市集')
  await mind.getByLabel('跟哪裡有關').selectOption('town-square')
  await mind.getByLabel('今天幾點').selectOption('15')
  await mind.getByRole('button', { name: '悄悄告訴小夏' }).click()
  await expect(mind.getByLabel('對小夏說悄悄話')).toHaveValue('')
  // 同一段時間可能也聽到新鄰居搬來的消息，所以用內容找到這一則。
  const item = mind.locator('.resident-news li', { hasText: '下午三點廣場有市集' })
  await expect(item).toContainText('下午三點廣場有市集')
  await expect(item).toContainText('你悄悄告訴的')
  await expect(item).toContainText('15:00')
  // 悄悄話可能剛好成了今日頭條（頭條不在下面的列表重複），所以看整個今日動態欄。
  await expect(page.locator('.town-today')).toContainText('你悄悄告訴小夏：「下午三點廣場有市集」')
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await expect(item).toContainText(/[2-6] 人知道/, { timeout: 120000 })
  expect(errors).toEqual([])
})

test('with Claude connected, a resident who hears a whisper can change their mind on the spot', async ({ page }) => {
  test.setTimeout(60000)
  const errors = captureUnhandledErrors(page)
  await mockQuietAi(page)
  await page.route('**/api/mind/plan', (route) => route.fulfill({ json: { thought: '照平常的步調過一天。', stops: [
    { sceneId: 'market-interior', activity: 'visiting', action: '採買', minutes: 60, meetId: null, note: '' },
    { sceneId: 'library-interior', activity: 'visiting', action: '看書', minutes: 60, meetId: null, note: '' },
  ] } }))
  const triggers: string[] = []
  await page.route('**/api/mind/decide', async (route) => {
    const body = route.request().postDataJSON() as { resident: { id: string }; trigger: string; news: string[] }
    triggers.push(`${body.resident.id}:${body.trigger}:${body.news.join('|')}`)
    if (body.resident.id !== 'xia') return route.fulfill({ json: { change: false, thought: '照原本的安排。', stop: null } })
    await route.fulfill({ json: { change: true, thought: '市集一定很熱鬧，現在就去逛逛！', stop: { sceneId: 'town-square', activity: 'visiting', action: '逛市集', minutes: 60, meetId: null, note: '' } } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await page.getByRole('button', { name: '觀看小夏', exact: true }).click()
  const mind = page.getByTestId('resident-mind')
  await expect(mind).toContainText('照平常的步調過一天。')
  await mind.getByLabel('對小夏說悄悄話').fill('現在廣場有市集')
  await mind.getByRole('button', { name: '悄悄告訴小夏' }).click()
  await expect(mind.locator('.resident-decision')).toContainText('改變主意')
  await expect(mind.locator('.resident-decision')).toContainText('市集一定很熱鬧，現在就去逛逛！')
  expect(triggers.some((entry) => entry.startsWith('xia:剛剛有人悄悄告訴我：「現在廣場有市集」') && entry.includes('有人悄悄告訴我'))).toBe(true)
  await expect(page.locator('.resident-card[data-resident-id="xia"]')).toContainText('逛市集', { timeout: 40000 })
  expect(errors).toEqual([])
})

test('a newcomer moves in from elsewhere, and the elevator tower connects every floor and home', async ({ page }) => {
  test.setTimeout(90000)
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await expect(page.getByRole('tab', { name: '居民簿', exact: false })).toContainText('10')
  // 創始居民 6 位、鎮長，加上住在警察局和消防局的阿正、阿勇，和維修站的小輪，共 10 位。4 倍速：模擬時間 10:00 會有第一位新居民搬來。
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  const arrival = page.getByRole('status').filter({ hasText: '新鄰居搬來了' })
  await expect(arrival).toBeVisible({ timeout: 45000 })
  await expect(arrival).toContainText('搬來了！')
  await expect(page.getByRole('tab', { name: '居民簿', exact: false })).toContainText('11')
  await expect(page.locator('.resident-card .resident-new-badge')).toHaveCount(1)
  await arrival.getByRole('button', { name: '去看看', exact: true }).click()
  await expect(arrival).toBeHidden()
  await expect(page.getByTestId('town-observation')).toContainText('正在跟隨')
  await expect(page.locator('.resident-story')).toContainText('搬來')
  await page.getByRole('button', { name: '停止跟隨', exact: true }).click()
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  await page.getByRole('tab', { name: '房屋簿', exact: false }).click()
  // 兩棟十層大樓，二到十樓每層兩戶：各 18 戶。
  await expect(page.locator('.tower-units')).toHaveCount(2)
  await expect(page.locator('.tower-units').first().getByRole('button')).toHaveCount(18)
  await expect(page.locator('.tower-units').last().getByRole('button')).toHaveCount(18)
  await page.getByRole('button', { name: '進入晨光大樓 1F 大廳', exact: true }).click()
  const canvas = page.locator('.town-canvas')
  await expect(canvas).toHaveAttribute('data-scene-id', 'apartment-lobby')
  const floors = page.getByRole('navigation', { name: '晨光大樓樓層' })
  await expect(floors.getByRole('button')).toHaveText(['10F', '9F', '8F', '7F', '6F', '5F', '4F', '3F', '2F', '1F'])
  await floors.getByRole('button', { name: '3F', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-scene-id', 'apartment-3f')
  await expect(page.getByRole('heading', { name: '晨光大樓 3F', level: 2 })).toBeVisible()
  await expect(floors.getByRole('button', { name: '3F', exact: true })).toHaveAttribute('aria-current', 'page')
  // 從房屋簿直接開某一戶的門。
  await page.getByRole('tab', { name: '房屋簿', exact: false }).click()
  await page.locator('.tower-units button[data-scene-id="apartment-4f-b"]').click()
  await expect(canvas).toHaveAttribute('data-scene-id', 'apartment-4f-b')
  await expect(page.getByRole('heading', { name: '晨光大樓 402 室', level: 2 })).toBeVisible()
  await expect(floors.getByRole('button', { name: '4F', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: '回到小鎮', exact: false }).click()
  await expect(canvas).toHaveAttribute('data-scene-id', 'town-square')
  expect(errors).toEqual([])
})

test('the player is the mayor: he lives on his own, and takes the occasional order', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await openTown(page)
  const mayor = page.locator('.town-notebook [data-resident-id="mayor"]')
  await expect(mayor).toContainText('鎮長')
  await expect(mayor.locator('.resident-you-badge')).toHaveText('你')
  // 平常自己過日子：不用下指令也會出門做事。
  await expect(mayor).not.toHaveAttribute('data-activity', 'waiting', { timeout: 15000 })
  await page.getByRole('button', { name: '給鎮長下指令' }).first().click()
  const panel = page.getByRole('region', { name: '給鎮長的指令' })
  await expect(panel.getByLabel('想請鎮長做什麼？')).toBeFocused()
  // 點名居民：鎮長請小霖去書屋。
  await panel.getByLabel('想請鎮長做什麼？').fill('小霖去書屋看書')
  await panel.getByRole('button', { name: '交代', exact: true }).click()
  await expect(panel.getByRole('status')).toContainText('小霖答應了，要去森林書屋看書')
  // 小鎮的即時動態只列最新幾筆（居民多時很快被擠掉），到完整日誌裡確認。
  await page.getByRole('tab', { name: '日誌', exact: false }).click()
  await expect(page.locator('.journal-panel')).toContainText('小霖答應了鎮長的請託：看書')
  // 公告：鎮長拿去布告欄貼，貼好後列在面板上。
  await panel.getByRole('button', { name: '下午三點廣場有市集' }).click()
  await panel.getByRole('button', { name: '交代', exact: true }).click()
  await expect(panel.getByRole('status')).toContainText('往噴泉旁的布告欄走去')
  await expect(panel.locator('li[data-pending="true"]')).toHaveText(/下午三點廣場有市集/)
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await expect(panel.locator('li[data-post-id]')).toContainText('下午三點廣場有市集', { timeout: 30000 })
  await expect(panel.locator('li[data-pending="true"]')).toHaveCount(0)
  await panel.getByLabel('想請鎮長做什麼？').press('Escape')
  await expect(panel).toBeHidden()
  // 噴泉旁的布告欄在地圖上也點得到：點板子本身；有人站在前面擋住時，點上方的名牌。
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  const canvas = page.locator('.town-canvas')
  const box = (await canvas.boundingBox())!
  const spots = await page.locator('.town-canvas canvas').first().evaluate(() => {
    type Node = { getClientRect(): { x: number; y: number; width: number; height: number }; image?: () => HTMLImageElement }
    const stage = (window as unknown as { Konva: { stages: Array<{ find(selector: string): Node[] }> } }).Konva.stages[0]
    return {
      board: stage.find('Image').find((node) => node.image!().src.includes('town-notice-board'))?.getClientRect(),
      label: stage.find('.board-label-hotspot')[0]?.getClientRect(),
    }
  })
  expect(spots.board && spots.label).toBeTruthy()
  expect(spots.label!.y + spots.label!.height).toBeLessThanOrEqual(spots.board!.y + 1)
  await page.mouse.click(box.x + spots.label!.x + spots.label!.width / 2, box.y + spots.label!.y + spots.label!.height / 2)
  await expect(panel).toBeVisible()
  expect(errors).toEqual([])
})

test('the top-right AI settings take a pasted key, pick a model and show the estimated spend', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  // 全部攔下來回假資料：不會寫到真的 .env.local，也不會呼叫 Anthropic。
  const models = [
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: '最省、最快（預設）', input: 0.1, output: 0.5 },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', note: '對話更自然、更會思考', input: 2, output: 10 },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', note: '更聰明，價格較高', input: 4, output: 20 },
    { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', note: '最強、最貴', input: 8, output: 40 },
  ]
  const state = { enabled: true, configured: false, keySource: 'none', keyPreview: '', model: 'claude-haiku-5-5', models, budgetUsd: null as number | null, spentUsd: 0, overBudget: false, usageSince: '2026-12-04T00:00:00.000Z', usage: [] as unknown[],
    deepseek: { configured: true, keySource: 'file', keyPreview: 'sk-0123456…cdef', model: 'deepseek-flash', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash', note: '便宜又快（預設）', input: 0.3, output: 1.2 }] } }
  const sent: unknown[] = []
  // 居民真的開口或思考時回「忙碌」（不是 503，503 代表沒有金鑰或超過上限，小鎮會把 AI 標回不可用）。
  await page.route('**/api/talk', (route) => route.fulfill({ status: 429, json: { error: 'busy' } }))
  await page.route(/\/api\/mind\/(plan|decide|reflect)$/, (route) => route.fulfill({ status: 429, json: { error: 'busy' } }))
  await page.route('**/api/talk/status', (route) => route.fulfill({ json: { enabled: state.configured } }))
  await page.route('**/api/mind/status', (route) => route.fulfill({ json: { enabled: state.configured } }))
  await page.route(/\/api\/settings(\/.*)?$/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = request.postData() ? JSON.parse(request.postData()!) : null
    if (body) sent.push(body)
    if (path === '/api/settings/key' && request.method() === 'POST') {
      if (!String(body.apiKey).startsWith('sk-ant-')) return route.fulfill({ status: 400, json: { error: 'format' } })
      Object.assign(state, { configured: true, keySource: 'file', keyPreview: 'sk-ant-api…7890', spentUsd: 0.0357, usage: [
        { model: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', provider: 'claude', input: 52000, output: 9000, requests: 31, usd: 0.0123 },
        { model: 'deepseek-flash', name: 'DeepSeek Flash', provider: 'deepseek', input: 60000, output: 4500, requests: 12, usd: 0.0234 },
      ] })
    }
    if (path === '/api/settings' && request.method() === 'POST') Object.assign(state, body)
    return route.fulfill({ json: state })
  })
  await openTown(page)
  const toggle = page.locator('.town-ai-toggle')
  await expect(toggle).toHaveAttribute('data-ai-mode', 'unavailable')
  await page.getByRole('button', { name: 'AI 設定' }).click()
  const dialog = page.getByRole('dialog', { name: 'AI 設定' })
  await expect(dialog).toContainText('尚未設定')
  const key = dialog.getByLabel('貼上 Claude API 金鑰')
  await expect(key).toHaveAttribute('type', 'password')
  await key.fill('not-a-key')
  await dialog.getByRole('button', { name: '儲存並測試' }).click()
  await expect(dialog.getByRole('alert')).toContainText('sk-ant-')
  await key.fill('sk-ant-api03-test-key-for-playwright-1234567890')
  await dialog.getByRole('button', { name: '儲存並測試' }).click()
  await expect(dialog.getByRole('status')).toContainText('金鑰可以用')
  await expect(dialog).toContainText('已設定金鑰 sk-ant-api…7890')
  await expect(dialog.getByLabel('換一把金鑰')).toHaveValue('')
  // 存好金鑰後，小鎮重新確認，AI 開關可以用了。
  await expect(toggle).not.toHaveAttribute('data-ai-mode', 'unavailable')
  // 選模型、看花費、設上限。
  await expect(dialog.getByRole('radio', { name: /Claude Haiku 5\.5/ })).toBeChecked()
  await dialog.getByRole('radio', { name: /Claude Sonnet 5\.5/ }).click()
  await expect(dialog.getByRole('radio', { name: /Claude Sonnet 5\.5/ })).toBeChecked()
  await expect(dialog.getByRole('status')).toContainText('之後改用 Claude Sonnet 5.5')
  await expect(dialog.getByTestId('ai-spent')).toHaveText('US$0.04')
  // 兩家的花費分開列：Claude 和 DeepSeek 各花多少、各幾次。
  await expect(dialog.getByTestId('ai-spent-claude')).toHaveText('US$0.01')
  await expect(dialog.getByTestId('ai-spent-deepseek')).toHaveText('US$0.02')
  await expect(dialog.locator('.ai-settings-providers li[data-provider="deepseek"]')).toContainText('12 次')
  await expect(dialog).toContainText('31 次')
  await dialog.getByLabel('花費上限（美金，留空＝不設）').fill('5')
  await dialog.getByRole('button', { name: '設定上限' }).click()
  await expect(dialog.getByRole('status')).toContainText('花到 US$5.00 就會自動停用 AI')
  expect(sent).toEqual(expect.arrayContaining([{ model: 'claude-sonnet-5-5' }, { budgetUsd: 5 }]))
  await expect(dialog.getByRole('link', { name: /Anthropic Console/ })).toHaveAttribute('href', /console\.anthropic\.com/)
  await expect(dialog.getByRole('link', { name: /DeepSeek/ })).toHaveAttribute('href', /platform\.deepseek\.com/)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // 400 是故意貼錯的金鑰、429 是測試裡讓居民的 AI 請求回「忙碌」，都是預期中的網路紀錄。
  expect(errors.filter((error) => !/Failed to load resource: .*(400|429)/.test(error))).toEqual([])
})

test('a new game lets every resident get a personality and ends with a town ending', async ({ page }) => {
  test.setTimeout(240000)
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  await expect(page.getByRole('heading', { name: '晨光小鎮', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: '開新遊戲', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '開新遊戲' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('小霖的性格', { exact: true })).toHaveValue('original')
  await expect(dialog.getByLabel('小霖的名字', { exact: true })).toHaveValue('小霖')
  await dialog.getByRole('button', { name: '🎲 全部隨機' }).click()
  // 全部隨機也會換名字和職業：鎮長是「某鎮長」，警察的職業不變。
  await expect(dialog.getByLabel('小霖的名字', { exact: true })).not.toHaveValue('小霖')
  await expect(dialog.getByLabel('鎮長的名字', { exact: true })).toHaveValue(/^.鎮長$/)
  await expect(dialog.locator('[data-resident-id="zheng"] .new-game-job')).toHaveText('警察')
  const linName = await dialog.getByLabel('小霖的名字', { exact: true }).inputValue()
  const linJob = await dialog.getByLabel(`${linName}的職業`, { exact: true }).locator('option:checked').textContent()
  await expect(dialog.getByLabel(`${linName}的性格`, { exact: true })).not.toHaveValue('original')
  // 名字可以自己改；撞名的話不能開始。
  await dialog.getByLabel('阿辰的名字', { exact: true }).fill(linName)
  await expect(dialog.getByRole('button', { name: '開始新遊戲' })).toBeDisabled()
  // 主題簡介裡的名字跟著面板上正在改的名字換。
  await dialog.getByLabel('阿辰的名字', { exact: true }).fill('大辰')
  await dialog.getByLabel('大辰的職業', { exact: true }).selectOption('market')
  await dialog.getByRole('tab', { name: /小鎮考驗/ }).click()
  await dialog.getByRole('radio', { name: '🏪 雜貨鋪快倒了' }).click()
  await expect(dialog.locator('.new-game-theme > p')).toContainText('大辰的雜貨鋪')
  await dialog.getByRole('radio', { name: '🏡 平常的日子' }).click()
  await dialog.getByLabel('阿辰的名字', { exact: true }).fill('阿辰')
  await expect(dialog.getByRole('button', { name: '開始新遊戲' })).toBeEnabled()
  await dialog.screenshot({ path: `${captureDirectory}/new-game-cast.png` })
  // 一種性格一場只給一個人：隨機時別人抽到急性子，就先讓那個人換回原本的個性。
  const holder = await dialog.locator('select').evaluateAll((selects) => (selects as HTMLSelectElement[]).find((select) => select.value === 'hothead')?.getAttribute('aria-label') ?? null)
  if (holder && holder !== '阿辰的性格') await dialog.getByLabel(holder, { exact: true }).selectOption('original')
  await dialog.getByLabel('阿辰的性格', { exact: true }).selectOption('hothead')
  await dialog.getByRole('radio', { name: '3 天' }).click()
  await dialog.getByRole('button', { name: '開始新遊戲' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.town-clock small')).toHaveText('第 1 天 / 3')
  // 新的一場先暫停，按「▶ 繼續」才開始。
  await expect(page.getByRole('button', { name: '繼續小鎮時間', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '繼續小鎮時間', exact: true }).click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('town-setup:v1') ?? '{}'))
  expect(saved.gameDays).toBe(3)
  expect(saved.personalities.chen).toBe('hothead')
  expect(saved.cast.lin.name).toBe(linName)

  // 居民簿和地圖上用新的名字和職業。
  await page.getByRole('tab', { name: '居民簿', exact: false }).click()
  await expect(page.getByRole('button', { name: `觀看${linName}`, exact: true })).toContainText(linJob!.replace(/（.*）$/, ''))

  await page.getByRole('tab', { name: '居民簿', exact: false }).click()
  // 居民簿裡每個人標著由哪一家 AI 思考：[C] 是 Claude、[D] 是 DeepSeek，跟新遊戲的分配一致（地圖上的人物不標）。
  expect(['claude', 'deepseek']).toContain(saved.ais.chen)
  await expect(page.getByRole('button', { name: '觀看阿辰', exact: true }).locator('.resident-ai-tag')).toHaveText(saved.ais.chen === 'deepseek' ? '[D]' : '[C]')
  expect(await page.evaluate(() => (window as unknown as { Konva: { stages: Array<{ find(selector: string): unknown[] }> } }).Konva.stages.flatMap((stage) => stage.find('.resident-ai-tag')).length)).toBe(0)
  await page.getByRole('button', { name: '觀看阿辰', exact: true }).click()
  await expect(page.locator('.resident-personality')).toContainText('急性子')

  // 快轉到第 3 天晚上 10 點，揭曉結局。
  const ending = page.getByRole('dialog', { name: /./ }).filter({ has: page.locator('.ending-emoji') })
  await page.evaluate(() => (window as unknown as { __townFastForward: (minutes: number) => void }).__townFastForward(3 * 1440))
  await expect(ending).toBeVisible({ timeout: 60000 })
  await expect(ending).toContainText('小鎮的結局')
  await expect(ending.locator('.ending-cast')).toContainText('急性子')
  await page.screenshot({ path: `${captureDirectory}/ending.png` })
  await ending.getByRole('button', { name: '繼續過日子' }).click()
  await expect(ending).toBeHidden()

  await page.getByRole('tab', { name: '日誌' }).click()
  const journal = page.locator('.journal-panel')
  await expect(journal.locator('.journal-day').first()).toBeVisible()
  // 一則日誌是一句話：人名、地點、台詞都排在同一行區塊裡，不會一個詞佔一列。
  await expect(journal.locator('.journal-line .rich-person').first()).toBeVisible()
  await expect(journal.locator('.journal-text > .rich-person, .journal-text > .rich-place, .journal-text > .rich-quote')).toHaveCount(0)
  await journal.locator('.journal-people').getByRole('button', { name: '阿辰', exact: true }).click()
  await expect(journal.locator('.journal-person')).toContainText('急性子')
  await page.screenshot({ path: `${captureDirectory}/journal.png` })
  expect(errors).toEqual([])
})

test('series mode: every day is an episode with an opening, a recap, a teaser and a director', async ({ page }) => {
  test.setTimeout(120000)
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page, '/', { series: true })
  const fastForward = (minutes: number) => page.evaluate((value) => (window as unknown as { __townFastForward: (minutes: number) => void }).__townFastForward(value), minutes)
  // 第 1 集的片頭：按「開始觀看」才開始過日子。
  const opening = page.getByRole('dialog', { name: /^第 1 集・/ })
  await expect(opening).toBeVisible()
  await opening.getByRole('button', { name: '開始觀看 ▶' }).click()
  await expect(opening).toBeHidden()
  await expect(page.getByRole('button', { name: '暫停小鎮時間', exact: true })).toBeVisible()
  // 導播自己挑一個人跟著拍。
  await expect(page.locator('.town-director-toggle')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('town-observation')).toContainText('正在跟隨')
  // 晚上 10 點：本集完，下集預告。
  await fastForward(870)
  const ending = page.getByRole('dialog', { name: '第 1 集完' })
  await expect(ending).toBeVisible()
  await expect(ending).toContainText('下集預告')
  const clock = await page.getByTestId('town-clock').textContent()
  await page.waitForTimeout(1200)
  await expect(page.getByTestId('town-clock')).toHaveText(clock!)
  await ending.getByRole('button', { name: '繼續 ▶' }).click()
  // 隔天早上：第 2 集的片頭有前情提要。
  await fastForward(510)
  const second = page.getByRole('dialog', { name: /^第 2 集・/ })
  await expect(second).toBeVisible()
  await expect(second).toContainText('前情提要')
  await expect(second.locator('li').first()).toBeVisible()
  await second.getByRole('button', { name: '開始觀看 ▶' }).click()
  // 自己點居民就交回給你；關掉影集模式也不再有片頭。
  await page.locator('.town-notebook [data-resident-id="lin"]').click()
  await expect(page.locator('.town-director-toggle')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: /影集 開/ }).click()
  await expect(page.locator('.town-director-toggle')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('town-series:v1'))).toBe('off')
  expect(errors).toEqual([])
})

test('reloading the page keeps the town where it was; only a new game starts over', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openTown(page)
  // 過一天半：第 2 天晚上。
  await page.evaluate(() => (window as unknown as { __townFastForward: (minutes: number) => void }).__townFastForward(2160))
  await expect(page.locator('.town-clock small')).toContainText('第 2 天')
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  const clock = await page.getByTestId('town-clock').textContent()
  const lin = page.locator('.town-notebook [data-resident-id="lin"]')
  const position = await lin.getAttribute('data-position')
  const scene = await lin.getAttribute('data-scene-id')
  const population = await page.locator('.town-notebook [data-resident-id]').count()

  await page.reload()
  await expect(page.getByRole('button', { name: '繼續小鎮時間', exact: true })).toBeVisible()
  await expect(page.locator('.town-clock small')).toContainText('第 2 天')
  await expect(page.getByTestId('town-clock')).toHaveText(clock!)
  await expect(lin).toHaveAttribute('data-position', position!)
  await expect(lin).toHaveAttribute('data-scene-id', scene!)
  await expect(page.locator('.town-notebook [data-resident-id]')).toHaveCount(population)
  // 接著過日子：時間從存檔的地方往下走。
  await page.getByRole('button', { name: '繼續小鎮時間', exact: true }).click()
  await expect(page.getByTestId('town-clock')).not.toHaveText(clock!)
  await expect(page.locator('.town-clock small')).toContainText('第 2 天')

  // 開新遊戲才回到第 1 天，重新整理後也還是這場新的。
  await page.getByRole('button', { name: '開新遊戲', exact: true }).click()
  await page.getByRole('dialog', { name: '開新遊戲' }).getByRole('button', { name: '開始新遊戲' }).click()
  await expect(page.locator('.town-clock small')).toContainText('第 1 天')
  await expect(page.getByTestId('town-clock')).toHaveText('08:00')
  await page.reload()
  await expect(page.locator('.town-clock small')).toContainText('第 1 天')
  await expect(page.getByTestId('town-clock')).toHaveText('08:00')
  expect(errors).toEqual([])
})
