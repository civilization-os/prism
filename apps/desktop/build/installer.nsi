; Prism Standard Windows Installer Script (NSIS 3.x + Modern UI 2 + Unicode)
Unicode True
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

!define APP_NAME "Prism"
!ifndef APP_VERSION
  !define APP_VERSION "0.1.0"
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

LangString DESC_CORE ${LANG_SIMPCHINESE} "安装 Prism 桌面客户端、内嵌本地 SQLite 存储及 Streamable HTTP MCP 服务端。"
LangString DESC_CORE ${LANG_ENGLISH} "Installs Prism desktop client, embedded SQLite storage, and Streamable HTTP MCP server."
LangString DESC_DESKTOP ${LANG_SIMPCHINESE} "在桌面上创建 Prism 启动快捷方式。"
LangString DESC_DESKTOP ${LANG_ENGLISH} "Adds a Prism shortcut to your Desktop."
LangString DESC_STARTMENU ${LANG_SIMPCHINESE} "在开始菜单中创建 Prism 与卸载快捷方式。"
LangString DESC_STARTMENU ${LANG_ENGLISH} "Adds Prism and Uninstall shortcuts to the Start Menu."
LangString DESC_AUTOSTART ${LANG_SIMPCHINESE} "随 Windows 登录自动启动 Prism，方便外部 AI Agent 随时接入本地 MCP。"
LangString DESC_AUTOSTART ${LANG_ENGLISH} "Starts Prism automatically at login so external AI agents can reach MCP anytime."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(STR_ARCH_ERR)"
    Abort
  ${EndIf}
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Section "$(STR_SEC_CORE)" SecCore
  SectionIn RO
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
FunctionEnd

Section "Uninstall"
  ; Remove shortcuts and autostart entry
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"
  DeleteRegValue HKCU "${RUN_KEY}" "${APP_NAME}"

  ; Remove installed program files (preserves user SQLite DB in %APPDATA%\Prism)
  RMDir /r "$INSTDIR"

  ; Clean Windows Add/Remove Programs registration
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
