; Archivo: los accesos directos usan el icono propio (el .exe lleva el de Electron porque se compila sin Windows).
!macro customInstall
  Delete "$DESKTOP\Archivo.lnk"
  CreateShortCut "$DESKTOP\Archivo.lnk" "$INSTDIR\Archivo.exe" "" "$INSTDIR\resources\icon.ico" 0
  Delete "$SMPROGRAMS\Archivo.lnk"
  CreateShortCut "$SMPROGRAMS\Archivo.lnk" "$INSTDIR\Archivo.exe" "" "$INSTDIR\resources\icon.ico" 0
!macroend
