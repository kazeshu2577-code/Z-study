import CompanionSection from '../companion/CompanionSection'
import {Waves} from 'lucide-react'
import {Design} from '../../Studio'
/* 设置页：左侧分组锚点导航 + 卡片式分区；所有设置即时生效并自动保存 */

import { useEffect, useRef, useState } from 'react';
import {
  BellRing, CalendarDays, CheckCircle2, Database, Focus, Info, Loader2, Palette, RefreshCw,
  HardDrive, ShieldCheck, Type, Volume2,
} from 'lucide-react';
import { useApp } from '../../state/store';
import { api, type RuntimeInfo } from '../../lib/api';
import { classNames } from '../../components/ui';
import AppearanceSection from './AppearanceSection';
import FocusSection from './FocusSection';
import EditorSection from './EditorSection';
import SpeechSection from './SpeechSection';
import RuntimeSection from './RuntimeSection';
import ReminderSection from './ReminderSection';
import DataSection from './DataSection';
import SyncSection from './SyncSection';
import TimetableSection from './TimetableSection';
import AboutSection from './AboutSection';
import './settings.css';

const SECTIONS = [
  {key:'desk', label:'工作区',icon:Focus},
  { key: 'appearance', label: '外观', icon: Palette },
  { key: 'focus', label: '专注模式', icon: Focus },
  { key: 'editor', label: '编辑器', icon: Type },
  { key: 'companion', label: '学习陪伴', icon: Waves },
  { key: 'speech', label: '声音设置', icon: Volume2 },
  { key: 'runtime', label: '运行环境', icon: HardDrive },
  { key: 'reminders', label: '提醒与后台', icon: BellRing },
  { key: 'data', label: '数据与备份', icon: Database },
  { key: 'sync', label: '多端同步', icon: RefreshCw },
  { key: 'timetable', label: '课程表', icon: CalendarDays },
  { key: 'about', label: '关于', icon: Info },
] as const;

type SectionKey = (typeof SECTIONS)[number]['key'];

import Desk51 from './Desk51'
import {ModeSwitch,usePro} from '../../Mode'
import {lazy,Suspense} from 'react'
const Exchange=lazy(()=>import('../../Lab').then(m=>({default:m.Exchange})))
const Models=lazy(()=>import('../../Lab').then(m=>({default:m.Models})))
export default function SettingsView() {
  const pro=usePro()
  const [filter,setFilter]=useState("")
  const saveState = useApp((s) => s.saveState);
  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const [active, setActive] = useState<SectionKey>('desk');
  const rootRef = useRef<HTMLDivElement | null>(null);

  /* 读取应用版本 / 数据目录 / 平台等运行时信息 */
  useEffect(() => {
    let alive = true;
    api()
      .getRuntime()
      .then((r) => {
        if (alive) setRuntime(r);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  /* 滚动监听：高亮当前分区 */
  useEffect(() => {
    const root = rootRef.current?.closest('.content') as HTMLElement | null;
    if (!root) return;
    let raf = 0;
    const compute = () => {
      raf = 0;
      const atBottom = root.scrollTop + root.clientHeight >= root.scrollHeight - 14;
      if (atBottom) {
        setActive(SECTIONS[SECTIONS.length - 1].key);
        return;
      }
      const line = root.getBoundingClientRect().top + 112;
      let cur: SectionKey = SECTIONS[0].key;
      for (const s of SECTIONS) {
        const el = document.getElementById(`qj-sec-${s.key}`);
        const target=el?.closest('details')||el
        if (target && target.getBoundingClientRect().top <= line) cur = s.key;
      }
      setActive(cur);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(compute);
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    compute();
    const t = window.setTimeout(compute, 140);
    return () => {
      root.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.clearTimeout(t);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const goTo = (key: SectionKey) => {
    setActive(key);
    const el = document.getElementById(`qj-sec-${key}`);
    if (!el) return;
    const group=el.closest('details')
    if(group)group.open=true
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (group||el).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="page qj-settings" ref={rootRef}><Design/>
      <header className="qj-head rise">
        <div className="qj-head-main">
          <div className="qj-eyebrow">设置 · PREFERENCES</div>
          <h2 className="page-title">把书桌，调成你喜欢的样子。</h2>
          <div className="page-sub">
            选择界面模式，管理外观、声音与数据。更改会保存在本机。
          </div>
        </div>
        <div className="qj-head-meta">
          <span className={classNames('qj-save-chip', saveState === 'saving' && 'saving')}>
            {saveState === 'saving' ? (
              <Loader2 size={13} className="qj-spin" />
            ) : (
              <CheckCircle2 size={13} />
            )}
            {saveState === 'saving' ? '正在保存…' : saveState === 'saved' ? '已自动保存' : '更改即时生效'}
          </span>
          {runtime?.appVersion ? <span className="qj-meta-chip">v{runtime.appVersion}</span> : null}
          <span className="qj-meta-chip">
            <ShieldCheck size={12} /> 本地优先
          </span>
        </div>
      </header>

      <div className="qj-layout">
        <aside className="qj-nav card" aria-label="设置分区导航">
          <input className="input" placeholder="搜索设置" value={filter} onChange={e=>setFilter(e.target.value)}/>
          <nav className="qj-nav-list">
            {SECTIONS.filter(s=>pro||s.key!=="runtime").filter(s=>!filter||s.label.includes(filter)||document.getElementById("qj-sec-"+s.key)?.textContent?.toLowerCase().includes(filter.toLowerCase())).map((s) => {
              const Icon = s.icon;
              const on = active === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  className={classNames('qj-nav-item', on && 'active')}
                  onClick={() => goTo(s.key)}
                  aria-current={on ? 'true' : undefined}
                >
                  <Icon size={15} strokeWidth={1.9} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="qj-nav-foot">
            <div className="qj-nav-foot-line">
              <span className="dot ok" /> 更改即时生效并自动保存
            </div>
            <div className="qj-nav-foot-line">
              <ShieldCheck size={12} /> 本地优先 · 数据在你手里
            </div>
          </div>
        </aside>

        <div className="qj-main">
          <section id="qj-sec-desk" className="card pad z-stack"><div className="row-between"><strong>界面模式</strong><ModeSwitch/></div><small>两种模式共用资料。专业模式增加导师、图谱、声音工作室和本地模型管理。</small><Desk51 pro={pro}/></section>
          <AppearanceSection />
          <FocusSection />
          <EditorSection />
          <CompanionSection />
          <SpeechSection />
          {pro&&<><details className="adv42 fold51"><summary>运行环境与组件安装</summary><RuntimeSection/></details><details className="adv42"><summary>本地模型 · Ollama</summary><Suspense fallback="加载中…"><Models/></Suspense></details></>}
          <ReminderSection />
          <DataSection runtime={runtime} /><details className="adv42"><summary>导入与导出 · 笔记、卡片与日历</summary><Suspense fallback="加载中…"><Exchange/></Suspense></details>
          <details className="adv42 fold51"><summary>多端同步 · 本地文件夹与网盘</summary><SyncSection /></details>
          <TimetableSection />
          <AboutSection runtime={runtime} />
        </div>
      </div>
    </div>
  );
}
