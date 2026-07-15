@echo off
setlocal
pushd "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0scripts\map-editor-launcher.ps1" -Action Start
set "EXIT_CODE=%ERRORLEVEL%"
popd
exit /b %EXIT_CODE%
