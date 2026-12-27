@echo off
rem Copy the built website (live + config.js) into COMLAB-Share, ready to upload
robocopy "%~dp0live" "%~dp0..\COMLAB-Share" /E /NFL /NDL /NJH /NJS /NP
if %ERRORLEVEL% GEQ 8 goto failed
copy /Y "%~dp0config.js" "%~dp0..\COMLAB-Share\config.js" >nul
if errorlevel 1 goto failed
start "" "%~dp0.."
exit /b 0

:failed
echo Copy failed. Please send a photo of this window.
pause
