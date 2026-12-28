/* 设置 · 多端同步：网盘同步目录、自动同步、立即同步、清除同步与说明 */

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Cloud, Copy, FolderCog, FolderOpen, Loader2, RefreshCw,
  ShieldCheck, Trash2,
} from 'lucide-react';
import { useApp, flushPendingSave } from '../../state/store';
import { api } from '../../lib/api';
import { ConfirmDialog, classNames } from '../../components/ui';
import { SettingsSection, ToggleRow } from './controls';
import { copyText, errText, fmtFullDateTime } from './helpers';

interface MainSyncState {
  folder: string;
  lastSyncAt: number | null;
  lastResult: string;
}

const STEPS: Array<{ title: string; desc: string }> = [
  {
    title: '把同步文件夹设为网盘目录',
    desc: '在 OneDrive、百度网盘同步空间或坚果云里建一个文件夹，并确保网盘客户端在后台同步它。',
  },
  {
    title: '每台设备选择同一个文件夹',
    desc: '多端都指向这个目录后，任何一端保存的数据都会写入其中，再由网盘带到其他设备。',
  },
  {
    title: '逐条同步，笔记冲突保留两份',
    desc: '以最近同步为基准合并记录。同篇笔记同时编辑时保留副本，在「课程与资料」中对照。设备偏好独立，附件校验后补齐。请使用专属于 2.0 的同步目录。',
  },
  {
    title: '自动同步与手动同步',
    desc: '开启自动同步后，保存数据约 2.5 秒自动同步；主进程每 45 秒检查一次；也可以随时点「立即同步」。建议同一时间只在一台设备上编辑，避免两端同时写入。',
  },
];

export default function SyncSection() {
  const sync = useApp((s) => s.data.settings.sync);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  const [mainSync, setMainSync] = useState<MainSyncState | null>(null);
  const [picking, setPicking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  /** 刚更换/清除文件夹后，忽略主进程里旧的 lastSyncAt/lastResult，直到下一次同步完成 */
  const [suppressMain, setSuppressMain] = useState(false);

  const refresh = useCallback(async (): Promise<MainSyncState | null> => {
    try {
      const st = await api().getSyncState();
      const next: MainSyncState = {
        folder: st.folder || '',
        lastSyncAt: typeof st.lastSyncAt === 'number' ? st.lastSyncAt : null,
        lastResult: st.lastResult || '',
      };
      setMainSync(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  /** 把 master 主进程的 syncFolder 与 settings.sync.folder 对齐（本机配置优先，其次数据设置） */
  const reconcile = useCallback(async () => {
    const st = await refresh();
    if (!st) return;
    const cur = useApp.getState().data.settings.sync;
    const target = st.folder || cur.folder;
    if (!target) return;
    if (st.folder !== target) {
      try {
        await api().setSyncFolder(target);
      } catch {
        /* ignore */
      }
    }
    if (cur.folder !== target) {
      updateData((d) => {
        d.settings.sync.folder = target;
      });
    }
    if (st.folder !== target || cur.folder !== target) await refresh();
  }, [refresh, updateData]);

  useEffect(() => {
    void reconcile();
    let off: (() => void) | null = null;
    try {
      off = api().onDataChanged(() => {
        void refresh();
      });
    } catch {
      off = null;
    }
    const onRestored = () => {
      void reconcile();
    };
    window.addEventListener('qj:settings-restored', onRestored);
    // 主进程每 45 秒可能自动同步；打开设置页时定时刷新状态展示
    const timer = window.setInterval(() => {
      void refresh();
    }, 8000);
    return () => {
      window.removeEventListener('qj:settings-restored', onRestored);
      window.clearInterval(timer);
      if (off) off();
    };
  }, [reconcile, refresh]);

  // 同步文件夹是“本机路径”：以主进程配置为先，其次才是数据里记录的路径
  // （多端路径可能不同，拉取远端数据后不能把别的设备的路径当成本机路径）
  const folder = mainSync?.folder || sync.folder || '';
  const lastAt = folder
    ? suppressMain
      ? sync.lastSyncAt ?? null
      : mainSync?.lastSyncAt ?? sync.lastSyncAt ?? null
    : null;
  const lastResult = folder
    ? suppressMain
      ? sync.lastResult ?? ''
      : mainSync?.lastResult || sync.lastResult || ''
    : '';
  const lastFailed = !!lastResult && /失败/.test(lastResult);

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? `已复制${label}` : '复制失败，请手动选择路径复制', ok ? 'success' : 'warning');
  };

  const pickFolder = async () => {
    if (picking || syncing) return;
    setPicking(true);
    try {
      const picked = await api().pickFolder();
      if (!picked) return;
      const same = !!folder && picked === folder;
      if (!same) setSuppressMain(true);
      updateData((d) => {
        d.settings.sync.folder = picked;
        if (!same) {
          d.settings.sync.lastSyncAt = null;
          d.settings.sync.lastResult = undefined;
        }
      });
      // pickFolder 已由主进程写入 config；这里再保险同步一次
      try {
        await api().setSyncFolder(picked);
      } catch {
        /* ignore */
      }
      await refresh();
      toast(
        same ? '同步文件夹未变化' : '已设置同步文件夹，可点击「立即同步」开始',
        same ? 'info' : 'success',
      );
    } catch (e) {
      toast(`选择同步文件夹失败：${errText(e)}`, 'error');
    } finally {
      setPicking(false);
    }
  };

  const openSyncFolder = async () => {
    if (!folder) return;
    try {
      await api().openFolder(folder);
    } catch (e) {
      toast(`无法打开文件夹：${errText(e)}`, 'error');
    }
  };

  const setAuto = (on: boolean) => {
    updateData((d) => {
      d.settings.sync.auto = on;
    });
  };

  const doSync = async () => {
    if (syncing || picking || !folder) return;
    setSyncing(true);
    try {
      // 同步前把防抖中的改动落盘，避免主进程读到旧数据
      flushPendingSave();
      const r = await api().syncNow();
      // App handles data:changed once and retains any edits made while syncing.
      if (r.action === 'push' || r.action === 'pull' || r.action === 'error') {
        const resultText =
          r.action === 'error'
            ? `同步失败：${r.detail || '未知错误'}`
            : r.detail || (r.action === 'pull' ? '已合并远端记录' : '已把本地变更写入同步文件夹');
        updateData((d) => {
          d.settings.sync.lastSyncAt = r.at;
          d.settings.sync.lastResult = resultText;
        });
        setSuppressMain(false);
      }
      if (r.action === 'error') {
        toast(`同步失败：${r.detail || '未知错误'}`, 'error');
      } else if (r.action === 'pull') {
        toast(`同步完成：${r.detail || '已合并远端记录'}`, 'success');
      } else if (r.action === 'push') {
        toast(`同步完成：${r.detail || '已把本地变更写入同步文件夹'}`, 'success');
      } else {
        toast(r.detail || '两端已是最新，无需同步', 'info');
      }
      await refresh();
    } catch (e) {
      toast(`同步失败：${errText(e)}`, 'error');
      await refresh();
    } finally {
      setSyncing(false);
    }
  };

  const doClear = async () => {
    try {
      await api().setSyncFolder('');
      setSuppressMain(true);
      updateData((d) => {
        d.settings.sync.folder = '';
        d.settings.sync.auto = false;
        d.settings.sync.lastSyncAt = null;
        d.settings.sync.lastResult = undefined;
      });
      await refresh();
      toast('已清除同步设置，同步文件夹里的文件不会被删除', 'success');
    } catch (e) {
      toast(`清除同步失败：${errText(e)}`, 'error');
    }
  };

  return (
    <SettingsSection
      id="sync"
      icon={<RefreshCw size={17} />}
      title="多端同步"
      desc="借网盘同步目录，让多台设备共享同一份 Z-study 数据"
    >
      <div className="card pad qj-card">
        {folder ? (
          <>
            <div className="qj-path-box">
              <div className="qj-path-icon" aria-hidden>
                <Cloud size={16} />
              </div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="qj-path-label">同步文件夹</div>
                <div className="qj-path">{folder}</div>
              </div>
              <div className="qj-path-actions">
                <button
                  type="button"
                  className="icon-btn sm"
                  title="复制路径"
                  onClick={() => void handleCopy(folder, '同步文件夹路径')}
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void openSyncFolder()}
                  title="在文件管理器中打开"
                >
                  <FolderOpen size={13} /> 打开
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void pickFolder()}
                  disabled={picking || syncing}
                  title="更换同步文件夹"
                >
                  {picking ? <Loader2 size={13} className="qj-spin" /> : <FolderCog size={13} />} 更换
                </button>
              </div>
            </div>

            <div className="qj-rows qj-sync-rows">
              <ToggleRow
                icon={<RefreshCw size={15} />}
                label="自动同步"
                desc="开启后，保存数据约 2.5 秒自动同步一次；主进程也会每 45 秒检查同步文件夹（逐条合并，同一篇笔记有两份改动时保留副本）。关闭后仍可用「立即同步」手动执行。"
                checked={sync.auto}
                onChange={setAuto}
              />
            </div>

            <div
              className={classNames(
                'qj-sync-status',
                syncing ? 'busy' : lastAt ? (lastFailed ? 'error' : 'ok') : '',
              )}
            >
              <div className="qj-sync-status-icon" aria-hidden>
                {syncing ? (
                  <Loader2 size={16} className="qj-spin" />
                ) : lastFailed ? (
                  <AlertTriangle size={16} />
                ) : lastAt ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <RefreshCw size={16} />
                )}
              </div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="qj-sync-status-title">
                  {syncing ? '正在同步…' : lastAt ? '上次同步' : '尚未同步'}
                  {lastAt && !syncing && <span className="qj-sync-time">{fmtFullDateTime(lastAt)}</span>}
                  {lastAt && !syncing && (
                    <span className={classNames('badge', lastFailed ? 'danger' : 'ok')}>
                      {lastFailed ? '失败' : '已同步'}
                    </span>
                  )}
                </div>
                <div className="qj-sync-status-detail">
                  {syncing
                    ? '正在比较本机与同步文件夹里的 data.json 更新时间…'
                    : lastResult ||
                      (lastAt
                        ? '同步已完成。'
                        : '还没有同步记录；点击「立即同步」把本机数据写入同步文件夹。')}
                </div>
              </div>
            </div>

            <div className="qj-action-btns qj-sync-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => void doSync()}
                disabled={syncing || picking}
              >
                {syncing ? <Loader2 size={14} className="qj-spin" /> : <RefreshCw size={14} />}
                {syncing ? '正在同步…' : '立即同步'}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setConfirmClear(true)}
                disabled={syncing}
              >
                <Trash2 size={14} /> 清除同步
              </button>
              <span className="qj-sync-hint">同步前会先把待保存的改动落盘；拉取远端前会自动备份当前数据。</span>
            </div>
          </>
        ) : (
          <div className="qj-sync-empty">
            <div className="qj-sync-empty-icon" aria-hidden>
              <Cloud size={22} />
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="qj-sync-empty-title">尚未配置同步文件夹</div>
              <div className="qj-sync-empty-desc">
                推荐把同步文件夹设为网盘同步目录（如 OneDrive、百度网盘同步空间、坚果云）。在每台设备上选择同一个文件夹，Z-study 会通过它保持一致。
              </div>
            </div>
            <button
              type="button"
              className="btn primary"
              onClick={() => void pickFolder()}
              disabled={picking}
            >
              {picking ? <Loader2 size={14} className="qj-spin" /> : <FolderOpen size={14} />}
              {picking ? '正在选择…' : '选择同步文件夹'}
            </button>
          </div>
        )}
      </div>

      <div className="card pad qj-card qj-sync-guide">
        <div className="qj-subhead">
          <Cloud size={14} /> 同步是怎么工作的
        </div>
        <div className="qj-sync-steps">
          {STEPS.map((s, i) => (
            <div key={s.title} className="qj-sync-step">
              <span className="qj-step-num" aria-hidden>
                {i + 1}
              </span>
              <div>
                <b>{s.title}</b>
                <p>{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="qj-tip">
          <ShieldCheck size={13} />
          <span>
            同步文件由你选择的网盘负责传输，Z-study 不会上传任何数据到自己的服务器。首次设置后建议先点一次「立即同步」，再到另一台设备上选择同一文件夹并同步。
          </span>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="清除同步设置？"
        danger
        confirmText="清除同步"
        cancelText="保留"
        onConfirm={() => void doClear()}
        onClose={() => setConfirmClear(false)}
        message={
          <div className="col" style={{ gap: 8 }}>
            <div>将解除本机与同步文件夹的关联，并关闭自动同步。</div>
            <div>
              <b>不会删除</b>同步文件夹里的数据，也不会影响本机数据；之后可以重新选择文件夹。
            </div>
          </div>
        }
      />
    </SettingsSection>
  );
}
