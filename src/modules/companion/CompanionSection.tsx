import { useEffect, useState } from 'react';
import { Waves, RotateCcw, FolderPlus, Trash2, Check } from 'lucide-react';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import { SettingsSection, ToggleRow, SettingRow } from '../settings/controls';
import { prefs } from './model';
import { change, summon } from './actions';
import { BUILTIN_PACK_ID, useCompanionPacks } from './packLoader';
import Scale from './Scale';
import { Still } from './Sprite';

export default function CompanionSection() {
  const p = prefs(useApp((s) => s.data.settings.companion));
  const { packs, activePack, refresh } = useCompanionPacks(p.packId);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem('zs.whale.settings')) {
      const frame = requestAnimationFrame(() => {
        sessionStorage.removeItem('zs.whale.settings');
        document.getElementById('qj-sec-companion')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  async function importPack() {
    if (importing) return;
    setImporting(true);
    try {
      const res = await api().companionImport?.();
      if (!res || res.canceled) return;
      if (!res.ok || !res.pack) {
        useApp.getState().toast(res.error || '角色包导入失败');
        return;
      }
      await refresh();
      change({ packId: res.pack.id, enabled: true, docked: 'none' });
      useApp.getState().toast(`已导入角色包「${res.pack.name}」（${res.pack.poseCount || 0} 组动作）`);
    } finally {
      setImporting(false);
    }
  }

  async function removePack(packId: string, name: string) {
    const res = await api().companionRemove?.(packId);
    if (!res?.ok) {
      useApp.getState().toast(res?.error || '删除失败');
      return;
    }
    if ((p.packId || BUILTIN_PACK_ID) === packId) {
      change({ packId: BUILTIN_PACK_ID });
    }
    await refresh();
    useApp.getState().toast(`已移除自定义角色包「${name}」`);
  }

  return (
    <SettingsSection
      id="companion"
      title="学习陪伴"
      icon={<Waves size={18} />}
      desc="大肥鱼只在 Z-study 内出现。招手、翻书、写字、抱鲸、庆祝、吃点心和打盹使用离线透明动画，开启减少动效后改用静态立绘。"
    >
      <div className="whale-profile">
        <div className="whale-portrait">
          <Still pose="hello" packId={p.packId} />
        </div>
        <div>
          <strong>{activePack.name}</strong>
          <span>
            {activePack.subtitle || 'Q 版蓝鲸女仆'} · {activePack.poseCount || Object.keys(activePack.poses).length}{' '}
            组动作
          </span>
          <p>
            轻抚头顶可触发摸头互动，单击互动、连戳会害羞或嘟嘴。专注计时期间脚下会亮起环形进度光环，双击查看今日进度与连续打卡天数。
          </p>
          <div className="whale-settings-actions">
            <button className="btn sm" onClick={() => summon('hello')}>
              唤回大肥鱼
            </button>
            <button className="btn sm ghost" onClick={() => summon('reset')}>
              <RotateCcw size={13} />
              恢复位置
            </button>
            <button className="btn sm ghost" disabled={importing} onClick={importPack}>
              <FolderPlus size={13} />
              {importing ? '导入中…' : '导入 WebM / 立绘包'}
            </button>
          </div>
        </div>
      </div>

      {packs.length > 1 && (
        <SettingRow label="当前形象包" desc="可随时在内置高精大肥鱼与导入的透明 WebM 角色包之间切换。">
          <div className="whale-pack-list">
            {packs.map((pack) => {
              const selected = activePack.id === pack.id;
              return (
                <div key={pack.id} className={'whale-pack-pill' + (selected ? ' active' : '')}>
                  <button
                    type="button"
                    className="whale-pack-pick"
                    onClick={() => change({ packId: pack.id })}
                  >
                    {selected && <Check size={13} />}
                    <span>{pack.name}</span>
                    <em>{pack.kind === 'video' ? 'WebM' : '2.5D'}</em>
                  </button>
                  {!pack.builtin && (
                    <button
                      type="button"
                      className="whale-pack-del"
                      title="删除角色包"
                      aria-label={'删除' + pack.name}
                      onClick={() => void removePack(pack.id, pack.name)}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </SettingRow>
      )}

      <ToggleRow
        label="显示学习陪伴"
        desc="关闭后停止动画与文字提醒。"
        checked={p.enabled}
        onChange={(enabled) => change({ enabled })}
      />
      <SettingRow label="角色大小" desc="拖动滑块或输入 40%–300%，按窗口大小自动适配。">
        <Scale value={p.size} />
      </SettingRow>
      <ToggleRow
        label="专注时安静陪读"
        desc="计时或专注模式下减少提醒，保留完成提示和主动互动。"
        checked={p.quietInFocus}
        onChange={(quietInFocus) => change({ quietInFocus })}
      />
      <ToggleRow
        label="深夜提醒"
        desc="23:30 到次日 05:00，最多提醒一次。"
        checked={p.lateNightCare}
        onChange={(lateNightCare) => change({ lateNightCare })}
      />
      <ToggleRow
        label="减少动效"
        desc="保留动作切换，停用呼吸与物理循环动画。"
        checked={p.reducedMotion}
        onChange={(reducedMotion) => change({ reducedMotion })}
      />
    </SettingsSection>
  );
}
