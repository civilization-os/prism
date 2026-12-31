import { contextBridge, ipcRenderer } from "electron";

export interface PrismDesktopInfo {
  version: string;
  mcpUrl: string;
  dbPath: string;
  userDataDir: string;
  openAtLogin: boolean;
}

contextBridge.exposeInMainWorld("prismDesktop", {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.invoke("window:minimize") as Promise<void>,
  toggleMaximize: () => ipcRenderer.invoke("window:toggle-maximize") as Promise<boolean>,
  close: () => ipcRenderer.invoke("window:close") as Promise<void>,
  isMaximized: () => ipcRenderer.invoke("window:is-maximized") as Promise<boolean>,
  onMaximizedChange: (cb: (maximized: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
    ipcRenderer.on("window:maximized-changed", listener);
    return () => {
      ipcRenderer.removeListener("window:maximized-changed", listener);
    };
  },
  getDesktopInfo: () => ipcRenderer.invoke("desktop:get-info") as Promise<PrismDesktopInfo>,
  openDataDir: () => ipcRenderer.invoke("desktop:open-data-dir") as Promise<void>,
  setOpenAtLogin: (enabled: boolean) =>
    ipcRenderer.invoke("desktop:set-open-at-login", enabled) as Promise<boolean>,
  toggleDevTools: () => ipcRenderer.invoke("desktop:toggle-devtools") as Promise<void>,
  quitApp: () => ipcRenderer.invoke("desktop:quit") as Promise<void>,
});
