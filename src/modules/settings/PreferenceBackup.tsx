import { useState } from 'react';
import { useApp } from '../../state/store';
import { uid } from '../../lib/logic';
import { ConfirmDialog } from '../../components/ui';

const keys = [
  'z4.profile',
  'z4.memories',
  'z4.templates',
  'z3.lexicon',
  'z3.fsrs',
  'zstudy.daily.new',
  'zstudy.daily.review',
];
function valid(k: string, value: string) {
  if (typeof value !== 'string' || value.length > 500000) return false;
  if (k === 'z3.lexicon') return true;
  if (k === 'z3.fsrs') return ['on', 'off'].includes(value);
  if (k.startsWith('zstudy.daily.')) return /^\d{1,4}$/.test(value);
  try {
    const v = JSON.parse(value);
    if (k === 'z4.profile') return typeof v === 'string';
    if (k === 'z4.memories') return Array.isArray(v) && v.every((x) => typeof x === 'string');
    return k === 'z4.templates' && Array.isArray(v) && v.every((item) => typeof item?.name === 'string');
  } catch {
    return false;
  }
}
export function PreferenceBackup() {
  const copies = useApp((s) => s.data.preferenceCopies);
  const update = useApp((s) => s.updateData),
    toast = useApp((s) => s.toast);
  const [action, setAction] = useState<{ type: 'restore' | 'delete'; id: string }>();
  const [privateInfo, setPrivateInfo] = useState(false);
  function save() {
    const values: Record<string, string> = {};
    for (const k of keys) {
      if (!privateInfo && (k === 'z4.profile' || k === 'z4.memories')) continue;
      const v = localStorage.getItem(k);
      if (v !== null && valid(k, v)) values[k] = v;
    }
    if (!Object.keys(values).length) return toast('尚未设置可备份的学习偏好');
    const copy = { id: uid('pref'), updatedAt: Date.now(), values };
    update((d) => {
      (d.preferenceCopies ??= []).unshift(copy);
    });
    toast('偏好副本已加入资料库，导出数据包时会一起保存', 'success');
  }
  function confirm() {
    const copy = copies?.find((c) => c.id === action?.id);
    setAction(undefined);
    if (!copy) return;
    if (action?.type === 'delete') {
      update((d) => {
        d.preferenceCopies = d.preferenceCopies?.filter((c) => c.id !== copy.id);
      });
      return;
    }
    const chosen = keys.filter((k) => Object.hasOwn(copy.values, k));
    if (!chosen.length || chosen.some((k) => !valid(k, copy.values[k])))
      return toast('副本无效，未应用', 'error');
    const old = chosen.map((k) => localStorage.getItem(k));
    try {
      chosen.forEach((k) => localStorage.setItem(k, copy.values[k]));
      toast('已应用学习偏好，重新进入对应功能即可查看', 'success');
    } catch {
      chosen.forEach((k, i) =>
        old[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, old[i]!),
      );
      toast('本机空间不足，未应用', 'error');
    }
  }
  return (
    <details className="note30">
      <summary>学习偏好备份 · {copies?.length || 0} 份</summary>
      <p>
        将当前发音词典、组卷模板、复习调度与每日上限保存为副本，随完整数据包和文件夹同步。更改设置后可再存一份。密钥、对话记录和硬件设置不包含在内。
      </p>
      <div className="z-row">
        <label>
          <input type="checkbox" checked={privateInfo} onChange={(e) => setPrivateInfo(e.target.checked)} />{' '}
          同时包含私人导师的学习档案和记忆
        </label>
        <button className="btn sm" onClick={save}>
          保存当前偏好
        </button>
      </div>
      {copies?.map((copy) => (
        <div className="z-row" key={copy.id}>
          {new Date(copy.updatedAt).toLocaleString()} · {Object.keys(copy.values).length} 项{' '}
          {copy.values['z4.profile'] || copy.values['z4.memories'] ? '含导师资料' : ''}
          <button className="btn sm" onClick={() => setAction({ id: copy.id, type: 'restore' })}>
            应用
          </button>
          <button className="btn sm" onClick={() => setAction({ id: copy.id, type: 'delete' })}>
            移除
          </button>
        </div>
      ))}
      {action && (
        <ConfirmDialog
          open
          title={action.type === 'delete' ? '移除偏好副本？' : '应用这份偏好？'}
          message={
            action.type === 'delete'
              ? '已导出的备份和本机正在用的设置会保留。'
              : '副本包含的项目将替换这台电脑上的对应设置。其余项目保持不变。'
          }
          onClose={() => setAction(undefined)}
          onConfirm={confirm}
          confirmText={action.type === 'delete' ? '移除' : '应用'}
        />
      )}
    </details>
  );
}
