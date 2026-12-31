import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  Menu,
  nativeImage,
  shell,
  Tray,
} from "electron";
import { startPrismServer, type RunningPrismServer } from "@prism/server";

const DEFAULT_PORT = 3456;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let runningServer: RunningPrismServer | null = null;
let isQuitting = false;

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
    // Fallback to OS-assigned free port if 3456 is already occupied
    return await startPrismServer({
      host: "127.0.0.1",
      port: 0,
      dbPath,
      webDistDir,
    });
  }
}

function createApplicationMenu(server: RunningPrismServer) {
  const mcpUrl = `http://127.0.0.1:${server.port}/mcp`;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: "文件 (&F)",
      submenu: [
        {
          label: "复制 MCP 接入地址",
          click: () => clipboard.writeText(mcpUrl),
        },
        {
          label: "打开本地数据目录",
          click: () => void shell.openPath(app.getPath("userData")),
        },
        { type: "separator" },
        {
          label: "退出 Prism",
          accelerator: "Alt+F4",
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: "视图 (&V)",
      submenu: [
        { role: "reload", label: "重新加载" },
        { role: "forceReload", label: "强制刷新" },
        { role: "toggleDevTools", label: "开发者工具" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { role: "togglefullscreen", label: "全屏切换" },
      ],
    },
    {
      label: "帮助 (&H)",
      submenu: [
        {
          label: "关于 Prism",
          click: () => {
            void dialog.showMessageBox({
              type: "info",
              title: "关于 Prism",
              message: `Prism v${app.getVersion()}`,
              detail: [
                "动态化、MCP 原生需求建模与多米诺排期演化中枢",
                `本地服务：http://127.0.0.1:${server.port}`,
                `MCP Streamable HTTP：${mcpUrl}`,
                `SQLite 数据路径：${server.dbPath}`,
              ].join("\n"),
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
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
        label: "打开数据目录",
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
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1080,
    minHeight: 680,
    title: "Prism · 动态需求与多米诺排期中枢",
    icon: existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: "#f6f6f3",
    show: false,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  // Closing the window minimizes to system tray so MCP server stays alive for AI agents!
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
      createApplicationMenu(runningServer);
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
