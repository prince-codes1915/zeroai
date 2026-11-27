// preload.js: the secure bridge between the page (Renderer) and the Main Process.
// Only the functions listed here are visible to the page, as window.zeroAPI.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('zeroAPI', {
  analyze: (text, source) => ipcRenderer.invoke('text:analyze', text, source),
  openFile: () => ipcRenderer.invoke('file:open'),
  exportReport: () => ipcRenderer.invoke('report:export'),
  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  openAbout: () => ipcRenderer.invoke('app:open-about'),
  getStats: () => ipcRenderer.invoke('app:get-stats'),
  // Main -> Renderer: menu clicks are forwarded to the page
  onMenuAction: (callback) => ipcRenderer.on('menu:action', (_event, action) => callback(action))
})
