/* Z-study · preload：向渲染进程暴露受控 API（window.qj） */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
// Only pass activity signals across the page boundary, never the document or prompt.
async function studyWork(channel, ...args) {
  window.dispatchEvent(new Event('zs-work-start'));
  try { return await invoke(channel,...args); }
  finally { window.dispatchEvent(new Event('zs-work-end')); }
}

function subscribe(channel, cb) {
  const handler = (_event, payload) => {
    try {
      cb(payload);
    } catch (e) {
      console.error('[qj:event]', channel, e);
    }
  };
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('qj', {
  storage51:(op,payload)=>invoke('storage51',op,payload),
  transfer51:cb=>subscribe('transfer51:progress',cb),
  professionalDefault: process.argv.includes('--zstudy-pro'),
  visible4: (cb) => subscribe('visible4', cb),
  graphics4: (mode) => invoke('graphics4', mode),
  sky4: (lat, lon) => invoke('sky4', lat, lon),
  audio4: (op, payload) => invoke('audio4', op, payload),
  resources4: (release) => invoke('resources4', release),
  float4: () => invoke('float4'),
  onSession43: (cb) => subscribe('float4-session', cb),
  onFloat4: (cb) => subscribe('float4-note', cb),
  removeRuntime: (key) => invoke('runtime:remove', key),
  listDaily: () => invoke('daily:list'),
  recover4: (date, id) => invoke('recover4', date, id),
  readDaily: (name) => invoke('daily:read', name),
  mentorVector: payload=>invoke('mentor:vector',payload),
  loadData: () => invoke('data:load'),
  saveData: (data) => invoke('data:save', data),
  saveDataSync: (data) => ipcRenderer.sendSync('data:save-sync', data),

  pickAsset: (kind) => invoke('asset:pick', kind),
  importAssetData: (dataUrl, name) => invoke('asset:import-data', dataUrl, name),
  importAssetPath: (filePath, name) => invoke('asset:import-path', filePath, name),
  scanWallpaperFolder: (folder) => invoke('wallpaper:scan-folder', folder),
  clipboardPng: () => invoke('clipboard:png'),
  readClipboard: () => invoke('clipboard:read'),
  deleteDataFile: (relPath) => invoke('asset:delete', relPath),

  pickBook: () => invoke('book:pick'),

  exportBackup: () => invoke('backup:export'),
  importBackup: () => invoke('backup:import'),
  exportReadableBackup: (data) => invoke('backup:export-readable', data),
  getBackupState: () => invoke('backup:state'),
  setBackupDrive: (drive) => invoke('backup:set-drive', drive),
  setBackupFolder: (folder) => invoke('backup:set-folder', folder),
  pickBackupFolder: () => invoke('backup:pick-folder'),

  translateText: (payload) => invoke('translate:text', payload),
  history: (...args) => invoke('study:history', ...args),
  searchMaterials: (q) => invoke('study:search', q),
  findNotes: (...args) => invoke('study:find', ...args),
  keyStatus: (...args) => invoke('study:key', ...args),
  activateModel: (model, load) => invoke('study:activate', model, load),
  models: (...args) => invoke('study:models', ...args),
  onDelta: (cb) => subscribe('ai:delta', cb),
  stopAI: (id) => invoke('ai:stop', id),
  aiChat: (payload) => studyWork('ai:chat', payload),
  noteSource: (text) => invoke('ocr:note-source', text),
  cachedPages: (...args) => invoke('ocr:pages41', ...args),
  savePages: (...args) => invoke('ocr:save41', ...args),
  ocrImage: (dataUrl, context) => studyWork('ocr:image', dataUrl, context),
  searchOcrCache: (query) => invoke('ocr:cache-search', query),
  runtimeStats: (force) => invoke('runtime:stats', force),
  runtimeQuickStatus: () => invoke('runtime:quick-status'),
  ocrDevice: (device) => invoke('ocr:device', device),
  runtimeCleanup: (scope) => invoke('runtime:cleanup', scope),
  runtimeOpen: (key) => invoke('runtime:open', key),
  ocrRuntimeOpenInstaller: (mode) => invoke('runtime:ocr-open-installer', mode),
  englishVoices: () => invoke('speech:english-voices'),
  englishSpeech: (text, voice, rate) => invoke('speech:english', text, voice, rate),
  voiceCloneStatus: () => invoke('voice:clone-status'),
  voiceCloneSetup: (payload) => invoke('voice:clone-setup', payload),
  voiceCloneSpeak: (payload) => invoke('voice:clone-speak', payload),
  voiceCloneWarm: () => invoke('voice:clone-warm'),
  voiceCloneOpenInstaller: (repair) => invoke('voice:clone-open-installer', repair === true),

  pickFolder: () => invoke('sync:pick-folder'),
  setSyncFolder: (folder) => invoke('sync:set-folder', folder),
  syncNow: () => invoke('sync:now'),
  getSyncState: () => invoke('sync:state'),

  openDataDir: () => invoke('open:data-dir'),
  openFolder: (folder) => invoke('open:folder', folder),

  getRuntime: () => invoke('runtime:get'),
  setReminderSchedule: (payload) => invoke('schedule:set', payload),
  setAutoLaunch: (on) => invoke('autoLaunch:set', on),
  setCloseToTray: (on) => invoke('closeToTray:set', on),
  setFocusMode: (on) => invoke('focus:set', on),
  showNotification: (title, body) => invoke('notify:show', title, body),
  testNotification: () => invoke('notify:test'),

  onReminderDue: (cb) => subscribe('reminder:due', cb),
  onResume: (cb) => subscribe('system:resume', cb),
  onDataChanged: (cb) => subscribe('data:changed', cb),
  onOpenSettings: (cb) => subscribe('open:settings', cb),
  onFocusToggle: (cb) => subscribe('focus:toggle', cb),
  onQuickNote: (cb) => subscribe('quick:note', cb),
  onQuickSearch: (cb) => subscribe('quick:search', cb),

  companionPacks: () => invoke('companion:packs'),
  companionImport: () => invoke('companion:import'),
  companionRemove: (packId) => invoke('companion:remove', packId),

  reportError: (payload) => invoke('diagnostics:log', payload),
  exportDiagnostics: () => invoke('diagnostics:export'),
});
