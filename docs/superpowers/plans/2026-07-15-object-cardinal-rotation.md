# Object Cardinal Rotation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add persistent 0°/90°/180°/270° object direction using purpose-generated directional furniture images, matching selection bounds, collision navigation, undo/redo, and mobile-safe controls.

**Architecture:** Store a required `CardinalRotation` on every normalized `MapObject`, while the Zod schema defaults missing legacy values to `0`. A focused geometry module owns cardinal transforms. Eight directional furniture definitions map each direction to a purpose-generated image; the canvas selects that source without rotating pixels, while navigation and validation consume the shared geometry.

**Tech Stack:** TypeScript 6, React 19, Zustand command history, Zod 4, React-Konva/Konva, Vitest, Testing Library, Playwright.

## Global Constraints

- Only `0 | 90 | 180 | 270` are valid rotations.
- Missing rotation in legacy JSON normalizes to `0`; new exports include the field.
- Rotation keeps the object's anchor world position fixed.
- Counter, display case, espresso machine, sofa, bookshelf, cabinet, square table, and chair each have purpose-generated 0°/90°/180°/270° images.
- Round table, rug, plants, and lights reuse their original image; their bitmap is not rotated.
- Selection bounds, custom/default collision, validation, and navigation use the object's direction.
- Rotation supports undo, redo, autosave, desktop, and 390px mobile controls.
- Do not add arbitrary angles, scaling, mirroring, animation, dependencies, or unrelated refactors.

---

### Task 1: Rotation model and legacy JSON normalization

**Files:**
- Modify: `src/domain/mapProject.ts`
- Modify: `src/domain/mapProjectSchema.ts`
- Modify: `src/domain/mapProject.test.ts`
- Modify: `src/domain/cafeProject.ts`
- Modify: `src/editor/commands.test.ts`
- Modify: `src/editor/editorStore.test.ts`
- Modify: `src/editor/sessionIds.test.ts`
- Modify: `src/canvas/EditorCanvas.test.tsx`
- Modify: `src/panels/panels.test.tsx`
- Modify: `src/panels/ValidationPanel.test.tsx`
- Modify: `src/preview/navigation.test.ts`
- Modify: `src/validation/projectValidation.test.ts`
- Modify: `src/persistence/persistenceUI.test.tsx`
- Modify: `e2e/editor.spec.ts`

**Interfaces:**
- Produces: `type CardinalRotation = 0 | 90 | 180 | 270`
- Produces: required `MapObject.rotation: CardinalRotation`
- Produces: `mapProjectSchema.parse(legacyProject)` with every missing object rotation set to `0`

- [ ] **Step 1: Write failing schema tests**

Add tests that delete `rotation` from a serialized fixture and expect parsed output `rotation` to be `0`, accept each cardinal value, and reject `45`:

```ts
it('normalizes missing legacy rotation to zero', () => {
  const legacy = structuredClone(validProject) as unknown as { scenes: { objects: Record<string, unknown>[] }[] }
  delete legacy.scenes[0].objects[0].rotation
  expect(mapProjectSchema.parse(legacy).scenes[0].objects[0].rotation).toBe(0)
})

it.each([0, 90, 180, 270] as const)('accepts cardinal rotation %i', (rotation) => {
  const value = structuredClone(validProject)
  value.scenes[0].objects[0].rotation = rotation
  expect(mapProjectSchema.safeParse(value).success).toBe(true)
})

it('rejects non-cardinal rotation', () => {
  const value = structuredClone(validProject) as unknown as { scenes: { objects: { rotation: number }[] }[] }
  value.scenes[0].objects[0].rotation = 45
  expect(mapProjectSchema.safeParse(value).success).toBe(false)
})
```

- [ ] **Step 2: Run the schema test and verify RED**

Run: `npm test -- src/domain/mapProject.test.ts`

Expected: FAIL because `rotation` is absent from the model/schema.

- [ ] **Step 3: Add the type and schema default**

```ts
export type CardinalRotation = 0 | 90 | 180 | 270

export interface MapObject {
  id: string
  assetId: string
  name: string
  position: HalfGridPoint
  layerId: string
  visible: boolean
  locked: boolean
  collision: CollisionRect[]
  interaction: null | {
    action: string
    standAt: HalfGridPoint
    facing: 'up' | 'down' | 'left' | 'right'
  }
  rotation: CardinalRotation
}
```

```ts
rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
```

Add `rotation: 0` in the café object factory, new-object creation in `App.tsx`, and all typed fixtures. Keep `schemaVersion: 1` because the parser is backward compatible.

- [ ] **Step 4: Run model tests and type build**

Run: `npm test -- src/domain/mapProject.test.ts src/domain/cafeProject.test.ts && npm run build`

Expected: both test files PASS and TypeScript build exits 0.

- [ ] **Step 5: Commit**

```powershell
git add src e2e
git commit -m "feat: persist cardinal object rotation"
```

### Task 2: Shared rotation geometry and collision navigation

**Files:**
- Create: `src/domain/rotation.ts`
- Create: `src/domain/rotation.test.ts`
- Modify: `src/preview/navigation.ts`
- Modify: `src/preview/navigation.test.ts`
- Modify: `src/validation/projectValidation.ts`

**Interfaces:**
- Consumes: `CardinalRotation`, `CollisionRect`, `HalfGridPoint`
- Produces: `rotatePoint(point: HalfGridPoint, rotation: CardinalRotation): HalfGridPoint`
- Produces: `rotatedBounds(width: number, height: number, anchor: HalfGridPoint, rotation: CardinalRotation): CollisionRect`
- Produces: `rotateCollisionRect(rect: CollisionRect, anchor: HalfGridPoint, rotation: CardinalRotation): CollisionRect`

- [ ] **Step 1: Write failing geometry and navigation tests**

Test a non-square 6×2 asset anchored at `(3, 2)` and a 2×1 collision rectangle at each cardinal direction. Add a navigation test proving a rotated horizontal collision blocks the corresponding vertical cells:

```ts
expect(rotatePoint({ x: 2, y: 1 }, 90)).toEqual({ x: -1, y: 2 })
expect(rotatePoint({ x: 2, y: 1 }, 180)).toEqual({ x: -2, y: -1 })
expect(rotatePoint({ x: 2, y: 1 }, 270)).toEqual({ x: 1, y: -2 })

expect(rotateCollisionRect(
  { x: 0, y: 1, width: 4, height: 1 },
  { x: 2, y: 2 },
  90,
)).toEqual({ x: 0, y: -2, width: 1, height: 4 })
```

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- src/domain/rotation.test.ts src/preview/navigation.test.ts`

Expected: FAIL because rotation helpers do not exist and navigation ignores rotation.

- [ ] **Step 3: Implement integer cardinal geometry**

Implement `rotatePoint` with an exhaustive switch. Implement rectangle rotation by translating all four corners relative to the asset anchor, rotating them, then taking min/max bounds. Return integer width/height from the transformed edges.

```ts
export function rotatePoint({ x, y }: HalfGridPoint, rotation: CardinalRotation): HalfGridPoint {
  switch (rotation) {
    case 0: return { x, y }
    case 90: return { x: -y, y: x }
    case 180: return { x: -x, y: -y }
    case 270: return { x: y, y: -x }
  }
}
```

- [ ] **Step 4: Apply transformed collisions in navigation and validation**

In `buildWalkGrid`, rotate every selected custom/default collision around `asset.anchor`, then place it relative to `object.position`:

```ts
const rotated = rotateCollisionRect(collision, asset?.anchor ?? { x: 0, y: 0 }, object.rotation)
for (let y = object.position.y + rotated.y; y < object.position.y + rotated.y + rotated.height; y += 1) {
  for (let x = object.position.x + rotated.x; x < object.position.x + rotated.x + rotated.width; x += 1) {
    if (x >= 0 && y >= 0 && x < width && y < height) walkable[y][x] = false
  }
}
```

Reuse `rotatedBounds` in off-map validation so rotated non-square assets are checked against their actual world bounds.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/domain/rotation.test.ts src/preview/navigation.test.ts src/validation/projectValidation.test.ts`

Expected: all focused tests PASS.

- [ ] **Step 6: Commit**

```powershell
git add src/domain/rotation.ts src/domain/rotation.test.ts src/preview src/validation
git commit -m "feat: rotate object collision geometry"
```

### Task 3: Purpose-generated four-direction furniture images

**Files:**
- Create: `src/assets/cafe/directions/cafe-counter-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-display-case-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-machine-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-sofa-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-bookshelf-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-cabinet-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-square-table-{0,90,180,270}.png`
- Create: `src/assets/cafe/directions/cafe-chair-{0,90,180,270}.png`
- Modify: `src/assets/manifest.ts`
- Modify: `src/assets/manifest.test.ts`

**Interfaces:**
- Produces: `AssetDefinition.directionalSources?: Partial<Record<CardinalRotation, string>>`
- Produces: `getAssetSource(asset: AssetDefinition, rotation: CardinalRotation): string`

- [ ] **Step 1: Write failing manifest tests**

Assert exactly the eight named furniture assets expose all four directional source keys, symmetric assets expose none, and `getAssetSource` selects the requested source or base `src`:

```ts
expect(Object.keys(getAsset('cafe-counter').directionalSources ?? {}).sort()).toEqual(['0', '180', '270', '90'])
expect(getAsset('cafe-round-table').directionalSources).toBeUndefined()
expect(getAssetSource(getAsset('cafe-counter'), 90)).toContain('cafe-counter-90')
expect(getAssetSource(getAsset('cafe-round-table'), 90)).toBe(getAsset('cafe-round-table').src)
```

- [ ] **Step 2: Run manifest test and verify RED**

Run: `npm test -- src/assets/manifest.test.ts`

Expected: FAIL because directional sources and resolver do not exist.

- [ ] **Step 3: Generate and process direction sheets**

For each of the eight assets, use its existing 0° PNG as the visual reference. Generate a four-view sprite sheet with the same warm handcrafted pixel-art palette, orthographic top-down game perspective, proportions, lighting direction, transparent-ready silhouette, and no labels or shadows outside the object. Views must be ordered 0°, 90°, 180°, 270° and depict the object rebuilt from each side rather than rotating the bitmap.

Crop each sheet into four equal canvases, remove the chroma background with the existing image-generation chroma-key script, and save under `src/assets/cafe/directions/`. Keep consistent canvas dimensions within each asset family. Visually inspect at least counter, chair, sofa, and bookshelf sheets before manifest integration.

- [ ] **Step 4: Add manifest direction maps and resolver**

```ts
export interface AssetDefinition {
  id: string
  name: string
  category: AssetCategory
  src: string
  sizeInHalfGrid: { width: number; height: number }
  anchor: HalfGridPoint
  defaultCollision: CollisionRect[]
  kind: 'asset' | 'placeholder'
  directionalSources?: Partial<Record<CardinalRotation, string>>
}

export const getAssetSource = (asset: AssetDefinition, rotation: CardinalRotation) =>
  asset.directionalSources?.[rotation] ?? asset.src
```

Import the 32 direction images explicitly. Add a complete four-key map only to the eight agreed furniture assets. Keep all other definitions unchanged.

- [ ] **Step 5: Run focused tests and build**

Run: `npm test -- src/assets/manifest.test.ts && npm run build`

Expected: test PASS and build exits 0; existing bundle/image-size warnings are allowed.

- [ ] **Step 6: Commit**

```powershell
git add src/assets
git commit -m "feat: add four-direction cafe furniture"
```

### Task 4: Canvas direction images with fixed anchor and selection bounds

**Files:**
- Modify: `src/canvas/ObjectLayer.tsx`
- Modify: `src/canvas/ObjectLayer.test.tsx`
- Modify: `src/canvas/EditorCanvas.tsx`
- Modify: `src/canvas/EditorCanvas.test.tsx`

**Interfaces:**
- Consumes: `MapObject.rotation`, `rotatedBounds(...)`, `getAssetSource(...)`
- Preserves: drag callbacks continue returning the object's anchor world position

- [ ] **Step 1: Write failing canvas tests**

Render a directional non-square object with `rotation: 90`, assert it loads the 90° source without applying Konva bitmap rotation and remains positioned from the transformed anchor bounds. Assert the selection rectangle uses swapped dimensions and transformed offsets. Add a drag assertion proving direction does not change the committed anchor position. Also assert a symmetric asset at 90° loads its original source.

```ts
expect(useAssetImage).toHaveBeenCalledWith(getAsset('cafe-sofa').directionalSources?.[90])
expect(objectImage.props.rotation).toBeUndefined()
expect(selectionRect.props.width).toBe(asset.sizeInHalfGrid.height * halfGrid)
expect(selectionRect.props.height).toBe(asset.sizeInHalfGrid.width * halfGrid)
```

- [ ] **Step 2: Run canvas tests and verify RED**

Run: `npm test -- src/canvas/ObjectLayer.test.tsx src/canvas/EditorCanvas.test.tsx`

Expected: FAIL because canvas objects and selection bounds ignore rotation.

- [ ] **Step 3: Select the direction source and preserve the world anchor**

Resolve the image with `getAssetSource(asset, object.rotation)`. Do not apply Konva rotation to the bitmap. Use `rotatedBounds` to position the direction image's bounding canvas around the unchanged object anchor:

```tsx
<Group
  x={(object.position.x + bounds.x) * halfGrid}
  y={(object.position.y + bounds.y) * halfGrid}
>
  <KonvaImage
    width={bounds.width * halfGrid}
    height={bounds.height * halfGrid}
    image={image}
  />
</Group>
```

Update drag snapping so the top-left group coordinate is converted back to the unchanged anchor by subtracting the rotated `bounds.x`/`bounds.y` offset. A drag ending at the same visual anchor must return the original `object.position`.

- [ ] **Step 4: Render transformed selection bounds**

Use `rotatedBounds` to compute the selection rectangle's offset and size from the same anchor world position. Do not rotate a second time at the selection layer.

- [ ] **Step 5: Run focused canvas tests**

Run: `npm test -- src/canvas/ObjectLayer.test.tsx src/canvas/EditorCanvas.test.tsx`

Expected: all canvas tests PASS.

- [ ] **Step 6: Commit**

```powershell
git add src/canvas
git commit -m "feat: render anchored object rotation"
```

### Task 5: Property controls, history, persistence, and responsive E2E

**Files:**
- Modify: `src/panels/PropertyPanel.tsx`
- Modify: `src/panels/panels.test.tsx`
- Modify: `src/app/editor.css`
- Modify: `src/editor/editorStore.test.ts`
- Modify: `src/persistence/persistenceUI.test.tsx`
- Modify: `e2e/editor.spec.ts`
- Modify: `e2e/editor-mobile.spec.ts`

**Interfaces:**
- Consumes: `CardinalRotation`, existing `updateObject(...)` and store `execute(...)`
- Produces: accessible direction group labelled `方向`, with buttons `上 0°`, `右 90°`, `下 180°`, `左 270°`

- [ ] **Step 1: Write failing panel and history tests**

Select an unlocked object, click `右 90°`, and assert rotation becomes 90; undo returns 0 and redo returns 90. Assert all four buttons use `aria-pressed`, and locked objects disable them.

```ts
fireEvent.click(screen.getByRole('button', { name: '右 90°' }))
expect(currentObject().rotation).toBe(90)
act(() => useEditorStore.getState().undo())
expect(currentObject().rotation).toBe(0)
act(() => useEditorStore.getState().redo())
expect(currentObject().rotation).toBe(90)
```

- [ ] **Step 2: Run panel/store tests and verify RED**

Run: `npm test -- src/panels/panels.test.tsx src/editor/editorStore.test.ts`

Expected: FAIL because direction controls do not exist.

- [ ] **Step 3: Implement four direction buttons**

```tsx
<div aria-label="方向" className="rotation-control" role="group">
  {ROTATIONS.map(({ value, label }) => (
    <button
      aria-pressed={object.rotation === value}
      disabled={object.locked}
      key={value}
      onClick={() => execute(updateObject(activeSceneId, object.id, { rotation: object.rotation }, { rotation: value }))}
      type="button"
    >
      {label}
    </button>
  ))}
</div>
```

Style a two-column/four-button desktop group and preserve at least 44×44px targets in the mobile drawer.

- [ ] **Step 4: Add persistence and E2E coverage**

Extend the furnished café E2E flow: select a non-square sofa or counter, choose `右 90°`, export JSON, assert `rotation: 90`, import that JSON, and assert the same direction remains selected. On 390px mobile, open the property drawer and verify all four direction buttons are visible, at least 44px, and the document has no horizontal overflow.

- [ ] **Step 5: Run focused feature verification**

Run: `npm test -- src/panels/panels.test.tsx src/editor/editorStore.test.ts src/persistence/persistenceUI.test.tsx && npm run e2e`

Expected: focused unit tests and all Playwright tests PASS.

- [ ] **Step 6: Run the complete release gate**

Run: `npm test && npm run build && npm run e2e && git diff --check`

Expected: exit 0 for all commands. Build may retain the existing non-blocking Vite chunk-size warning; no new TypeScript, browser console, overflow, or test errors are allowed.

- [ ] **Step 7: Commit**

```powershell
git add src e2e
git commit -m "feat: add object direction controls"
```
