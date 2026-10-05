@echo off
setlocal
cd /d "%~dp0"
if not defined PORT set "PORT=3000"
set "URL=http://127.0.0.1:%PORT%"

rem Already running? Then just open it.
call :ping
if %errorlevel%==0 goto open

if not exist "data" mkdir "data"
set "HOSTNAME=127.0.0.1"
set "NODE_ENV=production"
set "LOUNGE_DATA_DIR=%~dp0data"
echo Starting the lounge app...
rem Hidden window (a visible console can freeze the app if someone clicks inside it). Output goes to data\server.log.
powershell -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath '%~dp0node\node.exe' -ArgumentList '\"%~dp0app\server.js\"' -RedirectStandardOutput '%~dp0data\server.log' -RedirectStandardError '%~dp0data\server-error.log'"

set /a tries=0
:wait
set /a tries+=1
if %tries% gtr 45 goto failed
call :ping
if %errorlevel%==0 goto open
ping -n 2 127.0.0.1 >nul
goto wait

:failed
echo.
echo The app did not start. The reason is in the data folder: server-error.log
echo (open it with Notepad). Send it to your support person if you are not sure.
echo If another program is using port %PORT%, close it and try again.
pause
exit /b 1

:open
if defined LOUNGE_NO_BROWSER exit /b 0
if not exist "data\.shortcut-made" call :shortcut
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" goto edge86
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" goto edge64
start "" "%URL%"
exit /b 0
:edge86
start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL%
exit /b 0
:edge64
start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%URL%
exit /b 0

:ping
powershell -NoProfile -Command "try { $null = Invoke-WebRequest -UseBasicParsing '%URL%/api/health' -TimeoutSec 2; exit 0 } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%

:shortcut
powershell -NoProfile -Command "$p = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Gaming Lounge.lnk'; if (-not (Test-Path $p)) { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($p); $s.TargetPath = '%~dp0start.bat'; $s.WorkingDirectory = '%~dp0'; $s.WindowStyle = 7; $s.Save() }" >nul 2>&1
echo made> "data\.shortcut-made"
exit /b 0
