export interface PrismDesktopInfo {
  version: string;
  mcpUrl: string;
  dbPath: string;
  userDataDir: string;
  openAtLogin: boolean;
}

export interface PrismDesktopBridge {
  isDesktop: boolean;
  platform: string;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  getDesktopInfo: () => Promise<PrismDesktopInfo>;
  openDataDir: () => Promise<void>;
  setOpenAtLogin: (enabled: boolean) => Promise<boolean>;
  toggleDevTools: () => Promise<void>;
  quitApp: () => Promise<void>;
}

declare global {
  interface Window {
    prismDesktop?: PrismDesktopBridge;
  }
}
