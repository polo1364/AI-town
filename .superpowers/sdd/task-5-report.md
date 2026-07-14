# Task 5 Report: Persistence, Import, Export, and Recovery

## 結果

- 新增以 `mapProjectSchema` 為唯一驗證來源的 IndexedDB repository。
- `projects` 與 `lastValidProjects` 在同一個 read/write transaction 寫入；讀取 current snapshot 失敗時回復 last-valid snapshot。
- import 僅解析並回傳驗證後的新物件，UI 在替換 active project 前要求確認。
- export 先驗證並產生含結尾換行的 pretty JSON。
- committed project 變更延遲 500 ms autosave；drag preview 不改 project，因此不排程儲存。
- save 失敗不改 editor project，顯示錯誤並保留相同 snapshot 供 Retry save。

## 修改檔案

- `src/persistence/projectRepository.ts`
- `src/persistence/projectFiles.ts`
- `src/persistence/autosaveCoordinator.ts`
- `src/persistence/persistence.test.ts`
- `src/persistence/persistenceUI.test.tsx`
- `src/app/App.tsx`
- `src/app/editor.css`
- `package.json`
- `package-lock.json`

## TDD 證據

1. RED: `npm test -- src/persistence` 因 persistence modules 不存在而失敗。
2. GREEN: repository/file/coordinator tests 通過 7/7。
3. RED: UI persistence tests 以 autosave 未呼叫、Import control 不存在、retry error UI 不存在而失敗 3/3。
4. GREEN: focused persistence tests 通過 10/10。

## 驗證

- `npm test -- src/persistence`: 2 files、10 tests passed。
- `npm test`: 7 files、55 tests passed。
- `npm run build`: TypeScript 與 Vite build passed；保留既有 >500 kB chunk warning。
- `npx oxlint src/persistence src/app/App.tsx`: passed，無輸出。
- Browser desktop: editor、Import/Export、canvas 與 side panels 正常顯示，console 無 error/warning。
- Browser mobile 390x844: Import/Export、undo/redo、mobile drawer buttons 與 canvas 均可見，工具列正常換行。

## 備註 / 風險

- Browser automation 的安全層拒絕 `fileChooser.setFiles`，因此 import confirmation 由 RTL test 覆蓋；未在 browser smoke 自動選取本機檔案。
- Browser runtime 未捕捉到程式化 Blob download event；pretty JSON 與 export boundary 由 unit test 覆蓋，桌機/手機 UI 均確認 Export control 可見。
- Vite 仍回報主 bundle 約 593 kB 的既有 size warning；本任務未做無關的 code splitting。

## Autosave Race Follow-up

- Root cause: timer/retry could call `persistPending` while an older save was still in flight, and every completion unconditionally published global status.
- Fix: serialize saves through one in-flight drain. A stale completion with a newer pending snapshot publishes no terminal state and immediately drains the latest snapshot.
- Retry retains and saves the latest failed snapshot; it cannot overlap an active save.
- Added deterministic deferred-promise tests for stale A failure with B pending, and B failure followed by retry of B.
- Fresh verification: focused persistence 12/12, full suite 57/57, build and oxlint passed.
- Browser smoke: editor rendered with persistence controls and no console warnings/errors.

## Exact Debounce Follow-up

- Root cause: the serialized drain treated every pending snapshot as immediately writable, so completion of A could save B before B's 500 ms timer elapsed.
- Fix: track pending due state separately. Only B's active timer marks it due; completion of A drains B only after that point. Explicit retry still makes the latest pending snapshot immediately eligible.
- Added a fake-timer deferred test proving B is not saved at 499 ms and is saved once at 500 ms, even when A resolves during B's debounce window.
