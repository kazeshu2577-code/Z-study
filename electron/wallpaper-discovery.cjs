/* Z-study · Wallpaper Engine 壁纸目录自动发现（v1.2.2）
 *
 * 之前默认路径只写死了：
 *   C:\Program Files (x86)\Steam\steamapps\workshop\content\431960
 *   C:\Program Files\Steam\steamapps\workshop\content\431960
 *   D:\SteamLibrary\steamapps\workshop\content\431960
 * 只要对方的 Steam 装在别的盘 / 另一个 Steam 库里，就会扫不到已下载的 Wallpaper Engine 壁纸。
 *
 * 现在按以下顺序找：
 *   1. Steam 注册表：HKCU\Software\Valve\Steam\SteamPath，HKLM ...\Valve\Steam\InstallPath
 *   2. Wallpaper Engine 卸载注册表项（Steam App 431960）的 InstallLocation → 反推 Steam 库
 *   3. 每个 Steam 目录的 steamapps\libraryfolders.vdf（以及 config\libraryfolders.vdf）里所有库
 *   4. 所有固定磁盘上的常见 Steam / SteamLibrary 路径（兜底）
 * 然后把所有库的 steamapps\workshop\content\431960（以及 Wallpaper Engine 的 projects\myprojects）作为候选根目录。
 */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

/** 解码 reg.exe 输出：多数情况是 UTF-8/ASCII；中文路径可能是 OEM(GBK) 编码 */
function decodeWindowsText(buf) {
  if (!buf) return '';
  try {
    const s = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    if (!s.includes('\uFFFD')) return s;
  } catch { /* ignore */ }
  try { return new TextDecoder('gbk', { fatal: false }).decode(buf); } catch { /* ignore */ }
  try { return buf.toString('utf8'); } catch { return ''; }
}

function regQueryValue(key, name) {
  try {
    const buf = execFileSync('reg.exe', ['query', key, '/v', name], {
      windowsHide: true,
      timeout: 4000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const out = decodeWindowsText(buf);
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp('^\\s*' + escaped + '\\s+REG_[A-Z_]+\\s+(.+?)\\s*$', 'mi').exec(out);
    if (m) return m[1].trim().replace(/^"(.*)"$/, '$1');
  } catch { /* ignore */ }
  return '';
}

/** libraryfolders.vdf：新版是 "path" "D:\\SteamLibrary"；老版是 "1" "D:\\SteamLibrary" */
function parseLibraryFoldersVdfText(text) {
  const out = [];
  const seen = new Set();
  const add = (raw) => {
    if (!raw) return;
    let p = String(raw).trim().replace(/\\\\/g, '\\').replace(/\//g, '\\');
    if (!p || !/^[A-Za-z]:\\/.test(p)) return;
    p = p.replace(/\\+$/, '');
    const k = p.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  const s = String(text || '');
  for (const m of s.matchAll(/"path"\s+"([^"]+)"/gi)) add(m[1]);
  for (const line of s.split(/\r?\n/)) {
    const m = /^\s*"\d+"\s+"([^"]+)"\s*$/.exec(line);
    if (m) add(m[1]);
  }
  return out;
}

function parseLibraryFoldersVdf(file) {
  try { return parseLibraryFoldersVdfText(fs.readFileSync(file, 'utf8')); } catch { return []; }
}

function normPath(p) {
  try {
    if (!p) return '';
    const s = String(p).trim().replace(/^"(.*)"$/, '$1').replace(/\//g, '\\');
    if (!s) return '';
    return path.normalize(s).replace(/\\+$/, '');
  } catch { return ''; }
}

function isDir(p) {
  try { return !!p && fs.statSync(p).isDirectory(); } catch { return false; }
}

/** 用 Windows 真实大小写（realpath）规范化，保证后续路径哈希 / 展示稳定 */
function canonicalPath(p) {
  try { return fs.realpathSync.native(p); } catch { return p; }
}

function hasSubdirs(p) {
  try { return fs.readdirSync(p, { withFileTypes: true }).some((it) => it.isDirectory()); } catch { return false; }
}

/**
 * 返回所有已发现的 Wallpaper Engine 壁纸根目录（去重，存在才返回）。
 * @param {string[]} extraSteamDirs 测试/兜底用：额外的 Steam 根目录
 */
function discoverWallpaperRoots(extraSteamDirs = []) {
  const steamDirs = [];
  const seenSteam = new Set();
  const addSteam = (raw) => {
    let p = normPath(raw);
    if (!p) return;
    // 注册表里可能是 steam.exe 的完整路径
    try { if (/\.exe$/i.test(p)) p = path.dirname(p); } catch { /* ignore */ }
    if (!/^[A-Za-z]:\\/.test(p)) return;
    if (!isDir(p) && !isDir(path.join(p, 'steamapps'))) return;
    const k = p.toLowerCase();
    if (seenSteam.has(k)) return;
    seenSteam.add(k);
    steamDirs.push(p);
  };

  // 1) Steam 注册表
  addSteam(regQueryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath'));
  addSteam(regQueryValue('HKCU\\Software\\Valve\\Steam', 'SteamExe'));
  addSteam(regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'));
  addSteam(regQueryValue('HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath'));

  // 2) Wallpaper Engine（Steam App 431960）安装目录 → 反推 Steam 库根目录
  const uninstallKeys = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam App 431960',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam App 431960',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam App 431960',
  ];
  const wpeDirs = [];
  const addWpe = (raw) => {
    const p = normPath(raw);
    if (p && isDir(p)) wpeDirs.push(p);
  };
  for (const k of uninstallKeys) addWpe(regQueryValue(k, 'InstallLocation'));

  // 3) 常见固定位置兜底（所有盘符）
  const commonSubdirs = [
    'Steam', 'SteamLibrary', 'SteamGames', 'Games\\Steam', 'Games\\SteamLibrary',
    'Program Files (x86)\\Steam', 'Program Files\\Steam', 'Program Files (x86)\\SteamLibrary', 'Program Files\\SteamLibrary',
  ];
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (letter === 'A' || letter === 'B') continue;
    // 只探测存在的盘，避免无谓的磁盘唤醒
    try { if (!fs.existsSync(letter + ':\\')) continue; } catch { continue; }
    for (const sub of commonSubdirs) addSteam(letter + ':\\' + sub);
  }
  for (const p of extraSteamDirs) addSteam(p);

  // 4) 每个 Steam 目录里的 libraryfolders.vdf
  const libs = [];
  const seenLib = new Set();
  const addLib = (raw) => {
    const p = normPath(raw);
    if (!p) return;
    const k = p.toLowerCase();
    if (seenLib.has(k)) return;
    seenLib.add(k);
    libs.push(p);
  };
  for (const s of steamDirs) {
    addLib(s);
    for (const f of [path.join(s, 'steamapps', 'libraryfolders.vdf'), path.join(s, 'config', 'libraryfolders.vdf')]) {
      for (const p of parseLibraryFoldersVdf(f)) addLib(p);
    }
  }
  // Wallpaper Engine 安装目录反推库：...\steamapps\common\wallpaper_engine → 上三级
  for (const wpe of wpeDirs) {
    const lib = path.dirname(path.dirname(path.dirname(wpe)));
    if (/^[A-Za-z]:\\/.test(lib)) addLib(lib);
  }

  // 5) 生成根目录
  const roots = [];
  const seenRoot = new Set();
  const addRoot = (p) => {
    let q = normPath(p);
    if (!q || seenRoot.has(q.toLowerCase())) return;
    if (!isDir(q)) return;
    q = canonicalPath(q);
    seenRoot.add(q.toLowerCase());
    roots.push(q);
  };
  for (const lib of libs) {
    addRoot(path.join(lib, 'steamapps', 'workshop', 'content', '431960'));
    const wpe = path.join(lib, 'steamapps', 'common', 'wallpaper_engine');
    const myProjects = path.join(wpe, 'projects', 'myprojects');
    // 本地自己制作的壁纸（有些用户的“已下载”之一）；空目录不加入，防止无意义扫描
    if (hasSubdirs(myProjects)) addRoot(myProjects);
  }
  for (const wpe of wpeDirs) {
    const myProjects = path.join(wpe, 'projects', 'myprojects');
    if (hasSubdirs(myProjects)) addRoot(myProjects);
  }
  return roots;
}

module.exports = {
  discoverWallpaperRoots,
  parseLibraryFoldersVdfText,
  parseLibraryFoldersVdf,
  regQueryValue,
};
