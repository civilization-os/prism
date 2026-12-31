import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("prismDesktop", {
  isDesktop: true,
  platform: process.platform,
});
