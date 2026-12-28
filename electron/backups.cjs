'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const fsp = require('node:fs/promises'),
  { app, dialog } = require('electron');
module.exports = function backups({
  USERDATA,
  DATA_DIR,
  DEFAULT_BACKUPS_DIR,
  readDataFileSafe,
  ensureDirs,
  backupsDir,
  config,
  saveConfig,
  writeDataAtomic,
  readJsonSync,
  writeJsonSync,
  backupDirForDrive,
  isDriveAvailable,
  safeJoin,
  merge,
  generation,
  getWindow,
}) {
  let syncing = false;
  /* --------------- backup */

  const {run}=require('./transfer51.cjs');
  const {scope,inTrash}=require('./syncAssets511.cjs');
const progress=info=>getWindow()?.webContents.send('transfer51:progress',info)
const filesBusy=()=>require('./storage51.cjs').busy()
let busy=false;
async function exclusive(fn,...args){if(busy||syncing||filesBusy())throw Error('有备份或同步任务正在进行');busy=true;try{return await fn(...args)}finally{busy=false;progress(null)}}
  /* ---------- v1.1 运行环境管理 / 可读备份 ---------- */

  function mdEscapeCell(v) {
    return String(v == null ? '' : v)
      .replace(/\|/g, '\\|')
      .replace(/\n/g, ' ');
  }
  function mdSafeName(s) {
    return (
      String(s || '')
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 70) || '未命名'
    );
  }

  async function exportReadableBackup(data) {
    if (!data || typeof data !== 'object') throw new Error('没有可导出的数据');
    const now = new Date();
    const stamp =
      String(now.getFullYear()) +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0');
    let filePath = !app.isPackaged&&process.env.ZS_TEST&&process.env.QJ_READABLE_SAVE || '';
    if (!filePath) {
      const r = await dialog.showSaveDialog(getWindow(), {
        title: '导出可读备份（Markdown 压缩包）',
        defaultPath: path.join(app.getPath('documents'), 'Z-study-可读备份-' + stamp + '.zip'),
        filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
      });
      if (r.canceled || !r.filePath) return null;
      filePath = r.filePath;
    }
    const JSZip = require('jszip');
    const zip = new JSZip();
    const folders = new Map((data.folders || []).map((f) => [f.id, f]));
    const notes = (data.notes || []).filter((n) => !n.deletedAt);
    const usedNames = new Map();
    for (const n of notes) {
      let base = mdSafeName(n.title || '未命名笔记');
      let nme = base;
      let k = 2;
      while (usedNames.has(nme)) {
        nme = base + '-' + k;
        k += 1;
      }
      usedNames.set(nme, 1);
      const folderName = n.folderId && folders.get(n.folderId) ? folders.get(n.folderId).name : '';
      const fm = [
        '---',
        'title: ' + JSON.stringify(n.title || ''),
        folderName ? 'folder: ' + JSON.stringify(folderName) : '',
        Array.isArray(n.tags) && n.tags.length ? 'tags: ' + JSON.stringify(n.tags) : '',
        'updated: ' + new Date(n.updatedAt || 0).toLocaleString('zh-CN'),
        '---',
        '',
        '',
      ]
        .filter((x) => x !== '')
        .join('\n');
      zip.file('笔记/' + nme + '.md', fm + (n.content || ''));
    }
    // 课程表
    const tt = (data.settings && data.settings.timetable) || {};
    const periods = tt.periods || [];
    const dayNames = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const parityText = (p) => (p === 'odd' ? '单周' : p === 'even' ? '双周' : '');
    let timetableMd = '# 课程表\n\n';
    if (tt.semesterStart) timetableMd += '学期开始：' + tt.semesterStart + '\n\n';
    const byDay = new Map();
    for (const c of data.courses || []) {
      if (!byDay.has(c.day)) byDay.set(c.day, []);
      byDay.get(c.day).push(c);
    }
    for (let d = 1; d <= 7; d += 1) {
      const list = (byDay.get(d) || []).slice().sort((a, b) => a.startPeriod - b.startPeriod);
      if (!list.length) continue;
      timetableMd += '## ' + dayNames[d] + '\n\n';
      for (const c of list) {
        const p1 = periods.find((p) => p.index === c.startPeriod);
        const p2 = periods.find((p) => p.index === c.endPeriod);
        const time = p1 ? p1.start + (p2 ? '–' + p2.end : '') : '';
        timetableMd +=
          '- **' +
          c.name +
          '** · 第 ' +
          c.startPeriod +
          (c.endPeriod !== c.startPeriod ? '–' + c.endPeriod : '') +
          ' 节' +
          (time ? '（' + time + '）' : '') +
          ' · 第 ' +
          c.weeksStart +
          (c.weeksEnd !== c.weeksStart ? '–' + c.weeksEnd : '') +
          ' 周' +
          parityText(c.parity) +
          (c.teacher ? ' · ' + c.teacher : '') +
          (c.location ? ' · ' + c.location : '') +
          '\n';
      }
      timetableMd += '\n';
    }
    zip.file('课程表.md', timetableMd);
    // 提醒
    let remindersMd = '# 提醒与待办\n\n';
    for (const r of (data.reminders || []).slice().sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0))) {
      remindersMd +=
        '- [' +
        (r.done ? 'x' : ' ') +
        '] **' +
        r.title +
        '** · ' +
        new Date(r.dueAt || 0).toLocaleString('zh-CN') +
        (r.repeat && r.repeat !== 'none' ? ' · 重复' : '') +
        '\n' +
        (r.note ? '  - ' + String(r.note).replace(/\n/g, '\n    ') + '\n' : '');
    }
    zip.file('提醒.md', remindersMd);
    // 阅读摘录 / 书签
    let readMd = '# 阅读摘录与书签\n\n';
    for (const b of (data.books || []).filter((x) => !x.deletedAt)) {
      const hs = b.highlights || [];
      const bms = b.bookmarks || [];
      if (!hs.length && !bms.length) continue;
      readMd += '## ' + b.title + '\n\n';
      for (const h of hs)
        readMd +=
          '- 摘录：' +
          String(h.text || '').replace(/\n/g, ' ') +
          '（位置 ' +
          h.location +
          '）' +
          (h.note ? ' — 备注：' + h.note : '') +
          '\n';
      for (const bm of bms) readMd += '- 书签：' + bm.label + '（' + bm.location + '）\n';
      readMd += '\n';
    }
    zip.file('阅读摘录.md', readMd);
    const readme =
      '# Z-study 可读备份\n\n导出时间：' +
      now.toLocaleString('zh-CN') +
      '\n\n包含：\n- 笔记/：每篇笔记一个 Markdown 文件（共 ' +
      notes.length +
      ' 篇）\n- 课程表.md：' +
      (data.courses || []).length +
      ' 门课程\n- 提醒.md：' +
      (data.reminders || []).length +
      ' 条提醒\n- 阅读摘录.md：电子书高亮与书签\n\n这是给人阅读 / 迁移用的可读版本，不含附件、电子书原文与完整设置。需要完整还原请用「导出完整数据包（.qjpack）」。\n';
    zip.file('README.md', readme);
    const buf = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    await fsp.writeFile(filePath, buf);
    return { path: filePath, size: buf.length };
  }

  async function exportBackup(kind="full") {
    ensureDirs();
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    if(kind==='delta'){
const target=path.join(backupsDir(),'incremental51');await fsp.mkdir(target,{recursive:true});
return run({op:'write',kind,dir:DATA_DIR,file:path.join(target,stamp+'-'+Date.now()+'.qjdelta'),data:readDataFileSafe()},progress)
}
let filePath = !app.isPackaged&&process.env.ZS_TEST&&process.env.QJ_BACKUP_SAVE || '';
    if (!filePath) {
      const defaultDir = backupsDir();
      const r = await dialog.showSaveDialog(getWindow(), {
        title: '导出 Z-study 数据包',
        defaultPath: path.join(
          fs.existsSync(defaultDir) ? defaultDir : app.getPath('documents'),
          `Z-study ${kind==="light"?"学习":"完整"}备份-${stamp}.qjpack`,
        ),
        filters: [{ name: 'Z-study 数据包', extensions: ['qjpack'] }],
      });
      if (r.canceled || !r.filePath) return null;
      filePath = r.filePath;
    }
    return run({op:'write',kind,dir:DATA_DIR,file:filePath,data:readDataFileSafe()},progress);
  }
  async function backupCurrentData(tag) {
    ensureDirs()
    const backupRoot=backupsDir(), gen=generation()
    await fsp.mkdir(backupRoot,{recursive:true})
    const dir=path.join(backupRoot,tag+'-'+Date.now()), temp=await fsp.mkdtemp(path.join(backupRoot,'.pending51-'))
    try{
      const snapshot=readDataFileSafe()
      if(!snapshot)throw Error('当前数据库不可用')
      writeJsonSync(path.join(temp,'data.json'),snapshot)
      await run({op:'snapshot',dir:DATA_DIR,stage:temp},progress)
      if(gen!==generation())throw Error('学习记录刚刚更新，请重试')
      await fsp.rename(temp,dir)
    }catch(e){await fsp.rm(temp,{recursive:true,force:true}).catch(()=>{});throw e}
    // 仅保留最近 8 个自动备份
    try {
      const all = fs
        .readdirSync(backupRoot)
        .filter(n=>/^(auto-sync|pre-restore)-\d{13}$/.test(n)&&fs.lstatSync(path.join(backupRoot,n)).isDirectory()&&fs.existsSync(path.join(backupRoot,n,'data.json')))
        .sort((a,b)=>Number(a.slice(-13))-Number(b.slice(-13)));
      while (all.length > 8) {
        const old = all.shift();
        await fsp.rm(path.join(backupRoot, old), { recursive: true, force: true });
      }
    } catch {
      /* ignore */
    }
    return dir;
  }

  function copyTree(src, dst) {
    const st = fs.statSync(src);
    if (st.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true });
      for (const f of fs.readdirSync(src)) copyTree(path.join(src, f), path.join(dst, f));
    } else if (st.isFile()) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
  }

  /** 把旧备份位置里的备份（auto-* / pre-* 等目录）搬到新位置，不覆盖目标已有同名项 */
  function moveBackupEntries(oldDir, newDir) {
    if (!oldDir || !newDir) return 0;
    if (path.resolve(oldDir) === path.resolve(newDir)) return 0;
    if (!fs.existsSync(oldDir)) return 0;
    fs.mkdirSync(newDir, { recursive: true });
    let moved = 0;
    for (const name of fs.readdirSync(oldDir)) {
      const src = path.join(oldDir, name);
      const dst = path.join(newDir, name);
      if (fs.existsSync(dst)) continue;
      try {
        fs.renameSync(src, dst);
      } catch {
        // 跨盘（EXDEV）或文件被占用：复制后删除旧项
        try {
          copyTree(src, dst);
          fs.rmSync(src, { recursive: true, force: true });
        } catch {
          continue;
        }
      }
      moved += 1;
    }
    return moved;
  }

  /** 切换备份目录：创建目标目录、把旧位置里的备份搬过去、写入配置 */
  function applyBackupDir(targetDir) {
    const oldDir = backupsDir();
    fs.mkdirSync(targetDir, { recursive: true });
    const moved = moveBackupEntries(oldDir, targetDir);
    const resolved = path.resolve(targetDir);
    config.backupDir = resolved === path.resolve(DEFAULT_BACKUPS_DIR) ? '' : resolved;
    saveConfig();
    return { ok: true, dir: backupsDir(), moved };
  }

  /** 按盘符切换备份位置（c / d / e …）；磁盘不存在时返回错误 */
  function setBackupDrive(drive) {
    const letter = String(drive || '').toLowerCase();
    if (!/^[a-z]$/.test(letter)) return { ok: false, error: '盘符格式不正确' };
    if (!isDriveAvailable(letter)) {
      return { ok: false, error: `未检测到 ${letter.toUpperCase()} 盘，请确认电脑里有这个磁盘后再试` };
    }
    try {
      return applyBackupDir(backupDirForDrive(letter));
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  /** 按文件夹路径切换备份位置；路径格式错误或所在磁盘不存在时返回错误 */
  function setBackupFolder(folder) {
    let raw = String(folder || '')
      .trim()
      .replace(/^"(.*)"$/, '$1');
    if (!raw) return { ok: false, error: '请填写备份路径' };
    // 只填写盘符（如 E: 或 E:\）时，使用该盘的默认备份目录 E:\Z-study-v1.3.0\Backups
    if (/^[a-zA-Z]:[\\/]?$/.test(raw)) raw = backupDirForDrive(raw[0]);
    if (!raw || !path.isAbsolute(raw)) {
      return { ok: false, error: '请输入完整路径，例如 E:\\Z-study-v1.3.0\\Backups' };
    }
    const root = path.parse(raw).root;
    if (!root || !fs.existsSync(root)) {
      const m = /^([a-zA-Z]):/.exec(raw);
      const name = m ? `${m[1].toUpperCase()} 盘` : '目标磁盘';
      return { ok: false, error: `未检测到 ${name}，请检查路径中的盘符后重试` };
    }
    try {
      return applyBackupDir(raw);
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function importBackup() {
    let filePath = !app.isPackaged&&process.env.ZS_TEST&&process.env.QJ_BACKUP_OPEN || '';
    if (!filePath) {
      const r = await dialog.showOpenDialog(getWindow(), {
        title: '选择要恢复的 Z-study 数据包',
        properties: ['openFile'],
        filters: [{ name: 'Z-study 数据包', extensions: ['qjpack', 'zip', 'qjdelta'] }],
      });
      if (r.canceled || !r.filePaths[0]) return null;
      filePath = r.filePaths[0];
    }
    const stage=fs.mkdtempSync(path.join(DATA_DIR,'.restore51-'))
    try {
      const gen=generation()
      const data=await run({op:'extract',file:filePath,stage},progress)
      if(gen!==generation())throw Error('校验时当前资料发生了变化，请重试')
      data.settings.sync={folder:config.syncFolder||'',auto:false,lastSyncAt:null}
      await backupCurrentData('pre-restore');
      if(gen!==generation())throw Error('资料发生了变化，请重试')
      const moved = [];
      try {
        for (const sub of ['assets', 'books']) {
          const target = path.join(DATA_DIR, sub),
            original = path.join(stage, 'prev-' + sub);
          fs.renameSync(target, original);
          moved.push({ target, original, sub });
          fs.renameSync(path.join(stage, sub), target);
        }
        writeDataAtomic(data);
      } catch (err) {
        for (const { target, original, sub } of moved.reverse()) {
          if (fs.existsSync(target)) fs.renameSync(target, path.join(stage, sub));
          fs.renameSync(original, target);
        }
        throw err;
      }
      if (path.dirname(stage) === DATA_DIR && path.basename(stage).startsWith('.restore51-'))
        void fsp.rm(stage, { recursive: true, force: true }).catch(() => {});
      return {
        ok: true,
        summary: {
          notes: (data.notes || []).length,
          books: (data.books || []).length,
          courses: (data.courses || []).length,
          reminders: (data.reminders || []).length,
          folders: (data.folders || []).length,
        },
      };
    } catch (e) {
      if(!fs.existsSync(path.join(stage,'prev-assets'))&&!fs.existsSync(path.join(stage,'prev-books')))await fsp.rm(stage,{recursive:true,force:true}).catch(()=>{})
      return { ok: false, error: String(e.message || e) };
    }
  }

  async function syncNow(reason = 'manual') {
    const folder = config.syncFolder;
    if (!folder) return { action: 'none', at: Date.now(), detail: '未设置同步文件夹' };
    if (!fs.existsSync(folder)) return { action: 'error', at: Date.now(), detail: '同步文件夹不存在' };
    if (syncing || busy || filesBusy()) return { action: 'none', at: Date.now(), detail: '同步进行中' };
    syncing = true;
    try {
      const gen=generation(), full=readDataFileSafe(), remoteFile=path.join(folder, 'data.json');
      const raw=fs.existsSync(remoteFile)?fs.readFileSync(remoteFile,'utf8'):null;
      const original=raw===null?null:JSON.parse(raw);
      if (!full || (raw!==null && !Array.isArray(original?.notes))) throw Error('数据不完整');
      const withWallpaper=!!config.syncWallpapers;
      async function transfer(data){
        await run({op:'sync',root:USERDATA,folder,dir:DATA_DIR,data});
        if(gen!==generation() || withWallpaper!==!!config.syncWallpapers ||
          raw!==(fs.existsSync(remoteFile)?fs.readFileSync(remoteFile,'utf8'):null))
          throw Error('同步期间资料有变化，已保留两端修改，请重试');
      }
      if (
        [DATA_DIR, path.join(app.getPath('appData'), 'Z-study', 'data')].some((d) =>
          path.resolve(folder).toLowerCase().startsWith(d.toLowerCase()),
        )
      )
        throw Error('请选择独立同步文件夹');
      const baseline = path.join(
        USERDATA,
        'base-' + crypto.createHash('sha256').update(folder).digest('hex') + '.json',
      );
      const {local,remote,base,localCopy,remoteCopy}=scope(full,original,readJsonSync(baseline,{}),withWallpaper);
      const {result,conflicts}=remote?merge(local,remote,base,inTrash(DATA_DIR)):{result:local,conflicts:[]};
      const comparable = ({ updatedAt, settings, ...rest }) => JSON.stringify(rest);
      const changed = comparable(local) !== comparable(result);
      if (!changed && remote && comparable(remote) === comparable(result)) {
        if (reason === 'manual') await transfer(result);
        writeJsonSync(baseline, result);
        return { action: 'none', at: Date.now(), detail: '两端记录一致' };
      }
      if (changed) await backupCurrentData('auto-sync');
      await transfer(result);
      if (original) writeJsonSync(path.join(folder, 'previous.json'), original);
      writeJsonSync(remoteFile, remoteCopy(result));
      if (changed) {
        writeDataAtomic(localCopy(result));
        getWindow()?.webContents.send('data:changed', { reason: 'sync' });
      }
      writeJsonSync(baseline, result);
      const action = changed ? 'pull' : 'push',
        detail = conflicts.length
          ? '已保留 ' + conflicts.length + ' 份冲突笔记，请到课程与资料处理'
          : '已合并记录并校验附件';
      config.lastSyncAt = Date.now();
      config.lastResult = detail;
      saveConfig();
      return { action, at: Date.now(), detail };
    } catch (e) {
      config.lastSyncAt = Date.now();
      config.lastResult = '同步失败：' + (e.message || e);
      saveConfig();
      return { action: 'error', at: Date.now(), detail: String(e.message || e) };
    } finally {
      syncing = false;progress(null);
      void reason;
    }
  }

  return {
    exportBackup:(kind)=>exclusive(exportBackup,kind),
    backupCurrentData,
    setBackupDrive,
    setBackupFolder,
    exportReadableBackup,
    importBackup:()=>exclusive(importBackup),
    isBusy:()=>busy||syncing,
    syncNow,
  };
};
