; Instalador do app. Compilado por "npm run dist"; os caminhos são relativos à pasta build.
Unicode true
ManifestDPIAware true
!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh

!define NOME "Provas da Defensoria"
!define EXE "${NOME}.exe"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\ProvasDaDefensoria"

Name "${NOME}"
OutFile "${SAIDA}"
; Instala só para o usuário atual: não pede senha de administrador.
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
SetCompressor /SOLID lzma
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=${LANG_PORTUGUESEBR} "ProductName" "${NOME}"
VIAddVersionKey /LANG=${LANG_PORTUGUESEBR} "FileDescription" "Instalador do ${NOME}"
VIAddVersionKey /LANG=${LANG_PORTUGUESEBR} "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=${LANG_PORTUGUESEBR} "LegalCopyright" "${NOME}"

; O Windows não deixa apagar um programa aberto: se falhar, pede para fechar.
!macro FecharApp un
Function ${un}FecharApp
  tentar:
  IfFileExists "$INSTDIR\${EXE}" 0 livre
  ClearErrors
  Delete "$INSTDIR\${EXE}"
  IfErrors 0 livre
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Feche o ${NOME} e clique em Repetir." /SD IDCANCEL IDRETRY tentar
    Abort
  livre:
FunctionEnd
!macroend
!insertmacro FecharApp ""
!insertmacro FecharApp "un."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Este app precisa do Windows de 64 bits." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Section
  Call FecharApp
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "${ORIGEM}/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"

  CreateShortcut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${EXE}"

  WriteRegStr HKCU "${CHAVE}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "Publisher" "${NOME}"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegStr HKCU "${CHAVE}" "QuietUninstallString" '"$INSTDIR\Desinstalar.exe" /S'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${CHAVE}" "EstimatedSize" $0
SectionEnd

Function .onInstSuccess
  IfSilent +2
    Exec '"$INSTDIR\${EXE}"'
FunctionEnd

; As provas e o desempenho ficam em %APPDATA% e não são apagados aqui.
Section "Uninstall"
  Call un.FecharApp
  Delete "$DESKTOP\${NOME}.lnk"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CHAVE}"
SectionEnd
