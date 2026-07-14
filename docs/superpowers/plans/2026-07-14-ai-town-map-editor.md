# AI Town Map Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a responsive browser map editor that creates outdoor and indoor pixel-map scenes, supports grid terrain and draggable objects, validates navigation metadata, and imports/exports stable JSON.

**Architecture:** React renders the editor shell and forms, while `react-konva` renders the interactive canvas from a pure TypeScript `MapProject`. All mutations pass through reversible commands in a focused editor store. Zod validates persistence and file boundaries; IndexedDB stores only validated project snapshots.

**Tech Stack:** Vite, React, TypeScript strict mode, Konva/react-konva, Zustand, Zod, idb, Vitest, React Testing Library, Playwright

## Global Constraints

- The first release supports one outdoor scene and one indoor scene.
- Default grid size is 24 px; saved positions use integer half-grid units.
- Terrain is tile-based; objects snap to the grid or half-grid.
- Arbitrary rotation, free scaling, user-uploaded assets, backend services, AI behavior, and cloud sync are out of scope.
- Desktop uses three columns; tablet and mobile use drawers with 44×44 CSS pixel minimum touch targets.
- The editor must remain usable at 100×100 tiles and 500 objects.
- Every imported, exported, or persisted project must pass the same Zod schema.
- Missing asset images render a labeled placeholder instead of crashing.

---

## Planned File Structure

```text
src/
  app/App.tsx                      editor composition only
  app/editor.css                   responsive shell and shared controls
  domain/mapProject.ts             domain types and constructors
  domain/mapProjectSchema.ts       Zod boundary schema
  domain/mapProject.test.ts        domain and schema tests
  editor/commands.ts               reversible mutations
  editor/commands.test.ts          undo/redo behavior
  editor/editorStore.ts            active project and UI selection
  editor/editorStore.test.ts       store integration tests
  canvas/EditorCanvas.tsx          Konva stage and input routing
  canvas/TerrainLayer.tsx          tile drawing
  canvas/ObjectLayer.tsx           object rendering and dragging
  canvas/assetImage.ts             image loading and fallback state
  canvas/EditorCanvas.test.tsx     canvas behavior tests
  panels/AssetLibrary.tsx          built-in asset selection
  panels/LayerPanel.tsx            ordering, visibility, locking
  panels/PropertyPanel.tsx         selected-object editing
  panels/ValidationPanel.tsx       actionable validation issues
  panels/panels.test.tsx           panel integration tests
  persistence/projectRepository.ts IndexedDB validated snapshots
  persistence/projectFiles.ts      import/export services
  persistence/persistence.test.ts  boundary and recovery tests
  preview/navigation.ts            collision grid and path reachability
  preview/navigation.test.ts       path tests
  preview/PreviewOverlay.tsx       collision/path overlay
  validation/projectValidation.ts  cross-reference validation
  validation/projectValidation.test.ts
  assets/manifest.ts               replaceable built-in assets
  assets/placeholders/*.svg        temporary test art
e2e/editor.spec.ts                 desktop workflow
e2e/editor-mobile.spec.ts          touch-sized responsive workflow
playwright.config.ts
```

### Task 1: Scaffold the App and Lock the Domain Contract

**Files:**
- Create: `package.json`, `vite.config.ts`, `vitest.setup.ts`, `src/main.tsx`
- Create: `src/domain/mapProject.ts`, `src/domain/mapProjectSchema.ts`
- Test: `src/domain/mapProject.test.ts`

**Interfaces:**
- Produces: `MapProject`, `MapScene`, `MapObject`, `createEmptyProject()`, `mapProjectSchema`
- Coordinates are `{ x: number; y: number }` integer half-grid units.

- [ ] **Step 1: Initialize Git and scaffold the Vite TypeScript app**

Run:

```powershell
git init
npm create vite@latest .vite-scaffold -- --template react-ts
Get-ChildItem -Force .vite-scaffold | Move-Item -Destination .
Remove-Item -Recurse -Force .vite-scaffold
npm install konva react-konva zustand zod idb
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom @playwright/test
```

Expected: Vite files exist and `npm run build` exits 0. React officially documents the `react-ts` Vite template; Konva officially documents installing `react-konva konva`.

- [ ] **Step 2: Add test scripts and strict checks**

Set scripts in `package.json`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "e2e": "playwright test"
  }
}
```

Configure Vitest with `environment: "jsdom"` and `setupFiles: ["./vitest.setup.ts"]`.

- [ ] **Step 3: Write the failing domain test**

```ts
it("creates one outdoor and one indoor scene", () => {
  const project = createEmptyProject("Demo");
  expect(project.gridSize).toBe(24);
  expect(project.scenes.map((scene) => scene.kind)).toEqual(["outdoor", "indoor"]);
  expect(mapProjectSchema.parse(project)).toEqual(project);
});
```

Run: `npm test -- src/domain/mapProject.test.ts`
Expected: FAIL because the domain modules do not exist.

- [ ] **Step 4: Implement the minimal typed contract**

```ts
export type SceneKind = "outdoor" | "indoor";
export type HalfGridPoint = { x: number; y: number };
export type CollisionRect = { x: number; y: number; width: number; height: number };

export interface MapObject {
  id: string;
  assetId: string;
  name: string;
  position: HalfGridPoint;
  layerId: string;
  visible: boolean;
  locked: boolean;
  collision: CollisionRect[];
  interaction: null | { action: string; standAt: HalfGridPoint; facing: "up" | "down" | "left" | "right" };
}

export interface MapScene {
  id: string;
  name: string;
  kind: SceneKind;
  width: number;
  height: number;
  tileLayers: { id: string; name: string; tiles: Record<string, string> }[];
  objects: MapObject[];
  spawnPoints: { id: string; position: HalfGridPoint }[];
  portals: { id: string; position: HalfGridPoint; targetSceneId: string; targetSpawnId: string }[];
}

export interface MapProject {
  schemaVersion: 1;
  projectId: string;
  name: string;
  gridSize: 24;
  assetPackIds: string[];
  scenes: MapScene[];
}
```

Use matching strict Zod objects with `.int()` on all half-grid coordinates and `.positive()` on scene dimensions.

- [ ] **Step 5: Verify and commit**

Run: `npm test -- src/domain/mapProject.test.ts; npm run build`
Expected: domain test PASS and build exits 0.

```powershell
git add package.json package-lock.json vite.config.ts vitest.setup.ts src
git commit -m "feat: define map project contract"
```

### Task 2: Add Reversible Commands and the Editor Store

**Files:**
- Create: `src/editor/commands.ts`, `src/editor/editorStore.ts`
- Test: `src/editor/commands.test.ts`, `src/editor/editorStore.test.ts`

**Interfaces:**
- Consumes: `MapProject`, `MapObject`, `HalfGridPoint`
- Produces: `EditorCommand`, `execute(command)`, `undo()`, `redo()`, `useEditorStore`

- [ ] **Step 1: Write failing command tests**

```ts
it("records a drag as one reversible command", () => {
  const before = fixtureProject();
  const command = moveObject("indoor", "table", { x: 8, y: 10 }, { x: 12, y: 10 });
  const after = command.apply(before);
  expect(findObject(after, "table").position).toEqual({ x: 12, y: 10 });
  expect(command.revert(after)).toEqual(before);
});
```

Run: `npm test -- src/editor`
Expected: FAIL because commands are undefined.

- [ ] **Step 2: Implement immutable commands**

```ts
export interface EditorCommand {
  label: string;
  apply(project: MapProject): MapProject;
  revert(project: MapProject): MapProject;
}

export const moveObject = (
  sceneId: string,
  objectId: string,
  from: HalfGridPoint,
  to: HalfGridPoint,
): EditorCommand => ({
  label: "Move object",
  apply: (project) => updateObject(project, sceneId, objectId, { position: to }),
  revert: (project) => updateObject(project, sceneId, objectId, { position: from }),
});
```

Add equivalent commands for painting tiles, adding/deleting/updating objects, and reordering layers.

- [ ] **Step 3: Implement a history-limited store**

The store exposes `project`, `activeSceneId`, `selectedObjectId`, `past`, `future`, `execute`, `undo`, and `redo`. `execute` clears `future`; history retains the latest 100 commands. Pointer-move events update only a transient preview position; pointer-up creates one `moveObject` command.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- src/editor`
Expected: all editor tests PASS, including history truncation at 100.

```powershell
git add src/editor
git commit -m "feat: add reversible editor state"
```

### Task 3: Build the Responsive Editor Shell

**Files:**
- Create: `src/app/App.tsx`, `src/app/editor.css`
- Create: `src/panels/AssetLibrary.tsx`, `src/panels/LayerPanel.tsx`, `src/panels/PropertyPanel.tsx`
- Test: `src/panels/panels.test.tsx`

**Interfaces:**
- Consumes: `useEditorStore`
- Produces: accessible desktop columns and mobile drawers

- [ ] **Step 1: Write the failing responsive shell test**

```tsx
render(<App />);
expect(screen.getByRole("complementary", { name: "素材庫" })).toBeInTheDocument();
expect(screen.getByRole("main", { name: "地圖畫布" })).toBeInTheDocument();
expect(screen.getByRole("complementary", { name: "圖層與屬性" })).toBeInTheDocument();
```

Run: `npm test -- src/panels/panels.test.tsx`
Expected: FAIL because `App` and panels do not exist.

- [ ] **Step 2: Implement the shell and toolbar**

Use CSS Grid columns `minmax(220px, 280px) minmax(0, 1fr) minmax(260px, 320px)`. At `max-width: 900px`, render one canvas column and expose the panels through buttons with `aria-expanded` and modal drawers. Give interactive controls `min-width` and `min-height` of `44px` under the mobile media query.

- [ ] **Step 3: Connect typed panel actions**

Asset selection sets an `activeAssetId`; property edits dispatch one update command on blur/Enter; visibility and locking dispatch commands immediately. Avoid editing the store object directly.

- [ ] **Step 4: Verify desktop and mobile accessibility, then commit**

Run: `npm test -- src/panels; npm run build`
Expected: tests PASS and build exits 0.

```powershell
git add src/app src/panels src/main.tsx
git commit -m "feat: add responsive editor shell"
```

### Task 4: Implement Terrain Painting and Object Manipulation

**Files:**
- Create: `src/canvas/EditorCanvas.tsx`, `src/canvas/TerrainLayer.tsx`, `src/canvas/ObjectLayer.tsx`, `src/canvas/assetImage.ts`
- Create: `src/assets/manifest.ts`, `src/assets/placeholders/*.svg`
- Test: `src/canvas/EditorCanvas.test.tsx`

**Interfaces:**
- Produces: `AssetDefinition`, `getAsset(assetId)`, `snapToHalfGrid(pixel, gridSize)`, `EditorCanvas`

- [ ] **Step 1: Write failing snapping and fallback tests**

```ts
expect(snapToHalfGrid(31, 24)).toBe(3);
expect(getAsset("missing").kind).toBe("placeholder");
```

Run: `npm test -- src/canvas`
Expected: FAIL because helpers do not exist.

- [ ] **Step 2: Add the replaceable asset manifest**

```ts
export interface AssetDefinition {
  id: string;
  name: string;
  category: "terrain" | "building" | "furniture" | "decor" | "portal" | "interaction" | "spawn";
  src: string;
  sizeInHalfGrid: { width: number; height: number };
  anchor: HalfGridPoint;
  defaultCollision: CollisionRect[];
}
```

Provide a minimal grass, road, house, table, portal, interaction, and spawn placeholder set.

- [ ] **Step 3: Render terrain and objects**

Use separate Konva layers for terrain, objects, selection, and diagnostics. The stage handles pan/zoom; objects handle `onDragStart` and `onDragEnd`. Convert drag-end pixels to half-grid units and dispatch one command. Locked objects must set `draggable={false}`.

- [ ] **Step 4: Add terrain tools**

Pointer-down begins a tile stroke, pointer-move collects unique tile keys, and pointer-up dispatches one paint command containing before/after tile values. Implement brush, rectangle, erase, and flood fill as pure functions with focused unit tests.

- [ ] **Step 5: Verify and commit**

Run: `npm test -- src/canvas; npm run build`
Expected: canvas tests PASS and build exits 0.

```powershell
git add src/canvas src/assets
git commit -m "feat: add map canvas editing"
```

### Task 5: Add Persistence, Import, Export, and Recovery

**Files:**
- Create: `src/persistence/projectRepository.ts`, `src/persistence/projectFiles.ts`
- Test: `src/persistence/persistence.test.ts`

**Interfaces:**
- Produces: `saveProject(project)`, `loadProject(projectId)`, `importProject(text)`, `exportProject(project)`

- [ ] **Step 1: Write failing boundary tests**

```ts
await expect(importProject('{"schemaVersion":99}')).rejects.toThrow("Unsupported map project");
expect(JSON.parse(exportProject(validProject))).toEqual(validProject);
```

Run: `npm test -- src/persistence`
Expected: FAIL because services do not exist.

- [ ] **Step 2: Implement validated IndexedDB snapshots**

Use an `idb` database with `projects` and `lastValidProjects` object stores. Parse with `mapProjectSchema` before every write and after every read. Write the last valid snapshot in the same transaction as the current project.

- [ ] **Step 3: Implement safe file boundaries**

`importProject` parses text, validates schema version and returns a new object without mutating the current editor. `exportProject` validates first and returns pretty JSON. The UI asks for confirmation before replacing the active project.

- [ ] **Step 4: Add a debounced autosave coordinator**

Schedule one save 500 ms after the last committed command. Do not save transient drag positions. A failed save keeps the editor state and surfaces a retry action.

- [ ] **Step 5: Verify and commit**

Run: `npm test -- src/persistence`
Expected: import/export/recovery tests PASS.

```powershell
git add src/persistence src/app
git commit -m "feat: persist and exchange map projects"
```

### Task 6: Validate Portals and Preview Resident Reachability

**Files:**
- Create: `src/validation/projectValidation.ts`, `src/panels/ValidationPanel.tsx`
- Create: `src/preview/navigation.ts`, `src/preview/PreviewOverlay.tsx`
- Test: `src/validation/projectValidation.test.ts`, `src/preview/navigation.test.ts`

**Interfaces:**
- Produces: `ValidationIssue`, `validateProject(project)`, `buildWalkGrid(scene, manifest)`, `findPath(grid, start, goal)`

- [ ] **Step 1: Write failing validation tests**

```ts
expect(validateProject(projectWithBrokenPortal)).toContainEqual(expect.objectContaining({
  severity: "error",
  code: "PORTAL_TARGET_MISSING",
}));
```

Add tests for duplicate IDs, spawn-on-collision, missing indoor return portal, unreachable interaction, off-map object, and missing asset.

- [ ] **Step 2: Implement deterministic validation**

Return issues as `{ severity, code, message, sceneId, objectId? }`. Errors block export; warnings do not. Clicking an issue sets the active scene and selected object.

- [ ] **Step 3: Implement collision rasterization and BFS path preview**

Rasterize asset default collisions plus per-object overrides into full-grid walkability. Use four-direction BFS. Preview accepts one spawn and one interaction target and renders visited/path cells in a diagnostic Konva layer without modifying the project.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- src/validation src/preview; npm run build`
Expected: all validation and navigation tests PASS.

```powershell
git add src/validation src/preview src/panels
git commit -m "feat: validate and preview map navigation"
```

### Task 7: Complete Browser, Mobile, and Performance Verification

**Files:**
- Create: `playwright.config.ts`, `e2e/editor.spec.ts`, `e2e/editor-mobile.spec.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: complete editor UI
- Produces: repeatable release verification commands

- [ ] **Step 1: Write the desktop end-to-end flow**

The test must create outdoor terrain, place a building, switch to the indoor scene, place a table, connect a portal, add a spawn and interaction point, run path preview, export JSON, and assert `schemaVersion === 1` with two scenes.

- [ ] **Step 2: Write the mobile flow**

Use a 390×844 viewport. Assert the desktop sidebars are replaced by drawers, every primary toolbar/drawer button has a bounding box of at least 44×44, an object can be added through the drawer, and the canvas remains visible after closing it.

- [ ] **Step 3: Add the 100×100 / 500-object benchmark fixture**

Measure 20 pan/zoom/drag operations in Chromium. Record the result in test output and fail only on uncaught exceptions or operations exceeding 250 ms each; use the measurement to guide focused rendering work rather than introducing a new engine.

- [ ] **Step 4: Document exact local commands and JSON format**

README must include `npm install`, `npm run dev`, `npm test`, `npm run build`, `npx playwright install chromium`, and `npm run e2e`, plus the asset manifest replacement contract.

- [ ] **Step 5: Run the complete release gate**

Run:

```powershell
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Expected: all unit/component tests PASS, production build exits 0, desktop and mobile E2E tests PASS, and browser console contains no unhandled errors.

- [ ] **Step 6: Commit**

```powershell
git add e2e playwright.config.ts README.md
git commit -m "test: verify map editor workflows"
```

## Final Acceptance Checklist

- [ ] Outdoor and indoor scenes can be edited and linked through portals.
- [ ] Terrain tools and object drag/drop use the confirmed hybrid model.
- [ ] Undo/redo covers every committed map mutation.
- [ ] Desktop, tablet, and 390 px mobile layouts are usable.
- [ ] Imported, persisted, and exported projects use one validated schema.
- [ ] Missing assets show placeholders; invalid references appear as actionable issues.
- [ ] A spawn-to-interaction path can be previewed without changing project data.
- [ ] The complete test/build/E2E release gate passes.
