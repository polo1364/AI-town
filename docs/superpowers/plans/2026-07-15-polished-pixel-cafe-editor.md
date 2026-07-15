# Polished Pixel Cafe Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder-heavy editor with an immediately usable, warm pixel-art cafe editor containing a polished default scene and independently editable furniture.

**Architecture:** Keep the existing MapProject schema, command system, Zustand store, and Konva canvas. Add a coherent local cafe asset pack to the manifest, construct the default cafe through a focused project factory, then reskin and extend the existing panels without introducing a second editor architecture.

**Tech Stack:** React 19, TypeScript 6, Konva/react-konva, Zustand, Zod, Vitest, Testing Library, Playwright, local PNG assets generated through the host image generation tool.

## Global Constraints

- Use original warm Japanese-inspired pixel art at a top-down 3/4 angle on the existing 24px project grid, authored so visible edges remain crisp under nearest-neighbor scaling.
- Ship 15 to 20 reusable cafe assets with consistent perspective, palette, lighting, transparent backgrounds, anchors, and collision defaults.
- Keep the existing JSON schema, autosave, import/export, undo/redo, validation, collision, spawn, and portal behavior compatible.
- Desktop remains a three-column editor; mobile uses drawers and 44px minimum primary touch targets.
- Do not copy protected artwork from the reference image and do not use CSS-drawn furniture as final assets.
- Do not add a new state-management or rendering framework.

---

### Task 1: Original Cafe Asset Pack and Manifest

**Files:**
- Create: `src/assets/cafe/cafe-room-shell.png`
- Create: `src/assets/cafe/cafe-counter.png`
- Create: `src/assets/cafe/cafe-display-case.png`
- Create: `src/assets/cafe/cafe-machine.png`
- Create: `src/assets/cafe/cafe-round-table.png`
- Create: `src/assets/cafe/cafe-square-table.png`
- Create: `src/assets/cafe/cafe-chair.png`
- Create: `src/assets/cafe/cafe-sofa.png`
- Create: `src/assets/cafe/cafe-bookshelf.png`
- Create: `src/assets/cafe/cafe-cabinet.png`
- Create: `src/assets/cafe/cafe-pendant-light.png`
- Create: `src/assets/cafe/cafe-wall-light.png`
- Create: `src/assets/cafe/cafe-plant.png`
- Create: `src/assets/cafe/cafe-small-plant.png`
- Create: `src/assets/cafe/cafe-rug.png`
- Create: `src/assets/cafe/wood-floor.png`
- Create: `src/assets/cafe/warm-wall.png`
- Modify: `src/assets/manifest.ts`
- Create: `src/assets/manifest.test.ts`

**Interfaces:**
- Consumes: existing `AssetDefinition`, `getAsset(assetId)`, and Vite image imports.
- Produces: `cafeAssets: readonly AssetDefinition[]` and manifest IDs `cafe-room-shell`, `cafe-counter`, `cafe-display-case`, `cafe-machine`, `cafe-round-table`, `cafe-square-table`, `cafe-chair`, `cafe-sofa`, `cafe-bookshelf`, `cafe-cabinet`, `cafe-pendant-light`, `cafe-wall-light`, `cafe-plant`, `cafe-small-plant`, `cafe-rug`, `wood-floor`, and `warm-wall`.

- [ ] **Step 1: Write the failing manifest contract test**

```ts
import { describe, expect, it } from 'vitest'
import { assets, getAsset } from './manifest'

describe('cafe asset pack', () => {
  it('registers a complete original cafe pack with usable geometry', () => {
    const cafeIds = assets.map(({ id }) => id).filter((id) => id.startsWith('cafe-'))
    expect(cafeIds.length).toBeGreaterThanOrEqual(15)
    for (const id of [...cafeIds, 'wood-floor', 'warm-wall']) {
      const asset = getAsset(id)
      expect(asset.kind).toBe('asset')
      expect(asset.src).toMatch(/\.(png|webp)$/)
      expect(asset.sizeInHalfGrid.width).toBeGreaterThan(0)
      expect(asset.sizeInHalfGrid.height).toBeGreaterThan(0)
    }
  })
})
```

- [ ] **Step 2: Run the test and confirm the pack is absent**

Run: `npm test -- src/assets/manifest.test.ts`

Expected: FAIL because no `cafe-` assets exist.

- [ ] **Step 3: Generate the original raster assets**

Use the `imagegen` skill and host image generation tool. Generate transparent-background pixel-art furniture as separate assets, and opaque seamless floor/wall tiles. Require a shared palette of walnut brown, cream plaster, muted forest green, amber light, and restrained teal accents; no text, logos, characters, or baked selection outlines. Inspect each output before accepting it.

- [ ] **Step 4: Register exact geometry in the manifest**

Add each imported PNG through the existing `asset()` helper. Use half-grid sizes matching the rendered footprint; include non-empty collision rectangles for solid furniture, expressed relative to the object origin. Keep terrain assets categorized as `terrain`, the room shell as `building`, furniture as `furniture`, and plants/lights/rug as `decor`.

- [ ] **Step 5: Run the focused test and build**

Run: `npm test -- src/assets/manifest.test.ts && npm run build`

Expected: manifest test PASS and Vite build PASS with all image imports resolved.

- [ ] **Step 6: Commit**

```powershell
git add src/assets/cafe src/assets/manifest.ts src/assets/manifest.test.ts
git commit -m "feat: add original pixel cafe asset pack"
```

---

### Task 2: Polished Default Cafe Project

**Files:**
- Create: `src/domain/cafeProject.ts`
- Create: `src/domain/cafeProject.test.ts`
- Modify: `src/editor/editorStore.ts`

**Interfaces:**
- Consumes: `MapProject`, `MapObject`, and asset IDs from Task 1.
- Produces: `createCafeProject(projectId?: string): MapProject`, used as the store's initial project without changing the persisted schema.

- [ ] **Step 1: Write the failing factory tests**

```ts
import { describe, expect, it } from 'vitest'
import { createCafeProject } from './cafeProject'

describe('createCafeProject', () => {
  it('opens on a furnished indoor cafe', () => {
    const project = createCafeProject('cafe-test')
    const cafe = project.scenes.find(({ id }) => id === 'cafe-interior')
    expect(project.projectId).toBe('cafe-test')
    expect(cafe?.kind).toBe('indoor')
    expect(cafe?.objects.length).toBeGreaterThanOrEqual(15)
    expect(cafe?.objects.some(({ assetId }) => assetId === 'cafe-room-shell')).toBe(true)
    expect(cafe?.objects.every(({ position }) => Number.isInteger(position.x) && Number.isInteger(position.y))).toBe(true)
  })
})
```

- [ ] **Step 2: Run the test and verify failure**

Run: `npm test -- src/domain/cafeProject.test.ts`

Expected: FAIL because `createCafeProject` does not exist.

- [ ] **Step 3: Implement the deterministic cafe factory**

Create a 32×24 tile indoor scene named `咖啡館室內`; object positions remain expressed in the schema's existing half-grid coordinates. Place a locked room shell first, then counter/display equipment, seating groups, shelving, lights, plants, and rug as independent objects. Give every object a stable ID, Chinese display name, correct layer ID, visibility/lock flags, collision copied from the asset definition, and `interaction: null` except the counter, display case, bookshelf, and tables, which receive explicit actions and stand positions.

- [ ] **Step 4: Make the editor store start with the cafe**

Replace only the store's initial `createEmptyProject(...)` call with `createCafeProject()`. Do not alter loading, history, selection, or persistence behavior.

- [ ] **Step 5: Run focused and regression tests**

Run: `npm test -- src/domain/cafeProject.test.ts src/editor/editorStore.test.ts`

Expected: both files PASS; existing history tests retain their previous assertions.

- [ ] **Step 6: Commit**

```powershell
git add src/domain/cafeProject.ts src/domain/cafeProject.test.ts src/editor/editorStore.ts
git commit -m "feat: open editor with furnished cafe scene"
```

---

### Task 3: Pixel Rendering and Asset Library

**Files:**
- Modify: `src/canvas/ObjectLayer.tsx`
- Modify: `src/canvas/TerrainLayer.tsx`
- Modify: `src/canvas/EditorCanvas.tsx`
- Modify: `src/canvas/EditorCanvas.test.tsx`
- Modify: `src/panels/AssetLibrary.tsx`
- Modify: `src/panels/panels.test.tsx`

**Interfaces:**
- Consumes: Task 1 asset definitions and Task 2 default scene.
- Produces: crisp nearest-neighbor object/terrain rendering, real asset thumbnails, category filters, and accessible selected-asset state.

- [ ] **Step 1: Add failing UI tests**

Add assertions that the asset library renders `<img src={getAsset(id).src}>`, exposes category buttons for `全部`, `建築`, `家具`, and `裝飾`, and filters without changing the selected asset. Extend the canvas test to assert the furnished scene object count and that the Konva terrain/object layers receive `imageSmoothingEnabled={false}`.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/panels/panels.test.tsx src/canvas/EditorCanvas.test.tsx`

Expected: FAIL because previews are symbols, filters do not exist, and image smoothing is not disabled.

- [ ] **Step 3: Implement the asset library**

Resolve each ID with `getAsset`, group categories into the four user-facing filters, render the actual local image with its localized name, and keep the existing `onSelectAsset`/`onAddAsset` contract. Unknown assets remain visible through the placeholder definition.

- [ ] **Step 4: Make Konva rendering pixel-sharp**

Set `imageSmoothingEnabled={false}` on the furniture and terrain Konva layers, use whole-pixel destination sizes, preserve the existing anchor math, change the selection outline to warm teal, and reduce diagnostic grid contrast so it supports rather than obscures the artwork.

- [ ] **Step 5: Run focused tests and build**

Run: `npm test -- src/panels/panels.test.tsx src/canvas/EditorCanvas.test.tsx && npm run build`

Expected: tests and build PASS.

- [ ] **Step 6: Commit**

```powershell
git add src/canvas src/panels/AssetLibrary.tsx src/panels/panels.test.tsx
git commit -m "feat: render crisp cafe assets in editor"
```

---

### Task 4: Reference-Quality Desktop and Mobile Editor UI

**Files:**
- Modify: `src/app/App.tsx`
- Modify: `src/app/editor.css`
- Modify: `src/index.css`
- Modify: `src/panels/LayerPanel.tsx`
- Modify: `src/panels/PropertyPanel.tsx`
- Modify: `src/panels/panels.test.tsx`
- Modify: `e2e/editor.spec.ts`

**Interfaces:**
- Consumes: existing editor store selectors and commands, Task 3 asset library.
- Produces: warm desktop three-column layout, compact layer controls, editable object fields through `updateObject`, and mobile drawers.

- [ ] **Step 1: Write failing component and E2E expectations**

Add component assertions for localized headings `素材庫`, `圖層列表`, and `屬性面板`; real X/Y fields; visibility, lock, duplicate, and delete controls. Add E2E locators for the warm editor shell, cafe scene, an actual cafe asset thumbnail, a draggable sofa, and both mobile drawer buttons.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/panels/panels.test.tsx`

Expected: FAIL on missing localized controls and editable fields.

- [ ] **Step 3: Implement localized toolbar and panels**

Replace garbled/English visible copy with Traditional Chinese. Keep import/export behavior intact. Add X/Y editing through `updateObject`; add duplicate/delete buttons using the existing command/session-ID helpers; preserve undo/redo for every mutation.

- [ ] **Step 4: Implement the warm visual system**

Use cream surfaces, thin brown borders, teal selection, coral primary action, compact 12–14px panel typography, and a dark gridded canvas surround. Match the reference hierarchy without copying its assets. Keep desktop column minimums at 220px/0/280px and switch to full-height drawers at 900px.

- [ ] **Step 5: Verify component tests and production build**

Run: `npm test -- src/panels/panels.test.tsx && npm run build`

Expected: PASS.

- [ ] **Step 6: Run desktop and mobile E2E**

Run: `npm run e2e`

Expected: all configured Chromium projects PASS with no console errors.

- [ ] **Step 7: Commit**

```powershell
git add src/app src/index.css src/panels e2e/editor.spec.ts
git commit -m "feat: polish cafe editor workspace"
```

---

### Task 5: Final Visual QA and Release Gate

**Files:**
- Modify only files responsible for defects found during this task.

**Interfaces:**
- Consumes: completed Tasks 1 through 4.
- Produces: verified desktop/mobile editor with no known release-blocking regressions.

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test && npm run build && npm run e2e`

Expected: 92 existing tests plus new tests PASS, build PASS, E2E PASS. The existing bundle-size warning may remain non-blocking unless size materially increases because of code rather than image assets.

- [ ] **Step 2: Inspect the desktop editor at 1440×900**

Verify the complete cafe is visible on first load, thumbnails match canvas assets, panels do not clip, drag/select/undo work, and pixel edges remain crisp at 100% and 200% zoom.

- [ ] **Step 3: Inspect mobile at 390×844 and tablet at 820×1180**

Verify both drawers open/close, controls meet 44px touch targets, canvas pan/zoom remains usable, and no horizontal page overflow occurs.

- [ ] **Step 4: Check persistence compatibility**

Export the default cafe, import it back, reload, and verify object count, positions, interactions, and asset IDs are unchanged.

- [ ] **Step 5: Run repository hygiene checks**

Run: `git diff --check && git status --short`

Expected: no whitespace errors and only intentional changes before the final commit.

- [ ] **Step 6: Commit any QA fixes**

```powershell
git add <only-files-fixed-during-qa>
git commit -m "fix: finish pixel cafe visual QA"
```
