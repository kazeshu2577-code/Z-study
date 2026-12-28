(async () => { const d = (await window.qj.loadData()).data; const r = await window.qj.exportReadableBackup(d); return JSON.stringify(r); })()
