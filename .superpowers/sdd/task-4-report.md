# Task 4 report

## Result

- Status: DONE_WITH_CONCERNS
- Implementation commit: `9bf429d`
- Directional objects resolve `getAssetSource(asset, object.rotation)` and render the returned bitmap without a Konva `rotation` prop (`src/canvas/ObjectLayer.tsx:38-47`, `src/canvas/ObjectLayer.test.tsx:54-64`).
- Object groups and selection rectangles share `rotatedBounds`; both use `object.position + bounds offset` and transformed dimensions (`src/canvas/ObjectLayer.tsx:40-47,56-64`, `src/canvas/EditorCanvas.tsx:96-104,274-283`).
- Drag conversion subtracts the rotated bounds offset so callbacks continue to return the unchanged world anchor (`src/canvas/ObjectLayer.tsx:20-28,48-49`, `src/canvas/ObjectLayer.test.tsx:66-74`).
- Symmetric assets at 90 degrees retain their original source through the manifest resolver fallback (`src/canvas/ObjectLayer.test.tsx:76-80`).

## TDD evidence

- RED: `npm test -- src/canvas/ObjectLayer.test.tsx src/canvas/EditorCanvas.test.tsx` failed 3 assertions: sofa used its base source, drag returned `{x:20,y:8}`, and selection y remained untransformed.
- GREEN: the same focused command passed 21/21 tests in 2 files.
- Full regression: `npm test` passed 121/121 tests in 15 files.
- Build: `npm run build` exited 0; Vite emitted only its existing chunk-size warning for a 613.92 kB JS chunk.
- Diff hygiene: `git diff --check` and `git diff --cached --check` exited 0.

## Self-review

- No bitmap rotation was added; the manifest supplies the direction-specific image.
- The same Task 2 geometry function drives image, placeholder, selection, and drag coordinates.
- Changes are limited to the two canvas components and their tests; no unrelated refactor was performed.

## Concerns

- The requested `EditorCanvas.test.tsx.bak.20260715-2310` backup was created immediately after the first test patch rather than before it, so that backup includes the Task 4 test additions. Production-file backups were created before production edits. All `.bak` and `tmp` files remain untracked and unstaged.
- Build output retains the pre-existing Vite large-chunk warning; Task 4 does not change bundling.
