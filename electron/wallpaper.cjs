'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const { app, dialog, clipboard, nativeImage } = require('electron');
const { discoverWallpaperRoots } = require('./wallpaper-discovery.cjs');
module.exports = function wallpaper({
  ipcMain,
  getWindow,
  importAssetFromPath,
  randomName,
  ensureDirs,
  ASSETS_DIR,
}) {
  const WALLPAPER_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif']);
  const WALLPAPER_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v']);

  function wallpaperThumbDataUrl(filePath) {
    try {
      const img = nativeImage.createFromPath(filePath);
      if (!img || img.isEmpty()) {
        // nativeImage 不支持 GIF：直接作为 data URL 返回（preview.gif 约 1MB，可接受）
        if (path.extname(filePath).toLowerCase() === '.gif') {
          const buf = fs.readFileSync(filePath);
          if (buf.length <= 8 * 1024 * 1024) return 'data:image/gif;base64,' + buf.toString('base64');
        }
        return '';
      }
      const sz = img.getSize();
      if (!sz.width || !sz.height) return '';
      const resized = sz.width > 360 ? img.resize({ width: 360 }) : img;
      return resized.toDataURL();
    } catch {
      return '';
    }
  }

  function wallpaperImageDims(filePath) {
    try {
      const ext = path.extname(filePath).toLowerCase();
      if (ext === '.gif') {
        const fd = fs.openSync(filePath, 'r');
        const buf = Buffer.alloc(10);
        try {
          fs.readSync(fd, buf, 0, 10, 0);
        } finally {
          fs.closeSync(fd);
        }
        if (buf.slice(0, 3).toString('ascii') === 'GIF')
          return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
        return null;
      }
      const img = nativeImage.createFromPath(filePath);
      if (img && !img.isEmpty()) {
        const sz = img.getSize();
        if (sz.width && sz.height) return { width: sz.width, height: sz.height };
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  /** 若 DSH 的 Wallpaper Engine 插件缓存过这个场景壁纸的 WebGL 抓帧（1920×1233），返回该高清静帧路径 */
  function dshSceneFrameFor(dir) {
    try {
      const framesDir = path.join(app.getPath('home'), '.dsh-wallpaper-engine', 'cache', 'frames');
      if (!fs.existsSync(framesDir)) return '';
      const names = fs.readdirSync(framesDir);
      for (const cand of ['scene.pkg', 'scene.json']) {
        const fp = path.join(dir, cand);
        if (!fs.existsSync(fp)) continue;
        const st = fs.statSync(fp);
        // 用真实大小写路径做哈希：Steam 库路径可能来自小写注册表值，直接哈希会与 DSH 抓帧命名对不上
        let hashPath = fp;
        try {
          hashPath = fs.realpathSync.native(fp);
        } catch {
          /* ignore */
        }
        const h = crypto.createHash('sha256').update(hashPath, 'utf8').digest('hex').slice(0, 16);
        const exact = 'lf2_' + h + '_' + Math.round(st.mtimeMs) + '_gpu.png';
        if (names.includes(exact)) return path.join(framesDir, exact);
        const loose = names.find((n) => n.startsWith('lf2_' + h + '_') && n.endsWith('_gpu.png'));
        if (loose) return path.join(framesDir, loose);
      }
    } catch {
      /* ignore */
    }
    return '';
  }

  /** 自动发现所有 Steam 库里的 Wallpaper Engine 壁纸目录（v1.2.2：不再只认 C 盘默认 Steam 路径） */
  function defaultWallpaperFolder() {
    try {
      return discoverWallpaperRoots()[0];
    } catch {
      /* ignore */
    }
    return undefined;
  }

  function scanWallpaperFolder(folder) {
    const entries = [];
    const seen = new Set();
    function pushEntry(e) {
      if (!e || seen.has(e.path)) return;
      seen.add(e.path);
      if (entries.length < 150) entries.push(e);
    }
    function walk(dir, depth) {
      if (entries.length >= 150 || depth > 4) return;
      let items;
      try {
        items = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      // Wallpaper Engine 壁纸目录（含 project.json）：优先用 file 指定的视频/图片；场景壁纸退回 preview 图
      const proj = items.find((it) => it.isFile() && it.name.toLowerCase() === 'project.json');
      if (proj) {
        try {
          const j = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
          const title = String(j.title || '').trim() || path.basename(dir);
          const prevRel = String(j.preview || '');
          const prevPath = prevRel ? path.join(dir, prevRel) : '';
          let kind = '';
          let target = '';
          let note = '';
          const fileRel = String(j.file || '');
          if (fileRel) {
            const fp = path.join(dir, fileRel);
            if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
              const ext = path.extname(fp).toLowerCase();
              if (WALLPAPER_VIDEO_EXT.has(ext)) {
                kind = 'video';
                target = fp;
                note = 'Wallpaper Engine 视频壁纸';
              } else if (WALLPAPER_IMAGE_EXT.has(ext)) {
                kind = 'image';
                target = fp;
                note = 'Wallpaper Engine 图片壁纸';
              }
            }
          }
          if (!kind) {
            const framePath = dshSceneFrameFor(dir);
            if (framePath) {
              kind = 'image';
              target = framePath;
              note = 'DSH 高分辨率场景帧（静态画面）';
            }
          }
          if (!kind && prevPath && fs.existsSync(prevPath)) {
            const ext = path.extname(prevPath).toLowerCase();
            if (WALLPAPER_IMAGE_EXT.has(ext)) {
              kind = 'image';
              target = prevPath;
              note = '场景预览图（低清）';
            }
          }
          // Scene 场景壁纸：加入 WebGL 实时渲染入口（webwallgl + scene.pkg 完整字节）
          const scenePkg = path.join(dir, 'scene.pkg');
          if (/^scene$/i.test(String(j.type || '')) && fs.existsSync(scenePkg)) {
            let projObj = null;
            try {
              projObj = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
            } catch {
              /* ignore */
            }
            pushEntry({
              path: scenePkg,
              name: title + ' · 实时场景（WebGL）',
              kind: 'scene',
              size: (() => {
                try {
                  return fs.statSync(scenePkg).size;
                } catch {
                  return 0;
                }
              })(),
              thumb: prevPath && fs.existsSync(prevPath) ? wallpaperThumbDataUrl(prevPath) : '',
              note: 'Wallpaper Engine 场景 · WebGL 实时渲染（动态）',
              project: projObj,
            });
          }
          if (kind) {
            const thumbPath = prevPath && fs.existsSync(prevPath) && kind === 'video' ? prevPath : target;
            const dims = kind === 'image' ? wallpaperImageDims(target) : null;
            const lowRes = !!dims && (note.includes('低清') || dims.width * dims.height < 1280 * 720 * 0.7);
            pushEntry({
              path: target,
              name: title,
              kind,
              size: (() => {
                try {
                  return fs.statSync(target).size;
                } catch {
                  return 0;
                }
              })(),
              thumb: wallpaperThumbDataUrl(thumbPath),
              note,
              width: dims ? dims.width : undefined,
              height: dims ? dims.height : undefined,
              lowRes,
            });
            // 场景壁纸二选一：再给一个原版「动态预览」低清 GIF 选项，让用户自己选清晰静态帧 or 低清动态
            if (note.includes('DSH 高分辨率场景帧') && prevPath && fs.existsSync(prevPath)) {
              const pext = path.extname(prevPath).toLowerCase();
              if (WALLPAPER_IMAGE_EXT.has(pext)) {
                const pd = wallpaperImageDims(prevPath);
                pushEntry({
                  path: prevPath,
                  name: title + ' · 动态预览（低清）',
                  kind: 'image',
                  size: (() => {
                    try {
                      return fs.statSync(prevPath).size;
                    } catch {
                      return 0;
                    }
                  })(),
                  thumb: wallpaperThumbDataUrl(prevPath),
                  note: 'Wallpaper Engine 场景动态预览（低清 GIF）',
                  lowRes: true,
                  width: pd ? pd.width : undefined,
                  height: pd ? pd.height : undefined,
                });
              }
            }
            return;
          }
        } catch {
          /* 继续当普通文件夹扫 */
        }
      }
      const subdirs = [];
      for (const it of items) {
        if (it.name.startsWith('.')) continue;
        const full = path.join(dir, it.name);
        if (it.isDirectory()) {
          subdirs.push(full);
          continue;
        }
        if (!it.isFile()) continue;
        const ext = path.extname(it.name).toLowerCase();
        if (WALLPAPER_IMAGE_EXT.has(ext)) {
          const dims = wallpaperImageDims(full);
          const lowRes = !!dims && dims.width * dims.height < 1280 * 720 * 0.7;
          pushEntry({
            path: full,
            name: path.basename(it.name, path.extname(it.name)),
            kind: 'image',
            size: (() => {
              try {
                return fs.statSync(full).size;
              } catch {
                return 0;
              }
            })(),
            thumb: wallpaperThumbDataUrl(full),
            note: '',
            width: dims ? dims.width : undefined,
            height: dims ? dims.height : undefined,
            lowRes,
          });
        } else if (WALLPAPER_VIDEO_EXT.has(ext)) {
          pushEntry({
            path: full,
            name: path.basename(it.name, path.extname(it.name)),
            kind: 'video',
            size: (() => {
              try {
                return fs.statSync(full).size;
              } catch {
                return 0;
              }
            })(),
            thumb: '',
            note: '视频壁纸',
          });
        }
      }
      for (const sd of subdirs) walk(sd, depth + 1);
    }
    walk(folder, 0);
    entries.sort((a, b) =>
      a.kind === b.kind ? a.name.localeCompare(b.name, 'zh-CN') : a.kind === 'image' ? -1 : 1,
    );
    return entries;
  }

  ipcMain.handle('asset:pick', async (_e, kind) => {
    const filters =
      kind === 'audio'
        ? [{ name: '音频', extensions: ['wav', 'mp3', 'ogg', 'm4a'] }]
        : kind === 'video'
          ? [{ name: '视频', extensions: ['mp4', 'webm', 'mov', 'm4v'] }]
          : kind === 'image'
            ? [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'] }]
            : [
                {
                  name: '图片或视频',
                  extensions: [
                    'png',
                    'jpg',
                    'jpeg',
                    'webp',
                    'gif',
                    'bmp',
                    'avif',
                    'mp4',
                    'webm',
                    'mov',
                    'm4v',
                  ],
                },
              ];
    const r = await dialog.showOpenDialog(getWindow(), {
      title: '选择素材',
      properties: ['openFile'],
      filters,
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return importAssetFromPath(r.filePaths[0]);
  });

  ipcMain.handle('asset:import-data', async (_e, dataUrl, name) => {
    const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl || '');
    if (!m) throw new Error('无效的图片数据');
    const mime = m[1];
    const ext = mime.includes('png')
      ? '.png'
      : mime.includes('jpeg')
        ? '.jpg'
        : mime.includes('webp')
          ? '.webp'
          : mime.includes('gif')
            ? '.gif'
            : '.bin';
    return require('./storage51.cjs').ingest(ASSETS_DIR,Buffer.from(m[2],'base64'),ext,name||'粘贴的图片',mime)
  });

  const scannedWallpapers = new Set();
  ipcMain.handle('asset:import-path', async (_e, filePath, name) => {
    const fp = String(filePath || '');
    if (!fp || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) throw new Error('文件不存在或无法读取');
    if (
      !scannedWallpapers.has(fp) ||
      !/\.(?:jpe?g|png|bmp|webp|gif|avif|mp4|webm|mov|m4v)$/i.test(fp) ||
      fs.lstatSync(fp).isSymbolicLink()
    )
      throw Error('请先重新扫描壁纸目录');
    const meta = await importAssetFromPath(fp);
    if (name) meta.name = String(name).slice(0, 120);
    return meta;
  });

  ipcMain.handle('wallpaper:scan-folder', async (_e, folder) => {
    try {
      const auto = folder === '__default__';
      let dirs = [];
      if (auto) {
        // v1.2.2：自动从 Steam 注册表 + 所有 libraryfolders.vdf + 全盘常见路径找 Wallpaper Engine 壁纸库
        dirs = discoverWallpaperRoots();
        if (!dirs.length) {
          const r = await dialog.showOpenDialog(getWindow(), {
            title:
              '没有自动找到 Wallpaper Engine 壁纸库：请选择 Steam 库 → steamapps → workshop → content → 431960',
            properties: ['openDirectory'],
            defaultPath: defaultWallpaperFolder() || undefined,
          });
          if (r.canceled || !r.filePaths[0]) return { canceled: true };
          dirs = [r.filePaths[0]];
        }
      } else if (typeof folder === 'string' && folder) {
        dirs = [folder];
      } else {
        const r = await dialog.showOpenDialog(getWindow(), {
          title: '选择壁纸文件夹（Wallpaper Engine 壁纸在 Steam 库的 steamapps\\workshop\\content\\431960）',
          properties: ['openDirectory'],
          defaultPath: defaultWallpaperFolder(),
        });
        if (r.canceled || !r.filePaths[0]) return { canceled: true };
        dirs = [r.filePaths[0]];
      }
      const folders = [];
      const entries = [];
      const seen = new Set();
      for (const raw of dirs) {
        const d = String(raw || '');
        if (!d || !fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
        folders.push(d);
        for (const e of scanWallpaperFolder(d)) {
          if (seen.has(e.path)) continue;
          seen.add(e.path);
          scannedWallpapers.add(e.path);
          entries.push(e);
        }
      }
      if (!folders.length) return { canceled: false, entries: [], error: '找不到壁纸文件夹，请重新选择' };
      entries.sort((a, b) =>
        a.kind === b.kind ? a.name.localeCompare(b.name, 'zh-CN') : a.kind === 'image' ? -1 : 1,
      );
      return {
        canceled: false,
        folder: folders.length > 1 ? `${folders[0]} 等 ${folders.length} 个壁纸目录` : folders[0],
        folders,
        entries,
      };
    } catch (e) {
      return { canceled: false, entries: [], error: String((e && e.message) || e) };
    }
  });

  ipcMain.handle('clipboard:png', () => {
    const img = clipboard.readImage();
    if (img.isEmpty()) return '';
    const { width, height } = img.getSize();
    const scale = Math.min(1, 2400 / Math.max(width, height));
    const result = scale === 1 ? img : img.resize(width > height ? { width: 2400 } : { height: 2400 });
    const url = result.toDataURL();
    return url.length <= 15000000
      ? url
      : result.resize(width > height ? { width: 1500 } : { height: 1500 }).toDataURL();
  });
  ipcMain.handle('clipboard:read', async () => {
    try {
      return { text: clipboard.readText() || '', html: clipboard.readHTML() || '' };
    } catch {
      return { text: '', html: '' };
    }
  });

  return {};
};
