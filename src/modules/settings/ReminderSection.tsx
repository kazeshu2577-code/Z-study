/* 设置 · 提醒与后台：通知、关闭到托盘、开机自启动、测试通知与错过提醒说明 */

import { useEffect, useState } from 'react';
import { Bell, BellRing, Loader2, Minimize2, Power, Send } from 'lucide-react';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import type { ReminderSettings } from '../../types';
import { SettingRow, SettingsSection, ToggleRow } from './controls';
import { errText } from './helpers';

export default function ReminderSection() {
  const reminders = useApp((s) => s.data.settings.reminders);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const [testing, setTesting] = useState(false);

  // 挂载时把持久化的设置同步给主进程（配置恢复 / 首次进入设置页时兜底）
  useEffect(() => {
    const cur = useApp.getState().data.settings.reminders;
    void api()
      .setCloseToTray(cur.closeToTray)
      .catch(() => undefined);
    void api()
      .setAutoLaunch(cur.autoLaunch)
      .catch(() => undefined);
  }, []);

  const patch = (p: Partial<ReminderSettings>) => {
    updateData((d) => {
      Object.assign(d.settings.reminders, p);
    });
  };

  const toggleCloseToTray = async (on: boolean) => {
    patch({ closeToTray: on });
    try {
      await api().setCloseToTray(on);
    } catch (e) {
      toast(`设置已保存，但同步到后台失败：${errText(e)}`, 'warning');
    }
  };

  const toggleAutoLaunch = async (on: boolean) => {
    patch({ autoLaunch: on });
    try {
      await api().setAutoLaunch(on);
    } catch (e) {
      toast(`设置已保存，但开机自启动设置失败：${errText(e)}`, 'warning');
    }
  };

  const testNotification = async () => {
    if (testing) return;
    setTesting(true);
    try {
      // 主进程返回 Notification.isSupported()；api.ts 类型为 void，这里按 unknown 读取
      const res: unknown = await api().testNotification();
      if (res === false) {
        toast('当前系统不支持桌面通知，请检查系统通知设置', 'warning');
      } else {
        toast('测试通知已发送，请留意系统通知区域', 'success');
      }
    } catch (e) {
      toast(`发送测试通知失败：${errText(e)}`, 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <SettingsSection
      id="reminders"
      icon={<BellRing size={17} />}
      title="提醒与后台"
      desc="通知、托盘常驻与开机自启动"
    >
      <div className="card pad qj-card">
        <div className="qj-rows">
          <ToggleRow
            icon={<BellRing size={15} />}
            label="系统通知"
            desc="提醒到点、学习任务倒计时结束时弹出系统通知；关闭后仍会记录，但不再弹出系统通知。"
            checked={reminders.notify}
            onChange={(v) => patch({ notify: v })}
          />
          <ToggleRow
            icon={<Minimize2 size={15} />}
            label="关闭窗口时最小化到托盘"
            desc="点关闭按钮不退出应用，而是收起到系统托盘、继续守护提醒；从托盘菜单选择「退出 Z-study」才会真正退出。"
            checked={reminders.closeToTray}
            onChange={(v) => void toggleCloseToTray(v)}
          />
          <ToggleRow
            icon={<Power size={15} />}
            label="开机自动启动"
            desc="开机后在后台启动并最小化到托盘（不弹出窗口），继续运行提醒调度。"
            checked={reminders.autoLaunch}
            onChange={(v) => void toggleAutoLaunch(v)}
          />
          <SettingRow
            icon={<Send size={15} />}
            label="测试通知"
            desc="发送一条系统通知，确认通知渠道与后台提醒工作正常。"
          >
            <button
              type="button"
              className="btn sm"
              onClick={() => void testNotification()}
              disabled={testing}
            >
              {testing ? <Loader2 size={13} className="qj-spin" /> : <Send size={13} />}
              {testing ? '发送中…' : '发送测试通知'}
            </button>
          </SettingRow>
        </div>
      </div>

      <div className="qj-tip">
        <Bell size={13} />
        <span>
          <b>错过的提醒不会消失：</b>应用未运行或电脑休眠期间到期的提醒，会在重新打开 Z-study 时标记为「已错过」，并在首页与「提醒」页提示你处理（补做、稍后提醒或标记完成）。Z-study 不会安装常驻系统服务，保持应用运行或最小化到托盘即可持续提醒。学习任务倒计时归零时会自动记录，并弹出「学习任务时间到」的系统通知和应用内提示；即使窗口收起到托盘也会准时触发。
        </span>
      </div>
    </SettingsSection>
  );
}
