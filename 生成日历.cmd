@echo off
setlocal
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node"
set "NODE_PATH=%RUNTIME%\node_modules"
set "EXE=%RUNTIME%\bin\node.exe"
if not exist "%EXE%" set "EXE=node"
"%EXE%" "%~dp0scripts\render.cjs" %*
set "RESULT=%ERRORLEVEL%"
if "%~1"=="" pause
exit /b %RESULT%
