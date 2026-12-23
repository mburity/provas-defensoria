; Abre o app a partir da pasta. Não instala nada.
Unicode true
Name "Provas da Defensoria"
OutFile "${SAIDA}"
Icon "../build/icon.ico"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Provas da Defensoria"
VIAddVersionKey "FileDescription" "Abre o app Provas da Defensoria"
VIAddVersionKey "FileVersion" "1.0.0.0"
VIAddVersionKey "LegalCopyright" ""
Section
  IfFileExists "$EXEDIR\programa\Provas da Defensoria.exe" abre
  MessageBox MB_OK|MB_ICONEXCLAMATION "Não achei o app. Clique com o botão direito no arquivo .zip, escolha Extrair tudo e abra pela pasta extraída."
  Quit
  abre:
  SetOutPath "$EXEDIR"
  Exec '"$EXEDIR\programa\Provas da Defensoria.exe"'
SectionEnd
