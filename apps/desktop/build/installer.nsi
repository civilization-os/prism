; Prism Standard Windows Installer Script (NSIS 3.x + Modern UI 2 + Unicode)
Unicode True
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

!define APP_NAME "Prism"
!ifndef APP_VERSION
  !define APP_VERSION "0.2.0"
!endif
!define APP_PUBLISHER "Prism Team"
!define APP_URL "https://github.com/civilization-os/prism"
!define APP_EXE "Prism.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\release\Prism-Setup-${APP_VERSION}-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "Prism Setup v${APP_VERSION}"

; Windows Executable Version Metadata
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=2052 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=2052 "FileDescription" "Prism 安装程序 — 动态需求建模与多米诺排期中枢"
VIAddVersionKey /LANG=2052 "FileVersion" "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductVersion" "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "LegalCopyright" "Copyright (C) 2026 ${APP_PUBLISHER}"
VIAddVersionKey /LANG=1033 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=1033 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=1033 "FileDescription" "Prism Setup Installer"
VIAddVersionKey /LANG=1033 "FileVersion" "${APP_VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductVersion" "${APP_VERSION}.0"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Copyright (C) 2026 ${APP_PUBLISHER}"

; Modern UI 2 Visual Branding
!define MUI_ABORTWARNING
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "installerHeader.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "installerHeader.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "installerSidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "installerSidebar.bmp"

; Finish Page Run App Option
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "$(STR_FINISH_RUN)"

; Language Selection Dialog
!define MUI_LANGDLL_ALLLANGUAGES
!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${UNINSTALL_KEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"

; Installer Wizard Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "LICENSE.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

; Uninstaller Wizard Pages
!insertmacro MUI_UNPAGE_WELCOME
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

; Languages (Simplified Chinese default + English)
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

; Localized Strings
LangString STR_SEC_CORE ${LANG_SIMPCHINESE} "Prism 核心程序（必选）"
LangString STR_SEC_CORE ${LANG_ENGLISH} "Prism Core Application (Required)"
LangString STR_SEC_DESKTOP ${LANG_SIMPCHINESE} "创建桌面快捷方式"
LangString STR_SEC_DESKTOP ${LANG_ENGLISH} "Create Desktop Shortcut"
LangString STR_SEC_STARTMENU ${LANG_SIMPCHINESE} "创建开始菜单快捷方式"
LangString STR_SEC_STARTMENU ${LANG_ENGLISH} "Create Start Menu Shortcuts"
LangString STR_SEC_AUTOSTART ${LANG_SIMPCHINESE} "开机自动启动（后台运行本地 MCP 服务）"
LangString STR_SEC_AUTOSTART ${LANG_ENGLISH} "Launch on Windows startup (keeps local MCP alive)"
LangString STR_FINISH_RUN ${LANG_SIMPCHINESE} "安装完成后立即启动 Prism"
LangString STR_FINISH_RUN ${LANG_ENGLISH} "Launch Prism now"
LangString STR_UNINSTALL_SHORTCUT ${LANG_SIMPCHINESE} "卸载 Prism"
LangString STR_UNINSTALL_SHORTCUT ${LANG_ENGLISH} "Uninstall Prism"
LangString STR_ARCH_ERR ${LANG_SIMPCHINESE} "Prism 需要 64 位 Windows（x64）操作系统。"
LangString STR_ARCH_ERR ${LANG_ENGLISH} "Prism requires 64-bit Windows (x64)."
LangString STR_RUNNING_PROMPT ${LANG_SIMPCHINESE} "检测到 Prism 正在运行（可能最小化在系统托盘中）。$\r$\n点击「确定」将自动停止 Prism 并继续，点击「取消」退出。"
LangString STR_RUNNING_PROMPT ${LANG_ENGLISH} "Prism is currently running (it may be minimized in the system tray).$\r$\nClick OK to stop Prism automatically and continue, or Cancel to exit."
LangString STR_STOPPING_APP ${LANG_SIMPCHINESE} "正在停止运行中的 Prism 进程..."
LangString STR_STOPPING_APP ${LANG_ENGLISH} "Stopping running Prism processes..."
LangString STR_STOP_FAILED ${LANG_SIMPCHINESE} "无法自动关闭 Prism，请手动从系统托盘退出后点击「重试」。"
LangString STR_STOP_FAILED ${LANG_ENGLISH} "Could not close Prism automatically. Please quit it from the system tray and click Retry."

LangString DESC_CORE ${LANG_SIMPCHINESE} "安装 Prism 桌面客户端、内嵌本地 SQLite 存储及 Streamable HTTP MCP 服务端。"
LangString DESC_CORE ${LANG_ENGLISH} "Installs Prism desktop client, embedded SQLite storage, and Streamable HTTP MCP server."
LangString DESC_DESKTOP ${LANG_SIMPCHINESE} "在桌面上创建 Prism 启动快捷方式。"
LangString DESC_DESKTOP ${LANG_ENGLISH} "Adds a Prism shortcut to your Desktop."
LangString DESC_STARTMENU ${LANG_SIMPCHINESE} "在开始菜单中创建 Prism 与卸载快捷方式。"
LangString DESC_STARTMENU ${LANG_ENGLISH} "Adds Prism and Uninstall shortcuts to the Start Menu."
LangString DESC_AUTOSTART ${LANG_SIMPCHINESE} "随 Windows 登录自动启动 Prism，方便外部 AI Agent 随时接入本地 MCP。"
LangString DESC_AUTOSTART ${LANG_ENGLISH} "Starts Prism automatically at login so external AI agents can reach MCP anytime."

; Reusable helper to detect and stop running Prism.exe (including tray-minimized instances)
!macro DEFINE_STOP_RUNNING_APP UN
Function ${UN}StopRunningPrism
  Push $0
  Push $1
  Push $2

  ${UN}CheckRunningLoop:
  nsExec::ExecToStack '"$SYSDIR\cmd.exe" /C tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>NUL | find /I "${APP_EXE}" >NUL'
  Pop $0
  Pop $1
  ${If} $0 != 0
    Goto ${UN}StopDone
  ${EndIf}

  ; Prompt user when running interactively (silent /S installs stop automatically)
  ${Unless} ${Silent}
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$(STR_RUNNING_PROMPT)" IDOK ${UN}DoStopApp
    Abort
  ${EndUnless}

  ${UN}DoStopApp:
  DetailPrint "$(STR_STOPPING_APP)"

  ; 1) Request graceful close first so SQLite WAL flushes cleanly
  nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /IM "${APP_EXE}" /T'
  Pop $0
  Pop $1
  Sleep 800

  ; 2) If still alive (e.g. minimized to system tray), force terminate process tree
  nsExec::ExecToStack '"$SYSDIR\cmd.exe" /C tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>NUL | find /I "${APP_EXE}" >NUL'
  Pop $0
  Pop $1
  ${If} $0 == 0
    nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXE}"'
    Pop $0
    Pop $1
    Sleep 1200
  ${EndIf}

  ; 3) Verify process exit and file-handle release (up to 5 x 600ms)
  StrCpy $2 0
  ${DoWhile} $2 < 5
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /C tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>NUL | find /I "${APP_EXE}" >NUL'
    Pop $0
    Pop $1
    ${If} $0 != 0
      Goto ${UN}StopDone
    ${EndIf}
    Sleep 600
    IntOp $2 $2 + 1
  ${Loop}

  ${Unless} ${Silent}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(STR_STOP_FAILED)" IDRETRY ${UN}CheckRunningLoop
  ${EndUnless}
  Abort

  ${UN}StopDone:
  Pop $2
  Pop $1
  Pop $0
FunctionEnd
!macroend

!insertmacro DEFINE_STOP_RUNNING_APP ""
!insertmacro DEFINE_STOP_RUNNING_APP "un."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(STR_ARCH_ERR)"
    Abort
  ${EndIf}
  !insertmacro MUI_LANGDLL_DISPLAY
  Call StopRunningPrism
FunctionEnd

Section "$(STR_SEC_CORE)" SecCore
  SectionIn RO

  ; Safety check right before overwriting binaries (covers silent /S upgrades or relaunches)
  Call StopRunningPrism

  SetOutPath "$INSTDIR"

  ; Install complete unpacked Electron x64 app payload
  File /r "..\release\win-unpacked\*.*"

  ; Write standard Windows Uninstaller
  WriteUninstaller "$INSTDIR\Uninstall Prism.exe"

  ; Register in Windows Apps & Features / Add-Remove Programs
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME} ${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "URLInfoAbout" "${APP_URL}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE},0"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall Prism.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall Prism.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" "$0"
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "$(STR_SEC_DESKTOP)" SecDesktop
  CreateShortcut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
SectionEnd

Section "$(STR_SEC_STARTMENU)" SecStartMenu
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\$(STR_UNINSTALL_SHORTCUT).lnk" "$INSTDIR\Uninstall Prism.exe" "" "$INSTDIR\Uninstall Prism.exe" 0
SectionEnd

Section /o "$(STR_SEC_AUTOSTART)" SecAutostart
  WriteRegStr HKCU "${RUN_KEY}" "${APP_NAME}" '"$INSTDIR\${APP_EXE}"'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} $(DESC_CORE)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_DESKTOP)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} $(DESC_STARTMENU)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecAutostart} $(DESC_AUTOSTART)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
  Call un.StopRunningPrism
FunctionEnd

Section "Uninstall"
  Call un.StopRunningPrism

  ; Remove shortcuts and autostart entry
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"
  DeleteRegValue HKCU "${RUN_KEY}" "${APP_NAME}"

  ; Remove installed program files (preserves user SQLite DB in %APPDATA%\Prism)
  RMDir /r "$INSTDIR"

  ; Clean Windows Add/Remove Programs registration
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
