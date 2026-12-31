import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  shell,
  Tray,
} from "electron";
import { startPrismServer, type RunningPrismServer } from "@prism/server";

const DEFAULT_PORT = 3456;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let runningServer: RunningPrismServer | null = null;
let isQuitting = false;
let refreshTrayMenu: (() => void) | null = null;

function resolveIconPath(): string {
  const candidates = [
    join(__dirname, "assets", "icon.png"),
    join(process.resourcesPath ?? "", "assets", "icon.png"),
    join(__dirname, "..", "build", "icon.png"),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0];
}

function resolveWebDistDir(): string {
  const candidates = [
    join(__dirname, "web-dist"),
    join(process.resourcesPath ?? "", "web-dist"),
    join(__dirname, "..", "..", "web", "dist"),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0];
}

async function bootEmbeddedServer(): Promise<RunningPrismServer> {
  const userDataDir = app.getPath("userData");
  const dbPath = join(userDataDir, "prism.db");
  const webDistDir = resolveWebDistDir();

  try {
    return await startPrismServer({
      host: "127.0.0.1",
      port: DEFAULT_PORT,
      dbPath,
      webDistDir,
    });
  } catch {
    return await startPrismServer({
      host: "127.0.0.1",
      port: 0,
      dbPath,
      webDistDir,
    });
  }
}

function registerIpcHandlers(server: RunningPrismServer) {
  ipcMain.handle("window:minimize", () => {
    mainWindow?.minimize();
  });

  ipcMain.handle("window:toggle-maximize", () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle("window:close", () => {
    mainWindow?.close();
  });

  ipcMain.handle("window:is-maximized", () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle("desktop:get-info", () => ({
    version: app.getVersion(),
    mcpUrl: `http://127.0.0.1:${server.port}/mcp`,
    dbPath: server.dbPath,
    userDataDir: app.getPath("userData"),
    openAtLogin: app.getLoginItemSettings().openAtLogin,
  }));

  ipcMain.handle("desktop:open-data-dir", async () => {
    await shell.openPath(app.getPath("userData"));
  });

  ipcMain.handle("desktop:set-open-at-login", (_event, enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
    refreshTrayMenu?.();
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle("desktop:toggle-devtools", () => {
    if (!mainWindow) return;
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
    } else {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  });

  ipcMain.handle("desktop:quit", () => {
    isQuitting = true;
    app.quit();
  });
}

function createTray(server: RunningPrismServer) {
  const iconPath = resolveIconPath();
  const icon = existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip(`Prism · MCP http://127.0.0.1:${server.port}/mcp`);

  const rebuildTrayMenu = () => {
    const loginSettings = app.getLoginItemSettings();
    const menu = Menu.buildFromTemplate([
      {
        label: "打开 Prism 主窗口",
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: `复制 MCP 地址 (:${server.port}/mcp)`,
        click: () => clipboard.writeText(`http://127.0.0.1:${server.port}/mcp`),
      },
      {
        label: "打开本地数据目录",
        click: () => void shell.openPath(app.getPath("userData")),
      },
      { type: "separator" },
      {
        label: "开机自动启动",
        type: "checkbox",
        checked: loginSettings.openAtLogin,
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
          rebuildTrayMenu();
        },
      },
      { type: "separator" },
      {
        label: "完全退出 Prism",
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray?.setContextMenu(menu);
  };

  refreshTrayMenu = rebuildTrayMenu;
  rebuildTrayMenu();
  tray.on("double-click", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createMainWindow(server: RunningPrismServer) {
  const iconPath = resolveIconPath();
  const initialBg = nativeTheme.shouldUseDarkColors ? "#0e0f11" : "#f6f6f3";

  // Remove legacy File / View / Help native menu bar completely
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 890,
    minWidth: 1080,
    minHeight: 680,
    title: "Prism",
    icon: existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: initialBg,
    // Modern frameless chrome while keeping Win11 native rounded corners, drop shadow & edge resize
    titleBarStyle: "hidden",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  const emitMaximizeState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("window:maximized-changed", mainWindow.isMaximized());
  };
  mainWindow.on("maximize", emitMaximizeState);
  mainWindow.on("unmaximize", emitMaximizeState);

  // Preserve essential developer shortcuts without showing a legacy menu bar
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const ctrlOrMeta = input.control || input.meta;
    if (ctrlOrMeta && input.shift && input.key.toLowerCase() === "i") {
      event.preventDefault();
      mainWindow?.webContents.toggleDevTools();
    } else if (ctrlOrMeta && input.key.toLowerCase() === "r") {
      event.preventDefault();
      if (input.shift) {
        mainWindow?.webContents.reloadIgnoringCache();
      } else {
        mainWindow?.webContents.reload();
      }
    } else if (input.key === "F11") {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  // Closing the window minimizes to system tray so MCP server stays alive for AI agents
  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  void mainWindow.loadURL(`http://127.0.0.1:${server.port}`);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      runningServer = await bootEmbeddedServer();
      registerIpcHandlers(runningServer);
      createMainWindow(runningServer);
      createTray(runningServer);
    } catch (err) {
      dialog.showErrorBox(
        "Prism 启动失败",
        err instanceof Error ? err.stack ?? err.message : String(err),
      );
      isQuitting = true;
      app.quit();
    }
  });

  app.on("before-quit", () => {
    isQuitting = true;
    if (runningServer) {
      void runningServer.close();
      runningServer = null;
    }
  });
}
