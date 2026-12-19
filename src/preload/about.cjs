// Bridge for the About window (contracts/ipc.md). CommonJS because the renderer is sandboxed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('about', {
  get: () => ipcRenderer.invoke('about:get'),
  setShareAnalytics: (enabled) => ipcRenderer.invoke('about:setShareAnalytics', Boolean(enabled)),
  openLink: (link) => ipcRenderer.invoke('about:openLink', String(link)),
});
