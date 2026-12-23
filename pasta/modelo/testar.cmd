@echo off
set ELECTRON_RUN_AS_NODE=1
"%~dp0programa\Provas da Defensoria.exe" "%~dp0app\test\tudo.js"
set SAIDA=%ERRORLEVEL%
type "%~dp0app\test\resultado.txt"
exit /b %SAIDA%
