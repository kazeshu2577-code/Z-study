import {PreferenceBackup} from './PreferenceBackup'
/* 设置 · 数据与备份：数据目录、导出完整数据包、导入恢复（覆盖前自动备份 + 二次确认） */

import { useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Copy, Database, Download, FileArchive, FolderOpen, HardDrive,
  Loader2, ShieldCheck, Upload,
} from 'lucide-react';
import { useApp, flushPendingSave } from '../../state/store';
import { api, type BackupStorageState, type RuntimeInfo } from '../../lib/api';
import { ConfirmDialog, classNames } from '../../components/ui';
import { SettingsSection } from './controls';
import { copyText, dirOf, errText, fmtFullDateTime, formatBytes } from './helpers';

interface LastExport {
  path: string;
  size: number;
  at: number;
}

interface LastRestore {
  at: number;
  text: string;
}

import Storage51 from './Storage51'
export default function DataSection({ runtime }: { runtime: RuntimeInfo | null }) {
  const dataDir = useApp((s) => s.dataDir);
  const notes = useApp((s) => s.data.notes);
  const books = useApp((s) => s.data.books);
  const courses = useApp((s) => s.data.courses);
  const reminders = useApp((s) => s.data.reminders);
  const folders = useApp((s) => s.data.folders);
  const assets = useApp((s) => s.data.assets);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  const [exporting, setExporting] = useState(false);
  const [readableBusy, setReadableBusy] = useState(false);
  const [lastReadable, setLastReadable] = useState<LastExport | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [lastExport, setLastExport] = useState<LastExport | null>(null);
  const [lastRestore, setLastRestore] = useState<LastRestore | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [recover,Recover]=useState<import('../../types').Note[]>([]),[term,Term]=useState('')
  const [daily,Daily]=useState<string[]>([])
  useEffect(()=>{void api().listDaily().then(Daily)},[])
  const [backup, setBackup] = useState<BackupStorageState | null>(null);
  const [switching, setSwitching] = useState(false);
  const [pathInput, setPathInput] = useState('');

  const dir = runtime?.dataDir || dataDir;
  const activeNotes = notes.filter((n) => !n.deletedAt).length;
  const trashNotes = notes.length - activeNotes;
  const activeBooks = books.filter((b) => !b.deletedAt).length;

  const stats = [
    { label: '笔记', value: activeNotes },
    { label: '文件夹', value: folders.length },
    { label: '电子书', value: activeBooks },
    { label: '课程', value: courses.length },
    { label: '提醒', value: reminders.length },
    { label: '图片/背景素材', value: Object.keys(assets).length },
  ];

  const openDir = async () => {
    if (!dir) return;
    try {
      await api().openDataDir();
    } catch (e) {
      toast(`打开数据目录失败：${errText(e)}`, 'error');
    }
  };

  const refreshBackup = async () => {
    try {
      const st = await api().getBackupState();
      setBackup(st);
      setPathInput(st.configuredDir);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void refreshBackup();
  }, []);

  const changeBackupDrive = async (drive: string) => {
    if (!backup || switching) return;
    setSwitching(true);
    try {
      const res = await api().setBackupDrive(drive);
      if (!res.ok) {
        toast(`切换备份位置失败：${res.error || '未知错误'}`, 'error');
        return;
      }
      await refreshBackup();
      toast(
        `备份位置已切换到 ${drive.toUpperCase()} 盘${res.moved ? `，已搬迁 ${res.moved} 份已有备份` : ''}`,
        'success',
      );
    } catch (e) {
      toast(`切换备份位置失败：${errText(e)}`, 'error');
    } finally {
      setSwitching(false);
    }
  };

  const applyBackupPath = async () => {
    if (switching) return;
    const raw = pathInput.trim();
    if (!raw) {
      toast('请填写备份路径，例如 E:\\Z-study-v1.3.0\\Backups', 'warning');
      return;
    }
    setSwitching(true);
    try {
      const res = await api().setBackupFolder(raw);
      if (!res.ok) {
        toast(`无法使用该备份路径：${res.error || '未知错误'}`, 'error');
        return;
      }
      await refreshBackup();
      toast(`备份位置已更新${res.moved ? `，已搬迁 ${res.moved} 份已有备份` : ''}`, 'success');
    } catch (e) {
      toast(`设置备份路径失败：${errText(e)}`, 'error');
    } finally {
      setSwitching(false);
    }
  };

  const pickBackupFolder = async () => {
    if (switching) return;
    setSwitching(true);
    try {
      const res = await api().pickBackupFolder();
      if ('canceled' in res) return;
      if (!res.ok) {
        toast(`无法使用该备份路径：${res.error || '未知错误'}`, 'error');
        return;
      }
      await refreshBackup();
      toast(`备份位置已更新${res.moved ? `，已搬迁 ${res.moved} 份已有备份` : ''}`, 'success');
    } catch (e) {
      toast(`设置备份路径失败：${errText(e)}`, 'error');
    } finally {
      setSwitching(false);
    }
  };

  const openBackupDir = async () => {
    if (!backup?.dir) return;
    try {
      await api().openFolder(backup.dir);
    } catch (e) {
      toast(`打开备份目录失败：${errText(e)}`, 'error');
    }
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? `已复制${label}` : '复制失败，请手动选择路径复制', ok ? 'success' : 'warning');
  };

  const openExportDir = async () => {
    if (!lastExport) return;
    try {
      await api().openFolder(dirOf(lastExport.path));
    } catch (e) {
      toast(`打开文件夹失败：${errText(e)}`, 'error');
    }
  };

  const doExport = async () => {
    if (exporting || importing) return;
    setExporting(true);
    try {
      // 先落盘防抖中的改动，保证导出的 data.json 是最新的
      flushPendingSave();
      const res = await api().exportBackup();
      if (!res) return; // 用户取消保存对话框
      setLastExport({ path: res.path, size: res.size, at: Date.now() });
      toast(`已导出数据包（${formatBytes(res.size)}）至 ${res.path}`, 'success');
    } catch (e) {
      toast(`导出失败：${errText(e)}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const doImport = async () => {
    if (importing || exporting) return;
    setImporting(true);
    setLastError(null);
    try {
      // 清掉防抖中的旧保存，避免它稍后覆盖恢复结果
      flushPendingSave();
      const res = await api().importBackup();
      if (!res) {
        toast('已取消恢复', 'info');
        return;
      }
      if (!res.ok) {
        const err = res.error || '数据包无法读取';
        setLastError(err);
        toast(`恢复失败：${err}`, 'error');
        return;
      }
      await useApp.getState().reloadFromDisk();
      // 把恢复后的数据标记为“最新”：避免主进程 45 秒自动同步用远端旧数据把刚恢复的内容覆盖回去；
      // 若开启了自动同步，随后的自动同步会把恢复结果推送到同步文件夹。
      updateData(() => undefined);
      const s = res.summary;
      const summary = s
        ? `已恢复：${s.notes} 篇笔记、${s.folders} 个文件夹、${s.books} 本电子书、${s.courses} 门课程、${s.reminders} 条提醒`
        : '已恢复数据包';
      setLastRestore({ at: Date.now(), text: summary });
      toast(summary, 'success');

      // 恢复后的设置可能改变后台行为：把主进程侧的系统配置对齐
      const restored = useApp.getState().data.settings;
      try {
        await api().setAutoLaunch(restored.reminders.autoLaunch);
      } catch {
        /* ignore */
      }
      try {
        await api().setCloseToTray(restored.reminders.closeToTray);
      } catch {
        /* ignore */
      }
      // 通知同步分区：重新对齐同步文件夹与本机主进程配置
      window.dispatchEvent(new CustomEvent('qj:settings-restored'));
    } catch (e) {
      const err = errText(e);
      setLastError(err);
      toast(`恢复失败：${err}`, 'error');
    } finally {
      setImporting(false);
    }
  };

  const doReadableExport = async () => {
    if (readableBusy || exporting || importing) return;
    setReadableBusy(true);
    try {
      flushPendingSave();
      const res = await api().exportReadableBackup(useApp.getState().data);
      if (!res) return;
      setLastReadable({ path: res.path, size: res.size, at: Date.now() });
      toast(`已导出可读备份（${formatBytes(res.size)}）至 ${res.path}`, 'success');
    } catch (e) {
      toast(`导出可读备份失败：${errText(e)}`, 'error');
    } finally {
      setReadableBusy(false);
    }
  };

  return (
    <SettingsSection
      id="data"
      icon={<Database size={17} />}
      title="数据与备份"
      desc="数据只保存在这台电脑上；随时可以整包导出与恢复"
    >
      {/* 数据目录 */}
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <HardDrive size={15} /> 本机数据目录
            </div>
            <div className="qj-card-desc">
              此处为教材与素材目录。笔记、任务、设置与复习记录由 SQLite 自动保存，旧目录名沿用历史版本。
            </div>
          </div>
          <span className="badge accent">本地优先</span>
        </div>

        <div className="qj-path-box">
          <div className="qj-path-icon" aria-hidden>
            <HardDrive size={16} />
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="qj-path-label">DATA DIRECTORY</div>
            <div className="qj-path">{dir || '正在读取数据目录…'}</div>
          </div>
          <div className="qj-path-actions">
            <button
              type="button"
              className="icon-btn sm"
              title="复制路径"
              onClick={() => void handleCopy(dir, '数据目录路径')}
              disabled={!dir}
            >
              <Copy size={14} />
            </button>
            <button type="button" className="btn sm" onClick={() => void openDir()} disabled={!dir}>
              <FolderOpen size={13} /> 打开目录
            </button>
          </div>
        </div>

        <Storage51 externalBusy={exporting||importing}/>
        <PreferenceBackup/>
        <details className="note30"><summary>每日数据快照 · 最近 {daily.length} 份</summary>
        <p>自动保留最近 14 个使用日首次写入前的学习数据，书籍副本可到「任务与隐私」查看，模型需独立备份。选中后可找回单篇笔记，不会覆盖当前内容。</p>
        {daily.map(file=><button key={file} className="btn sm" onClick={async()=>{
          try{const d=await api().readDaily(file);Recover(d.notes);Term('');if(!d.notes.length)toast('这份快照没有笔记','info')}
          catch(e){toast('无法打开快照','error')}
        }}>{file.slice(0,10)}</button>)}
        {!!recover.length&&<div className="z-stack"><input className="input" placeholder="搜索要找回的笔记" value={term} onChange={e=>Term(e.target.value)}/>
        {recover.filter(n=>(n.title+n.content).includes(term)).slice(0,25).map(n=><details key={n.id}><summary>{n.title||'未命名'}</summary><p>{n.content.slice(0,260)}</p><button className="btn" onClick={()=>{updateData(x=>x.notes.unshift({...n,id:crypto.randomUUID(),folderId:null,deletedAt:null,title:'找回 · '+n.title,updatedAt:Date.now()}));toast('已恢复为副本','success')}}>找回为副本</button></details>)}</div>}</details>
        <div className="qj-stat-grid">
          {stats.map((s) => (
            <div key={s.label} className="qj-stat">
              <span className="qj-stat-num">{s.value}</span>
              <span className="qj-stat-label">{s.label}</span>
            </div>
          ))}
        </div>

        <div className="qj-tip" style={{ marginTop: 12 }}>
          <ShieldCheck size={13} />
          <span>
            目录内 <code className="qj-code">assets/</code> 存放背景与笔记图片、<code className="qj-code">books/</code>{' '}
            存放电子书；自动备份默认在 <code className="qj-code">backups/</code>（可在下方「备份位置」改存到其它磁盘或文件夹）。
            {trashNotes > 0 ? `回收站里还有 ${trashNotes} 篇笔记，导出备份时会一并包含。` : ''}
            清理数据目录前，请先导出备份。
          </span>
        </div>
      </div>

      {/* 备份位置 */}
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <HardDrive size={15} /> 备份位置
            </div>
            <div className="qj-card-desc">
              自动备份（同步拉取前、恢复前自动留档）和导出的数据包默认都存放在这里。可以选择存到 C
              盘、D 盘或电脑里的其它磁盘（如 E 盘），也可以指定自定义文件夹；切换位置时已有备份会自动搬迁，不会删除。
            </div>
          </div>
          <span className="badge accent">
            {backup
              ? backup.custom
                ? '自定义路径'
                : backup.configuredAvailable
                  ? `${backup.drive.toUpperCase()} 盘`
                  : `${backup.drive.toUpperCase()} 盘不可用`
              : '读取中…'}
          </span>
        </div>

        {backup && !backup.configuredAvailable && (
          <div className="notice warn" style={{ marginBottom: 10, alignItems: 'center' }}>
            <AlertTriangle size={16} style={{ flex: '0 0 auto' }} />
            <div className="grow">
              未检测到 {backup.drive.toUpperCase()} 盘：设置的备份位置{' '}
              <code className="qj-code">{backup.configuredDir}</code> 当前不可用，本次已临时使用默认的 C
              盘位置。请重新选择可用磁盘，或在下方填写本机存在的路径。
            </div>
          </div>
        )}

        <div className="qj-path-box">
          <div className="qj-path-icon" aria-hidden>
            <HardDrive size={16} />
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="qj-path-label">BACKUP DIRECTORY</div>
            <div className="qj-path">{backup?.dir || '正在读取备份位置…'}</div>
          </div>
          <div className="qj-path-actions">
            <button
              type="button"
              className="icon-btn sm"
              title="复制路径"
              onClick={() => void handleCopy(backup?.dir || '', '备份位置路径')}
              disabled={!backup?.dir}
            >
              <Copy size={14} />
            </button>
            <button type="button" className="btn sm" onClick={() => void openBackupDir()} disabled={!backup?.dir}>
              <FolderOpen size={13} /> 打开目录
            </button>
          </div>
        </div>

        <div className="qj-backup-drives" role="group" aria-label="选择备份存储的磁盘">
          {backup
            ? backup.availableDrives.map((letter) => {
                const L = letter.toUpperCase();
                const pathOnDrive = letter === 'c' ? backup.defaultDir : `${L}:\\Z-study-v1.3.0\\Backups`;
                const active = backup.configuredAvailable && !backup.custom && backup.drive === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    className={classNames('qj-drive', active && 'active')}
                    onClick={() => void changeBackupDrive(letter)}
                    disabled={switching}
                    aria-pressed={active}
                    title={`存到 ${L} 盘：${pathOnDrive}`}
                  >
                    <span className="qj-drive-ico">{L}</span>
                    <span className="qj-drive-text">
                      <span className="qj-drive-name">
                        {L} 盘{active ? ' · 当前' : letter === 'c' ? ' · 默认' : ''}
                      </span>
                      <span className="qj-drive-path">{pathOnDrive}</span>
                    </span>
                    {active && <CheckCircle2 size={16} className="qj-drive-check" />}
                  </button>
                );
              })
            : null}
        </div>

        <div className="qj-backup-custom">
          <div className="qj-backup-custom-title">自定义路径</div>
          <div className="qj-backup-custom-row">
            <input
              className="input qj-path-input"
              type="text"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void applyBackupPath();
              }}
              placeholder="例如 E:\Z-study-v1.3.0\Backups；也可以只填盘符 E:"
              spellCheck={false}
              disabled={switching}
              aria-label="自定义备份路径"
            />
            <button type="button" className="btn sm" onClick={() => void applyBackupPath()} disabled={switching}>
              应用路径
            </button>
            <button type="button" className="btn sm" onClick={() => void pickBackupFolder()} disabled={switching}>
              <FolderOpen size={13} /> 浏览…
            </button>
          </div>
          <div className="qj-backup-custom-hint">
            只能使用本机存在的磁盘/路径：如果填写的盘不存在（比如这台电脑没有 E 盘），会报错提示并保持原设置不变。
            当前电脑检测到：
            {backup && backup.availableDrives.length
              ? backup.availableDrives.map((l) => `${l.toUpperCase()} 盘`).join('、')
              : '—'}
            。
          </div>
        </div>

        <div className="qj-tip" style={{ marginTop: 12 }}>
          <ShieldCheck size={13} />
          <span>
            {switching ? '正在切换备份位置并搬迁已有备份…' : '点一个磁盘即可切换（其它盘使用 X:\\Z-study-v1.3.0\\Backups），已有备份会一并搬到新位置。'} 自动备份最多保留最近{' '}
            8 份；导出的 <code className="qj-code">.qjpack</code> 数据包默认也保存在这里。
          </span>
        </div>
      </div>

      {/* 备份与恢复 */}
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <FileArchive size={15} /> 备份与恢复
            </div>
            <div className="qj-card-desc">
              导出的 .qjpack 是完整数据包：包含笔记与文件夹、电子书、课程表、提醒、设置、背景与全部素材，适合换机迁移或手动归档。
            </div>
          </div>
        </div>

        <div className="qj-action-grid">
          {/* 导出 */}
          <div className="qj-action-block">
            <div className="qj-action-head">
              <span className="qj-action-icon export" aria-hidden>
                <Download size={15} />
              </span>
              <div>
                <div className="qj-action-title">导出完整数据包</div>
                <div className="qj-action-sub">换机、重装或重要节点前，先导出一份</div>
              </div>
            </div>
            <div className="qj-action-desc">
              生成一个 <code className="qj-code">.qjpack</code> 文件（本质是 zip），包含{' '}
              <code className="qj-code">data.json</code> 与 <code className="qj-code">assets/</code>、
              <code className="qj-code">books/</code> 下的全部文件。导出前会先落盘当前尚未保存的改动。
            </div>
            <div className="qj-action-btns">
              <button
                type="button"
                className="btn primary"
                onClick={() => void doExport()}
                disabled={exporting || importing}
              >
                {exporting ? <Loader2 size={14} className="qj-spin" /> : <Download size={14} />}
                {exporting ? '正在导出…' : '导出完整数据包'}
              </button>
            </div>
            {lastExport && (
              <div className="qj-result">
                <CheckCircle2 size={14} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div>
                    最近导出：{fmtFullDateTime(lastExport.at)} · {formatBytes(lastExport.size)}
                  </div>
                  <div className="qj-result-path">{lastExport.path}</div>
                </div>
                <div className="qj-result-actions">
                  <button
                    type="button"
                    className="icon-btn sm"
                    title="复制路径"
                    onClick={() => void handleCopy(lastExport.path, '备份文件路径')}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn sm"
                    title="打开所在文件夹"
                    onClick={() => void openExportDir()}
                  >
                    <FolderOpen size={14} />
                  </button>
                </div>
              </div>
            )}

            <div className="qj-action-btns" style={{ marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() => void doReadableExport()}
                disabled={readableBusy || exporting || importing}
                title="把笔记导出为 .md 文件，课程表 / 提醒 / 阅读摘录导出为可读 Markdown，打包成 zip"
              >
                {readableBusy ? <Loader2 size={14} className="qj-spin" /> : <FileArchive size={14} />}
                {readableBusy ? '正在导出…' : '导出可读备份（Markdown 压缩包）'}
              </button>
              <span className="muted small">笔记 → 每篇一个 .md；课程表 / 提醒 / 阅读摘录 → Markdown，直接能看能改</span>
            </div>
            {lastReadable && (
              <div className="qj-result">
                <CheckCircle2 size={14} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div>
                    最近可读备份：{fmtFullDateTime(lastReadable.at)} · {formatBytes(lastReadable.size)}
                  </div>
                  <div className="qj-result-path">{lastReadable.path}</div>
                </div>
                <div className="qj-result-actions">
                  <button
                    type="button"
                    className="icon-btn sm"
                    title="复制路径"
                    onClick={() => void handleCopy(lastReadable.path, '可读备份路径')}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn sm"
                    title="打开所在文件夹"
                    onClick={() => void api().openFolder(dirOf(lastReadable.path))}
                  >
                    <FolderOpen size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 导入 */}
          <div className="qj-action-block">
            <div className="qj-action-head">
              <span className="qj-action-icon import" aria-hidden>
                <Upload size={15} />
              </span>
              <div>
                <div className="qj-action-title">导入并恢复数据</div>
                <div className="qj-action-sub">覆盖当前数据；恢复前会自动备份</div>
              </div>
            </div>
            <div className="qj-action-desc">
              选择增量索引 .qjdelta 或之前导出的 <code className="qj-code">.qjpack</code> / <code className="qj-code">.zip</code>{' '}
              数据包，恢复全部内容。恢复会<b>覆盖当前数据</b>；系统会先把当前数据自动备份到当前备份位置，恢复完成后界面立即刷新。
            </div>
            <div className="qj-action-btns">
              <button
                type="button"
                className="btn"
                onClick={() => setConfirmImport(true)}
                disabled={importing || exporting}
              >
                {importing ? <Loader2 size={14} className="qj-spin" /> : <Upload size={14} />}
                {importing ? '正在恢复…' : '导入并恢复数据'}
              </button>
            </div>
            {lastRestore && (
              <div className="qj-result">
                <CheckCircle2 size={14} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div>最近恢复：{fmtFullDateTime(lastRestore.at)}</div>
                  <div>{lastRestore.text}</div>
                </div>
              </div>
            )}
            {lastError && (
              <div className="qj-result error">
                <AlertTriangle size={14} />
                <div className="grow" style={{ minWidth: 0 }}>
                  恢复失败：{lastError}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="qj-tip">
        <ShieldCheck size={13} />
        <span>
          恢复时主进程会把当前数据先备份到当前备份位置的 <code className="qj-code">pre-restore-*</code>{' '}
          目录（自动备份最多保留最近 8 份）；如果选错了数据包，可在备份位置对应的目录中找到恢复前的 data.json 与素材。
        </span>
      </div>

      <ConfirmDialog
        open={confirmImport}
        title="恢复数据包并覆盖当前数据？"
        danger
        confirmText="选择数据包并恢复"
        cancelText="取消"
        onConfirm={() => void doImport()}
        onClose={() => setConfirmImport(false)}
        message={
          <div className="col" style={{ gap: 8 }}>
            <div>
              恢复会用数据包中的内容<b>替换</b>当前全部数据：笔记、文件夹、电子书、课程表、提醒、设置与背景素材。
            </div>
            <div>
              恢复前，Z-study 会先把当前数据自动备份到当前备份位置（可在上方「备份位置」选择 C 盘或 D
              盘）；如果选错数据包，可以从中找回。
            </div>
            <div>
              点击下方按钮后会弹出系统文件选择窗口，请选择 <code className="qj-code">.qjpack</code> 或{' '}
              <code className="qj-code">.zip</code> 数据包。
            </div>
          </div>
        }
      />
    </SettingsSection>
  );
}
