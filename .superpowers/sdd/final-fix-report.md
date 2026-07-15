# Final branch review fixes

## Result

- Portal render objects and portal metadata now share IDs and positions. Adding a portal creates both visible endpoints; object moves synchronize metadata; deletion removes and undo restores the paired metadata. Focused reversible portal move/delete commands are available.
- Scene dimensions are positive integers; collision dimensions are positive integers; all half-grid coordinates remain integers. Semantic validation now reports `SPAWN_OFF_MAP` and `PORTAL_OFF_MAP`.
- Drag conversion restores non-zero asset anchors before committing domain coordinates.
- Autosave exposes async `flush()` and unsaved-state detection. React teardown requests a flush, while browser lifecycle uses `beforeunload` only as an unsaved warning.
- Mobile E2E uses named required controls, asserts the property dialog and nonzero controls, and Playwright does not reuse an existing release server.

## TDD evidence

Initial focused RED: 4 failing tests / 43 total, one each for portal synchronization, schema bounds, semantic off-map validation, and autosave flush. After minimal fixes, the focused suite reached green. Added integration coverage verifies portal drag -> undo -> redo -> export with visible object and saved metadata positions equal and reciprocal target valid.

## Verification

- `npm test`: 11 files, 87 tests passed.
- `npm run build`: passed; 197 modules transformed. Existing Vite warning remains for a 602.91 kB JS chunk (182.64 kB gzip).
- `npm run e2e`: 3 tests passed in 5.0s.
- 100x100 / 500-object benchmark: drag 42.3-139.8 ms, pan 63.4-114.3 ms, zoom 44.9-93.0 ms.
- `git diff --check`: passed; only Git LF-to-CRLF working-copy notices were printed.

## Risks

- `beforeunload` is intentionally a warning only; browsers cannot guarantee asynchronous writes during unload.
- Bundle-size warning predates and is outside this focused correctness change.
