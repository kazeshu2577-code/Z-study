/* Z-study · 学习陪伴角色包管理（支持内置 2.5D 高精立绘包 + 外部透明 WebM 桌宠包导入） */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MEDIA_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.webm', '.mp4', '.gif', '.avif']);
const VIDEO_EXTS = new Set(['.webm', '.mp4']);

// Map external desktop pet action names (English / Chinese / Bailong conventions) -> Z-study pose IDs
const ALIAS_RULES = [
  [/^(idle|stand|breath|default|wait|待机|呼吸|站立)/i, 'idle'],
  [/^(curious|tilt|look|歪头|好奇|张望)/i, 'curious'],
  [/^(drift|daze|bored|发呆|放空)/i, 'drift'],
  [/^(hello|greet|wave|hi|welcome|招手|打招呼|欢迎)/i, 'hello'],
  [/^(study|read|book|专注|阅读|看书|陪读)/i, 'study'],
  [/^(write|note|pen|写字|笔记|记录)/i, 'write'],
  [/^(think|ponder|math|思考|托腮|解题)/i, 'think'],
  [/^(lookup|search|magnify|查资料|放大镜|搜索)/i, 'lookup'],
  [/^(idea|eureka|spark|灵感|灵光)/i, 'idea'],
  [/^(happy|joy|laugh|smile|开心|高兴|大笑|抱鲸)/i, 'happy'],
  [/^(celebrate|great|win|jump|star|庆祝|欢呼|高分|撒花)/i, 'celebrate'],
  [/^(cheer|fight|encourage|加油|握拳|打气)/i, 'cheer'],
  [/^(shy|blush|embarrass|害羞|脸红|捧脸)/i, 'shy'],
  [/^(pout|cry|sad|angry|委屈|嘟嘴|生气|哭)/i, 'pout'],
  [/^(rest|tea|drink|coffee|water|喝水|喝茶|休息)/i, 'rest'],
  [/^(snack|eat|food|cookie|吃|零食|饼干|干饭)/i, 'snack'],
  [/^(sleep|nap|night|yawn|zzz|睡|打盹|困|哈欠|晚安)/i, 'sleep'],
  [/^(drag|lift|grab|hold|拎|拖|提)/i, 'drag'],
  [/^(land|drop|fall|落地|站稳)/i, 'landing'],
  [/^(peek|hide|dock|探头|偷看|收起)/i, 'peek'],
];

function inferPoseKey(raw) {
  const s = String(raw || '')
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/^(act|evt|motion|clip|anim)[-_]/i, '');
  for (const [re, target] of ALIAS_RULES) {
    if (re.test(s)) return target;
  }
  const lower = s.toLowerCase();
  for (const [re, target] of ALIAS_RULES) {
    const token = re.source.replace(/^\^\(/, '').replace(/\)$/, '');
    if (new RegExp(token, 'i').test(lower)) return target;
  }
  return '';
}

function sanitizePackId(raw) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'pack-' + crypto.randomBytes(4).toString('hex');
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

function collectMediaFiles(rootDir, rel = '', out = []) {
  if (!fs.existsSync(rootDir)) return out;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(rootDir, e.name);
    const nextRel = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (nextRel.split('/').length <= 3) collectMediaFiles(full, nextRel, out);
    } else if (e.isFile() && MEDIA_EXTS.has(path.extname(e.name).toLowerCase())) {
      out.push(nextRel);
    }
  }
  return out;
}

function normalizeBailongManifest(raw, dir, fallbackId) {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.clips)
        ? raw.clips
        : Array.isArray(raw?.actions)
          ? raw.actions
          : Array.isArray(raw?.assets)
            ? raw.assets
            : [];

  const allFiles = collectMediaFiles(dir);
  const byBase = new Map();
  for (const rel of allFiles) {
    byBase.set(path.basename(rel).toLowerCase(), rel);
    byBase.set(rel.toLowerCase(), rel);
  }

  const poses = {};
  let hasVideo = false;
  let hasImage = false;

  const registerPose = (poseKey, relPath, meta = {}) => {
    if (!poseKey || !relPath) return;
    const ext = path.extname(relPath).toLowerCase();
    const isVideo = VIDEO_EXTS.has(ext);
    if (isVideo) hasVideo = true;
    else hasImage = true;

    const existing = poses[poseKey];
    const clip = {
      ...(isVideo ? { video: relPath } : { image: relPath }),
      label: meta.label || poseKey,
      loop: meta.loop !== undefined ? !!meta.loop : ['idle', 'study', 'write', 'lookup', 'sleep', 'drag'].includes(poseKey),
      renderScale: typeof meta.renderScale === 'number' && Number.isFinite(meta.renderScale) ? meta.renderScale : 1,
      renderOffset:
        Array.isArray(meta.renderOffset) && meta.renderOffset.length === 2
          ? [Number(meta.renderOffset[0]) || 0, Number(meta.renderOffset[1]) || 0]
          : [0, 0],
    };

    if (!existing) {
      poses[poseKey] = clip;
    } else if (isVideo) {
      existing.variants = existing.variants || [existing.video ? { ...existing } : null].filter(Boolean);
      existing.variants.push(clip);
    }
  };

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const fileCand = item.file || item.filename || item.video || item.path || item.src || '';
    const rel =
      byBase.get(String(fileCand).replace(/\\/g, '/').toLowerCase()) ||
      byBase.get(path.basename(String(fileCand)).toLowerCase());
    if (!rel) continue;
    const key =
      inferPoseKey(item.pose) ||
      inferPoseKey(item.state) ||
      inferPoseKey(item.action) ||
      inferPoseKey(item.group) ||
      inferPoseKey(item.category) ||
      inferPoseKey(item.name) ||
      inferPoseKey(path.basename(rel));
    if (!key) continue;
    registerPose(key, rel, {
      label: item.label || item.title || item.name || key,
      loop: item.loop,
      renderScale: item.renderScale ?? item.scale,
      renderOffset: item.renderOffset ?? item.offset,
    });
  }

  // Fill any unmapped files by filename heuristic
  for (const rel of allFiles) {
    const key = inferPoseKey(path.basename(rel));
    if (key && !poses[key]) registerPose(key, rel);
  }

  // Ensure idle always exists if at least one asset exists
  if (!poses.idle && Object.keys(poses).length > 0) {
    const firstKey = Object.keys(poses)[0];
    poses.idle = { ...poses[firstKey], loop: true };
  }

  const preview =
    allFiles.find((f) => !VIDEO_EXTS.has(path.extname(f).toLowerCase()) && /peek|preview|icon|idle/i.test(f)) ||
    allFiles.find((f) => !VIDEO_EXTS.has(path.extname(f).toLowerCase())) ||
    poses.idle?.video ||
    '';

  return {
    schema: 'zstudy-companion-pack/v2',
    id: sanitizePackId(raw?.id || fallbackId),
    name: String(raw?.name || raw?.title || path.basename(dir) || fallbackId),
    subtitle: String(raw?.subtitle || (hasVideo ? '透明 WebM 动画角色包' : '自定义立绘角色包')),
    version: String(raw?.version || '1.0.0'),
    kind: hasVideo && hasImage ? 'hybrid' : hasVideo ? 'video' : 'mesh2d',
    anchor: 'bottom-center',
    preview,
    poses,
  };
}

function readPackFromDir(dir, builtin, fallbackId) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  const manifestPath = path.join(dir, 'manifest.json');
  const bailongPath = path.join(dir, '素材清单.json');
  let manifest = null;

  if (fs.existsSync(manifestPath)) {
    const m = readJsonSafe(manifestPath);
    if (m && typeof m === 'object' && m.poses && typeof m.poses === 'object') {
      manifest = {
        schema: m.schema || 'zstudy-companion-pack/v2',
        id: String(m.id || fallbackId),
        name: String(m.name || fallbackId),
        subtitle: String(m.subtitle || ''),
        version: String(m.version || '1.0.0'),
        kind: m.kind || 'mesh2d',
        anchor: m.anchor || 'bottom-center',
        preview: m.preview || m.poses?.peek?.image || m.poses?.idle?.image || '',
        poses: m.poses,
      };
    }
  }

  if (!manifest && fs.existsSync(bailongPath)) {
    const b = readJsonSafe(bailongPath);
    if (b) manifest = normalizeBailongManifest(b, dir, fallbackId);
  }

  if (!manifest) {
    const media = collectMediaFiles(dir);
    if (!media.length) return null;
    manifest = normalizeBailongManifest({}, dir, fallbackId);
  }

  const poseCount = Object.keys(manifest.poses || {}).length;
  if (!poseCount) return null;

  const packId = sanitizePackId(manifest.id || fallbackId);
  return {
    ...manifest,
    id: packId,
    builtin: !!builtin,
    dir,
    poseCount,
    baseUrl: `qj://companion/${encodeURIComponent(packId)}/`,
  };
}

function createCompanionPacks({ app, DATA_DIR, safeJoin, MIME }) {
  const USER_PACKS_DIR = path.join(DATA_DIR, 'companions');

  function bundledRoots() {
    const roots = [];
    const distDir = path.join(__dirname, '..', 'dist', 'companion');
    const pubDir = path.join(__dirname, '..', 'public', 'companion');
    const resDir = process.resourcesPath ? path.join(process.resourcesPath, 'companion') : '';
    for (const d of [resDir, distDir, pubDir]) {
      if (d && fs.existsSync(d) && !roots.includes(d)) roots.push(d);
    }
    return roots;
  }

  let lastScan=null
  function scanAll() {
    const byId = new Map();
    for (const root of bundledRoots()) {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const pack = readPackFromDir(path.join(root, entry.name), true, entry.name);
        if (pack && !byId.has(pack.id)) byId.set(pack.id, pack);
      }
    }
    if (fs.existsSync(USER_PACKS_DIR)) {
      for (const entry of fs.readdirSync(USER_PACKS_DIR, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const pack = readPackFromDir(path.join(USER_PACKS_DIR, entry.name), false, entry.name);
        if (pack && !byId.has(pack.id)) byId.set(pack.id, pack);
      }
    }
    lastScan=byId
    return byId;
  }

  function listPacks() {
    const all = scanAll();
    return [...all.values()].map(({ dir: _dir, ...pub }) => pub);
  }

  function resolveFile(packId, relPath) {
    const all = lastScan || scanAll();
    const pack = all.get(packId) || all.get(sanitizePackId(packId));
    if (!pack) return null;
    try {
      const full = safeJoin(pack.dir, relPath);
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
      const st = fs.statSync(full);
      const ext = path.extname(full).toLowerCase();
      return { full, st, mime: MIME[ext] || 'application/octet-stream' };
    } catch {
      return null;
    }
  }

  async function copyDirFiltered(src, dest, depth = 0) {
    if (depth > 3) return;
    await fsp.mkdir(dest, { recursive: true });
    const entries = await fsp.readdir(src, { withFileTypes: true });
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const from = path.join(src, e.name);
      const to = path.join(dest, e.name);
      if (e.isDirectory()) {
        await copyDirFiltered(from, to, depth + 1);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (MEDIA_EXTS.has(ext) || ext === '.json') {
          await fsp.copyFile(from, to);
        }
      }
    }
  }

  async function importPackFolder(sourceDir) {
    if (!sourceDir || !fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
      return { ok: false, error: '所选目录不存在' };
    }
    const baseName = path.basename(sourceDir);
    const preview = readPackFromDir(sourceDir, false, baseName);
    if (!preview) {
      return { ok: false, error: '文件夹内未找到可用的透明 WebM/WebP/PNG 角色素材或清单文件' };
    }
    let id = preview.id;
    if (id === 'whale-maid') id = 'custom-' + id + '-' + crypto.randomBytes(2).toString('hex');
    const dest = path.join(USER_PACKS_DIR, id);
    await fsp.mkdir(USER_PACKS_DIR, { recursive: true });
    if (fs.existsSync(dest)) await fsp.rm(dest, { recursive: true, force: true });
    await copyDirFiltered(sourceDir, dest);

    // Ensure normalized manifest.json exists inside imported user pack
    if (!fs.existsSync(path.join(dest, 'manifest.json'))) {
      const normalized = readPackFromDir(dest, false, id);
      if (normalized) {
        const { dir: _d, builtin: _b, baseUrl: _u, poseCount: _c, ...clean } = normalized;
        await fsp.writeFile(
          path.join(dest, 'manifest.json'),
          JSON.stringify({ ...clean, id }, null, 2),
          'utf8',
        );
      }
    }
    const finalPack = readPackFromDir(dest, false, id);
    if (!finalPack) return { ok: false, error: '导入后校验失败' };
    lastScan=null;
    const { dir: _dir, ...pub } = finalPack;
    return { ok: true, pack: pub };
  }

  async function removePack(packId) {
    lastScan=null;
    const id = sanitizePackId(packId);
    if (!id || id === 'whale-maid') return { ok: false, error: '内置默认角色不可删除' };
    const target = safeJoin(USER_PACKS_DIR, id);
    if (!fs.existsSync(target)) return { ok: false, error: '角色包不存在' };
    await fsp.rm(target, { recursive: true, force: true });
    return { ok: true };
  }

  return {
    listPacks,
    resolveFile,
    importPackFolder,
    removePack,
  };
}

module.exports = { createCompanionPacks, inferPoseKey, normalizeBailongManifest };
