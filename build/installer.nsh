!macro killAthosProcesses
  DetailPrint "Encerrando processos antigos do Athos..."
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"`
  Pop $0
  Pop $1
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c taskkill /F /T /IM "pizzaria.exe"`
  Pop $0
  Pop $1
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c taskkill /F /T /IM "Pizzaria PDV.exe"`
  Pop $0
  Pop $1
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c taskkill /F /T /IM "Athos.exe"`
  Pop $0
  Pop $1
  Sleep 1500
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ZwBwAHMAIAAiAFMAaQBzAHQAZQBtAGEAIABkAGUAIABQAGUAZABpAGQAbwBzACAAQQB0AGgAbwBzACIAIAAtAGUAYQAgADAAfABrAGkAbABsACAALQBmAG8AcgBjAGUA`
  Pop $0
  Pop $1
  Sleep 1500
  nsExec::ExecToStack `%SYSTEMROOT%\System32\cmd.exe /c powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ZwBwAHMAIAAiAFMAaQBzAHQAZQBtAGEAIABkAGUAIABQAGUAZABpAGQAbwBzACAAQQB0AGgAbwBzACIAIAAtAGUAYQAgADAAfABrAGkAbABsACAALQBmAG8AcgBjAGUA`
  Pop $0
  Pop $1
  Sleep 3000
!macroend

!macro customInit
  !insertmacro killAthosProcesses
  DetailPrint "Preparando atualização sem remover dados locais..."
  DeleteRegKey HKCU "${UNINSTALL_REGISTRY_KEY}"
!macroend
