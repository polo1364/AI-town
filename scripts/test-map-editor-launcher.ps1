$ErrorActionPreference = 'Stop'

$project = Split-Path -Parent $PSScriptRoot
$required = @(
    'start-map-editor.bat',
    'stop-map-editor.bat',
    'scripts\map-editor-launcher.ps1'
)

foreach ($relativePath in $required) {
    $fullPath = Join-Path $project $relativePath
    if (-not (Test-Path -LiteralPath $fullPath)) {
        throw "Missing launcher file: $relativePath"
    }
}

$vbsFiles = @(Get-ChildItem -LiteralPath $project -Filter '*.vbs')
if ($vbsFiles.Count -ne 2) {
    throw "Expected exactly two VBS entry points, found $($vbsFiles.Count)"
}
foreach ($file in $vbsFiles) {
    $content = Get-Content -LiteralPath $file.FullName -Raw
    if ($content -notmatch '\.Run\s+.+,\s*0\s*,') {
        throw "$($file.Name) must run its BAT with hidden window style 0"
    }
}

$startBat = Get-Content -LiteralPath (Join-Path $project 'start-map-editor.bat') -Raw
$stopBat = Get-Content -LiteralPath (Join-Path $project 'stop-map-editor.bat') -Raw
if ($startBat -notmatch '-WindowStyle Hidden' -or $startBat -notmatch '-Action Start') {
    throw 'Start BAT must delegate to the hidden PowerShell Start action'
}
if ($stopBat -notmatch '-WindowStyle Hidden' -or $stopBat -notmatch '-Action Stop') {
    throw 'Stop BAT must delegate to the hidden PowerShell Stop action'
}

$helper = Get-Content -LiteralPath (Join-Path $project 'scripts\map-editor-launcher.ps1') -Raw
foreach ($contract in @("ValidateSet\('Start', 'Stop'\)", 'MAP_EDITOR_NO_BROWSER', '--strictPort', 'ParentProcessId')) {
    if ($helper -notmatch $contract) {
        throw "PowerShell helper is missing contract: $contract"
    }
}

$gitignore = Get-Content -LiteralPath (Join-Path $project '.gitignore') -Raw
foreach ($artifact in @('.map-editor.pid', '.map-editor.log', '.map-editor.error.log')) {
    if ($gitignore -notmatch [regex]::Escape($artifact)) {
        throw ".gitignore is missing $artifact"
    }
}

Write-Host 'Launcher contract checks passed.'
