@echo off
rem Double-click or run from cmd:   start.cmd   |   start.cmd -Production   |   start.cmd -Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
