@echo off
cd /d "%~dp0backend"
python configure.py
if errorlevel 1 pause
