import { useSyncExternalStore, useState } from 'react';
import { useApp } from './state/store';
import type { ViewKey } from './types';
import './mode.css';
const key = 'zstudy.interface';
const advanced: ViewKey[] = ['atlas', 'sound', 'system'];
const initial = window.qj?.professionalDefault ? 'pro' : 'simple';
function selected() {
  return (localStorage.getItem(key) || initial) === 'pro';
}
function subscribe(cb: () => void) {
  window.addEventListener('interface-change', cb);
  return () => window.removeEventListener('interface-change', cb);
}
export function usePro() {
  return useSyncExternalStore(subscribe, selected);
}
export function allowed(v: ViewKey, pro = selected()) {
  return pro || !advanced.includes(v);
}
export function root(v: ViewKey): ViewKey {
  if (v === 'mistakes') return 'papers';
  if (v === 'atlas') return 'notes';
  if (v === 'lab') return 'home';
  if (v === 'sound' || v === 'system') return 'settings';
  if (v === 'reminders' || v === 'timetable') return 'subjects';
  return v;
}
export function ModeSwitch() {
  const pro = usePro();
  function choose(value: boolean) {
    if (value === pro) return;
    const s = useApp.getState();
    if (!allowed(s.view, value)) {
      if (!confirm('此页仅在专业模式显示。请先保存当前工作，继续切换将返回上级页面。')) return;
      s.setView(root(s.view));
    }
    localStorage.setItem(key, value ? 'pro' : 'simple');
    window.dispatchEvent(new Event('interface-change'));
  }
  return (
    <div className="modeTabs" role="group" aria-label="界面模式">
      {[false, true].map((v) => (
        <button
          type="button"
          key={String(v)}
          aria-pressed={v === pro}
          onClick={() => choose(v)}
          title={v ? '专业模式 · 导师、图谱、声纹和模型管理' : '简洁模式 · 日常阅读、问答与练习'}
        >
          {v ? '专业' : '简洁'}
        </button>
      ))}
    </div>
  );
}
const pages: Partial<Record<ViewKey, [ViewKey, string][]>> = {
  home: [
    ['home', '今日学习'],
    ['lab', '学习报告'],
  ],
  subjects: [
    ['subjects', '课程资料与计划'],
    ['timetable', '课程表'],
    ['reminders', '任务提醒'],
  ],
  papers: [
    ['papers', '我的试卷'],
    ['mistakes', '错题本'],
  ],
  notes: [
    ['notes', '笔记'],
    ['atlas', '知识图谱'],
  ],
  settings: [
    ['settings', '偏好设置'],
    ['system', '任务与隐私'],
    ['sound', '声音工作室'],
  ],
};
export function Sections({ view }: { view: ViewKey }) {
  const pro = usePro(),
    items = pages[root(view)]?.filter(([v]) => allowed(v, pro));
  if (!items || items.length < 2 || view === 'home') return null;
  return (
    <nav className="sub42" aria-label="页面切换">
      {items.map(([v, label]) => (
        <button
          key={v}
          aria-current={v === view ? 'page' : undefined}
          onClick={() => useApp.getState().setView(v)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
const tips: Partial<Record<ViewKey, string>> = {
  notes: '在空行输入 / 插入内容，输入 [[ 链接笔记，在预览中跳转。',
  papers: '点击 AI 生成试卷，选取资料后再确认发送。多份资料和原卷导入都在高级选项中。',
  mistakes: '客观错题连续重练答对两次后移入「已掌握」，可随时恢复练习。',
  subjects: '把笔记和书籍关联到科目，在课程表查看上课时间，在任务提醒安排提醒。',
  atlas: '按主题查看资料，切换到笔记链接查看双向链接。',
  sound: '先用短文本试听，再选择音色和导出格式。',
  lab: '选择时间范围，对照专注时长、复习次数与答题表现。',
};
export function Hint({ view }: { view: ViewKey }) {
  const [hidden, hide] = useState(() => !!localStorage.getItem('tip42.' + view));
  if (hidden || !tips[view]) return null;
  return (
    <div className="tip42">
      <span>{tips[view]}</span>
      <button
        className="btn sm ghost"
        onClick={() => {
          localStorage.setItem('tip42.' + view, '1');
          hide(true);
        }}
      >
        知道了
      </button>
    </div>
  );
}
