'use strict';
const { externalize, repairAssets } = require('./attachments.cjs');
const fs = require('node:fs'),
  path = require('node:path');
module.exports = function dataIpc({
  ipcMain,
  library,
  readDataFileSafe,
  dailySnapshot,
  readJsonSync,
  writeDataAtomic,
  USERDATA,
  ASSETS_DIR,
  DATA_DIR,
  config,
  markPrimary,
}) {
  ipcMain.handle('data:load', () => {
    dailySnapshot();
    const data = readDataFileSafe();
    if (data) {
      const repaired = repairAssets(data, ASSETS_DIR);
      if (externalize(data, ASSETS_DIR) || repaired || !library().generation()) writeDataAtomic(data);
      markPrimary();
    }
    return {
      data,
      generation: library().generation(),
      preferences: readJsonSync(path.join(USERDATA, 'preferences-import.json'), null),
      dataDir: DATA_DIR,
      syncFolder: config.syncFolder || '',
    };
  });
  function save(patch) {
    const db = library();
    dailySnapshot();
    const books = patch.groups.books?.put || [],
      paperAttempts = patch.groups.paperAttempts?.put || [];
    const assets = {};
    const moved = externalize({ books, paperAttempts, assets }, ASSETS_DIR);
    if (moved) {
      const changes = (patch.values.assets ??= { put: {}, drop: [] });
      Object.assign(changes.put, assets);
    }
    db.patch(patch);
    markPrimary();
    return {
      generation: db.generation(),
      media: moved
        ? {
            assets,
            covers: books.map(({ id, coverUrl }) => ({ id, coverUrl })),
            ink: paperAttempts.map(({ id, drawing, pages4 }) => ({ id, drawing, pages4 })),
          }
        : undefined,
    };
  }
  ipcMain.handle('data:save', (_, patch) => save(patch));
  ipcMain.on('data:save-sync', (event, patch) => {
    try {
      event.returnValue = save(patch);
    } catch (error) {
      console.warn('[save]', error.message);
      event.returnValue = null;
    }
  });
};
