@echo off
setlocal
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node"
set "NODE_PATH=%RUNTIME%\node_modules"
"%RUNTIME%\bin\node.exe" "%~dp0scripts\render.cjs" %*
if "%~1"=="" pause
