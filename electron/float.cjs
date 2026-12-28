const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jot', {
  finish: (minutes) => ipcRenderer.invoke('float4-session', minutes),
  save: (text) => ipcRenderer.invoke('float4-note', text),
});
