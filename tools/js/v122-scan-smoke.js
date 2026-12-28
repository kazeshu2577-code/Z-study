(async () => {
  const r = await window.qj.scanWallpaperFolder('__default__');
  return JSON.stringify({ folder: r.folder, folders: r.folders, error: r.error || null, n: (r.entries || []).length, kinds: (r.entries || []).reduce((a, e) => { a[e.kind] = (a[e.kind] || 0) + 1; return a; }, {}), scenes: (r.entries || []).filter(e => e.kind === 'scene').map(e => e.name.slice(0, 30)).slice(0, 3) });
})()
