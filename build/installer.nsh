; alejandría: los accesos directos usan el icono propio (el .exe lleva el de Electron porque se compila sin Windows).
; Hasta la 0.18 el programa se llamaba Archivo: se quitan sus accesos directos.
!macro customInstall
  Delete "$DESKTOP\Archivo.lnk"
  Delete "$SMPROGRAMS\Archivo.lnk"
  Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
  CreateShortCut "$DESKTOP\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\resources\icon.ico" 0
  Delete "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
  CreateShortCut "$SMPROGRAMS\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\resources\icon.ico" 0
!macroend
