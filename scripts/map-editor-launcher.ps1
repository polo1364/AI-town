param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Start', 'Stop')]
    [string]$Action
)

$ErrorActionPreference = 'Stop'

$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
$pidFile = Join-Path $project '.map-editor.pid'
$logFile = Join-Path $project '.map-editor.log'
$errorLogFile = Join-Path $project '.map-editor.error.log'
$url = 'http://localhost:5173'
$healthUrl = 'http://127.0.0.1:5173'

function Show-LauncherMessage {
    param([string]$Message, [int]$Icon = 48)

    if ($env:MAP_EDITOR_TEST_MODE -eq '1') {
        Write-Host $Message
        return
    }

    $shell = New-Object -ComObject WScript.Shell
    [void]$shell.Popup($Message, 0, 'AI Town Map Editor', $Icon)
}

function Get-RecordedProcess {
    if (-not (Test-Path -LiteralPath $pidFile)) {
        return $null
    }

    $raw = (Get-Content -LiteralPath $pidFile -Raw).Trim()
    $recordedPid = 0
    if (-not [int]::TryParse($raw, [ref]$recordedPid) -or $recordedPid -le 0) {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        return $null
    }

    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $recordedPid" -ErrorAction SilentlyContinue
    if ($null -eq $process) {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        return $null
    }

    $normalizedCommand = [string]$process.CommandLine
    # The recorded PID now belongs to something else (for example the PC was shut down
    # without pressing stop and Windows reused the number). The record is stale: forget it
    # and leave that process alone, instead of refusing to start or stop forever.
    if ($process.Name -ne 'cmd.exe' -or
        -not $normalizedCommand.Contains($project) -or
        $normalizedCommand -notmatch 'npm\s+run\s+dev') {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        return $null
    }

    return $process
}

function Test-EditorReady {
    try {
        $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -eq 200
    }
    catch {
        return $false
    }
}

function Open-EditorBrowser {
    if ($env:MAP_EDITOR_NO_BROWSER -ne '1') {
        Start-Process $url
    }
}

function Stop-ProcessTree {
    param([int]$ParentProcessId)

    $children = @(Get-CimInstance Win32_Process -Filter "ParentProcessId = $ParentProcessId" -ErrorAction SilentlyContinue)
    foreach ($child in $children) {
        Stop-ProcessTree -ParentProcessId ([int]$child.ProcessId)
    }

    Stop-Process -Id $ParentProcessId -Force -ErrorAction SilentlyContinue
}

function Start-Editor {
    if (-not (Get-Command node -ErrorAction SilentlyContinue) -or
        -not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw 'Node.js or npm was not found. Install Node.js first.'
    }

    $existing = Get-RecordedProcess
    if ($null -ne $existing) {
        for ($attempt = 0; $attempt -lt 10; $attempt++) {
            if (Test-EditorReady) {
                Open-EditorBrowser
                return
            }
            Start-Sleep -Milliseconds 300
        }
        throw "The editor process exists, but $url is not responding. Stop it and try again."
    }

    if (Test-EditorReady) {
        throw 'Port 5173 is already used by another process. The editor was not started.'
    }

    if (-not (Test-Path -LiteralPath (Join-Path $project 'node_modules'))) {
        $install = Start-Process -FilePath 'cmd.exe' -ArgumentList '/d', '/s', '/c', 'npm install' -WorkingDirectory $project -WindowStyle Hidden -Wait -PassThru
        if ($install.ExitCode -ne 0) {
            throw "npm install failed with exit code $($install.ExitCode)."
        }
    }

    Remove-Item -LiteralPath $logFile, $errorLogFile -Force -ErrorAction SilentlyContinue
    $command = "cd /d `"$project`" && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort"
    $process = Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/d', '/s', '/c', $command `
        -WorkingDirectory $project `
        -WindowStyle Hidden `
        -RedirectStandardOutput $logFile `
        -RedirectStandardError $errorLogFile `
        -PassThru
    Set-Content -LiteralPath $pidFile -Value $process.Id -Encoding ascii

    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if (Test-EditorReady) {
            Open-EditorBrowser
            return
        }
        if ($process.HasExited) {
            break
        }
        Start-Sleep -Milliseconds 500
    }

    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    throw "The map editor did not start. Check $logFile and $errorLogFile."
}

function Stop-Editor {
    $process = Get-RecordedProcess
    if ($null -eq $process) {
        Show-LauncherMessage 'The map editor is not running.' 64
        return
    }

    Stop-ProcessTree -ParentProcessId ([int]$process.ProcessId)
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

try {
    if ($Action -eq 'Start') {
        Start-Editor
    }
    else {
        Stop-Editor
    }
}
catch {
    Show-LauncherMessage $_.Exception.Message 16
    exit 1
}
