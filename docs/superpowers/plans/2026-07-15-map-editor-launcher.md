# Map Editor Windows Launcher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe no-console-window VBS entry points backed by BAT/PowerShell helpers that start the map editor, open the browser, and stop only this project's process tree.

**Architecture:** User-facing VBS files run internal BAT files with window style 0, so no cmd/PowerShell window remains visible. BAT delegates lifecycle logic to one PowerShell helper that validates Node/npm, persists one PID, polls readiness, and safely terminates only the recorded process tree.

**Tech Stack:** Windows Batch, Windows PowerShell 5+, Node.js/npm, Vite

## Global Constraints

- User-facing `開啟地圖編輯器.vbs` and `關閉地圖編輯器.vbs` live at the root and run fully hidden.
- Internal BAT files and PowerShell helper work when the path contains spaces.
- Editor URL is exactly `http://localhost:5173`.
- Vite binds `127.0.0.1:5173` with `--strictPort`.
- Stop logic must never enumerate and terminate unrelated Node/npm/Vite processes.
- Runtime `.map-editor.pid` and `.map-editor.log` are Git-ignored.

---

### Task 1: Implement Start and Stop BAT Files

**Files:**
- Create: `start-map-editor.bat`
- Create: `stop-map-editor.bat`
- Create: `開啟地圖編輯器.vbs`
- Create: `關閉地圖編輯器.vbs`
- Create: `scripts/map-editor-launcher.ps1`
- Create: `scripts/test-map-editor-launcher.ps1`
- Modify: `.gitignore`

**Interfaces:**
- Produces `.map-editor.pid` containing the PowerShell-started npm process ID.
- Produces `.map-editor.log` containing stdout/stderr.

- [ ] **Step 1: Record expected failure before files exist**

Run:

```powershell
Test-Path '.\start-map-editor.bat'
Test-Path '.\stop-map-editor.bat'
Test-Path '.\開啟地圖編輯器.vbs'
Test-Path '.\關閉地圖編輯器.vbs'
```

Expected: all return `False`.

- [ ] **Step 2: Write and run the failing launcher contract test**

Create `scripts/test-map-editor-launcher.ps1` to assert both VBS files use `WScript.Shell.Run(..., 0, ...)`, BAT files delegate only to the project helper, runtime files are ignored, and the helper exposes `-Action Start|Stop` plus a no-browser test switch. Run it before implementation; expected failure is missing launcher files.

- [ ] **Step 3: Implement hidden VBS and internal BAT entry points**

Both VBS files resolve their own directory and call the corresponding BAT through `WScript.Shell.Run` with the second argument exactly `0`. BAT files use `@echo off`, `pushd "%~dp0"`, and call `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0scripts\map-editor-launcher.ps1" -Action Start|Stop`.

- [ ] **Step 4: Implement the PowerShell lifecycle helper**

The BAT must `pushd "%~dp0"`, check `node` and `npm`, install dependencies only when `node_modules` is absent, validate an existing PID using `Get-CimInstance Win32_Process -Filter "ProcessId = $pid"`, and otherwise start:

```powershell
$process = Start-Process -FilePath 'cmd.exe' -ArgumentList '/d','/s','/c','npm run dev -- --host 127.0.0.1 --port 5173 --strictPort' -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $logError -PassThru
```

Write `$process.Id` to `.map-editor.pid`, poll the exact URL for at most 30 seconds, then call `Start-Process 'http://localhost:5173'`. On failure, print the log location and exit nonzero.

- [ ] **Step 5: Implement safe stop in the same helper**

Read the PID as an integer, fetch only that process with `Get-CimInstance`, and validate its command line contains both the resolved project path and `npm run dev` or that it is the exact recorded `cmd.exe` launcher. Stop its descendants by querying `Win32_Process` with `ParentProcessId = <recorded PID>`, then stop the recorded PID. Never query all Node processes by name. Remove PID after success or stale PID detection.

- [ ] **Step 6: Ignore runtime files**

Append exactly:

```gitignore
.map-editor.pid
.map-editor.log
.map-editor.error.log
```

- [ ] **Step 7: Commit**

```powershell
git add .gitignore scripts 'start-map-editor.bat' 'stop-map-editor.bat' '開啟地圖編輯器.vbs' '關閉地圖編輯器.vbs'
git commit -m "feat: add Windows editor launcher"
```

### Task 2: Verify Lifecycle and Failure Modes

**Files:**
- Test: `啟動地圖編輯器.bat`
- Test: `關閉地圖編輯器.bat`

- [ ] **Step 1: Start and verify readiness**

Run the start BAT from PowerShell, then verify `Invoke-WebRequest http://localhost:5173 -UseBasicParsing` returns status 200 and `.map-editor.pid` contains one live PID.

- [ ] **Step 2: Verify idempotent start**

Run start a second time and assert the PID file value is unchanged.

- [ ] **Step 3: Stop and verify isolation**

Record the current PowerShell and unrelated Node process IDs, run the stop BAT, assert the HTTP endpoint is unavailable, the PID file is absent, and unrelated processes remain alive.

- [ ] **Step 4: Verify stale PID handling**

Write a guaranteed nonexistent positive PID to `.map-editor.pid`, run stop, and assert exit 0 plus PID removal.

- [ ] **Step 5: Run regression gate**

```powershell
npm test
npm run build
git diff --check
git status --short
```

Expected: 92 tests pass, build exits 0, diff check is clean, and only intentionally staged launcher changes exist before commit.
