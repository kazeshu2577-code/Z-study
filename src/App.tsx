import Companion from './modules/companion/Companion';
import { Suspense,lazy } from 'react';
import { WorkArea,Tools4 } from './WorkArea';
import { AudioLines,GraduationCap,Activity } from 'lucide-react';
import { ModeSwitch,Sections,Hint,usePro,allowed,root } from './Mode';
import { useDeskTools, resumeEnabled } from './lib/desk51';
import './desk51.css';
import { Rail,Atlas,Commands } from './Studio';
import { Mistakes } from './Practice';
import { Network,BookX } from 'lucide-react';
import { useEffect,useMemo,useRef,useState } from 'react';
import {
Home,
NotebookPen,
BookOpen,
CalendarDays,
BellRing,
Settings as SettingsIcon,
Sun,
Moon,
Focus,
Minimize2,
Sparkles,
Clock,
Search,
ClipboardList,
} from 'lucide-react';
import { useApp } from './state/store';
import { api,assetUrlById } from './lib/api';
import { applyTheme } from './lib/hooks';
import { ToastHost,classNames } from './components/ui';
import { fmtDateTime,weekdayIndex } from './lib/logic';
import { Layers,Library,ChartColumn } from 'lucide-react';
import { Review,Subjects,StudyHost } from './Learning';
import type { Source } from './types';
import HomeView from './modules/home/HomeView';
import OnboardingDialog from './modules/guide/OnboardingDialog';
import QuickNoteDialog from './modules/notes/QuickNoteDialog';
import type { ExamGenRequest } from './ExamGenDialog';
import brandIcon from '../build/icon.png';
const Sound = lazy(() => import('./Sound'));
const System4 = lazy(() => import('./System4'));
const Lab = lazy(() => import('./Lab'));
const NotesView = lazy(() => import('./modules/notes/NotesView'));
const BooksView = lazy(() => import('./modules/books/BooksView'));
const TimetableView = lazy(() => import('./modules/timetable/TimetableView'));
const RemindersView = lazy(() => import('./modules/reminders/RemindersView'));
const SettingsView = lazy(() => import('./modules/settings/SettingsView'));
const ManualDialog = lazy(() => import('./modules/guide/ManualDialog'));
const GlobalSearch = lazy(() => import('./modules/search/GlobalSearch'));
const AiAssistantDialog = lazy(() => import('./modules/ai/AiAssistantDialog'));
const PapersView = lazy(() => import('./PapersView'));
const ExamGenDialog = lazy(() => import('./ExamGenDialog'));
const SceneBackground = lazy(() => import('./components/SceneBackground'));

const NAV = [
  { key: 'home', label: '今日学习', icon: Home, title: '今日学习', crumb: '学习中心' },
  { key: 'mentor', label: 'AI 助手', icon: GraduationCap, title: 'AI 助手', crumb: '资料问答与费曼练习' },
  { key: 'sound', label: '声音工作室', icon: AudioLines, title: '声音工作室', crumb: '编排与导出' },
  { key: 'system', label: '任务与隐私', icon: Activity, title: '任务与隐私', crumb: '资源与恢复' },
  { key: 'review', label: '间隔复习', icon: Layers, title: '间隔复习', crumb: '主动回忆与错题' },
  { key: 'papers', label: '试卷与错题', icon: ClipboardList, title: '试卷与错题', crumb: '出卷 · 作答 · 重练' },
  { key: 'mistakes', label: '错题本', icon: BookX, title: '错题本', crumb: '历次失分与独立重练' },
  { key: 'atlas', label: '知识图谱', icon: Network, title: '知识图谱', crumb: '资料与知识关联' },
  { key: 'subjects', label: '课程与计划', icon: Library, title: '课程与计划', crumb: '学习计划与复盘' },
  { key: 'lab', label: '学习报告', icon: ChartColumn, title: '学习报告', crumb: '学习趋势与复盘' },
  { key: 'notes', label: '笔记', icon: NotebookPen, title: '笔记', crumb: 'Markdown 笔记与文件夹' },
  { key: 'books', label: '电子书', icon: BookOpen, title: '电子书', crumb: '书库与内置阅读器' },
  { key: 'timetable', label: '课程表', icon: CalendarDays, title: '课程表', crumb: '周课表与冲突提醒' },
  { key: 'reminders', label: '提醒', icon: BellRing, title: '提醒', crumb: '学习任务与提醒' },
  { key: 'settings', label: '设置', icon: SettingsIcon, title: '设置', crumb: '外观 · 数据 · 同步' },
] as const;

/* ---------------- 背景层 ---------------- */

function BackgroundLayer() {
  const bg = useApp((s) => s.data.settings.background);
  const assets = useApp((s) => s.data.assets);
  const focusMode = useApp((s) => s.data.settings.focusMode);
  const focusCfg = useApp((s) => s.data.settings.focus);
  const [visible, V] = useState(!document.hidden);
  const [lite, Lite] = useState<boolean | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const savedTime = useRef(0);
  useEffect(() => {
    let active = true;
    api()
      .graphics4()
      .then((s) => Lite(s.active === '轻量'));
    const apply = () => {
      const value = active && !document.hidden;
      if (!value && videoRef.current) savedTime.current = videoRef.current.currentTime;
      V(value);
    };
    const off = api().visible4((value) => {
      active = value;
      apply();
    });
    document.addEventListener('visibilitychange', apply);
    return () => {
      off();
      document.removeEventListener('visibilitychange', apply);
    };
  }, []);
  const url = bg.kind === 'none' ? '' : assetUrlById(assets, bg.assetId);
  const on = !!url && visible && lite !== null;
  const isScene = bg.kind === 'video' && !!bg.sceneRealtime;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (lite || (focusMode && focusCfg.pauseMedia)) v.pause();
    else void v.play().catch(() => undefined);
  }, [focusMode, focusCfg.pauseMedia, bg.kind, url, on, lite]);

  let scrim = bg.overlayOpacity;
  if (bg.autoContrast && typeof bg.luminance === 'number') {
    // 自动对比度：亮图加浓遮罩，暗图适度减轻
    scrim = Math.min(0.74, Math.max(0.16, 0.2 + bg.luminance * 0.44));
  }
  if (focusMode && focusCfg.dimBackground) scrim = Math.min(0.86, scrim + 0.12);
  const blur = bg.blur + (focusMode && focusCfg.dimBackground ? 5 : 0);
  const pos = bg.position === 'top' ? 'center top' : bg.position === 'bottom' ? 'center bottom' : 'center';

  return (
    <div className={classNames('bg-layer', on && 'on')} aria-hidden>
      {on &&
        (isScene && !lite ? (
          <SceneBackground
            assetId={bg.assetId || ''}
            url={url}
            project={bg.sceneProject}
            paused={focusMode && focusCfg.pauseMedia}
            brightness={bg.brightness}
            fps={Number(bg.sceneFps) || 24}
          />
        ) : isScene ? null : bg.kind === 'video' ? (
          <video
            ref={videoRef}
            className="bg-media"
            src={url}
            onLoadedMetadata={(e) => {
              if (savedTime.current > 0 && savedTime.current < e.currentTarget.duration)
                e.currentTarget.currentTime = savedTime.current;
            }}
            autoPlay={lite === false}
            loop
            muted={bg.videoMuted !== false}
            playsInline
            style={{ filter: `brightness(${bg.brightness})`, objectPosition: pos }}
          />
        ) : (
          <img
            className="bg-media"
            src={url}
            alt=""
            style={{ filter: `brightness(${bg.brightness})`, objectPosition: pos }}
          />
        ))}
      <div
        className="bg-scrim"
        style={{
          background: `rgba(9, 13, 15, ${scrim.toFixed(3)})`,
          backdropFilter: blur > 0 ? `blur(${blur}px)` : undefined,
          WebkitBackdropFilter: blur > 0 ? `blur(${blur}px)` : undefined,
        }}
      />
      <div className="bg-vignette" style={{ opacity: on ? 0.75 : 0 }} />
    </div>
  );
}

/* ---------------- 应用外壳 ---------------- */

let booted = false;
let ipcBound = false;

export default function App() {
  const loaded = useApp((s) => s.loaded);
  const bootError = useApp((s) => s.bootError);
  const view = useApp((s) => s.view);
  const pro=usePro()
  useDeskTools(pro)
  const selectedNote = useApp(s=>s.selectedNoteId)
  useEffect(()=>api().onSession43(minutes=>{
   const store=useApp.getState()
   const now=Date.now()
   store.updateData(d=>{d.studySessions.unshift({id:'floating-'+now,title:'悬浮窗专注',startedAt:now-minutes*60000,endedAt:now,actualMinutes:minutes,plannedMinutes:minutes,completed:true,sourceType:'custom'})})
   if(store.data.settings.reminders.notify)void api().showNotification('专注完成',minutes+' 分钟已计入学习记录')
  }),[])
  useEffect(()=>{if(view==='mentor'){useApp.getState().setView('home');window.dispatchEvent(new CustomEvent('study:ask'))}},[view])
  useEffect(()=>{document.documentElement.dataset.interface=pro?'pro':'simple'},[pro])
  useEffect(()=>{if(!allowed(view,pro))useApp.getState().setView(root(view))},[view,pro])
  const data = useApp((s) => s.data);
  const setView = useApp((s) => s.setView);
  const toast = useApp((s) => s.toast);
  const toggleFocusMode = useApp((s) => s.toggleFocusMode);
  const saveState = useApp((s) => s.saveState);
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [manualOpen, setManualOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [commands, CommandsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [paperGen, setPaperGen] = useState<ExamGenRequest | null>(null);
  const [context, Context] = useState<{ source: Source; prompt: string }>();
  useEffect(() => {
    const open = (e: Event) => {
      Context((e as CustomEvent).detail);
      setAiOpen(true);
    };
    window.addEventListener('study:ask', open);
    return () => window.removeEventListener('study:ask', open);
  }, []);
  useEffect(() => {
    const open = (e: Event) => {
      const d = ((e as CustomEvent).detail || {}) as { source?: Source };
      setPaperGen({ ...(d.source ? { source: d.source } : {}) });
    };
    window.addEventListener('study:papergen', open);
    return () => window.removeEventListener('study:papergen', open);
  }, []);
  useEffect(() => {
    document.querySelector('.content')?.scrollTo(0, 0);
  }, [view]);
  const missingWarnedRef = useRef(false);

  const focusMode = data.settings.focusMode;
  const onboardingDone = data.settings.onboardingDone;
  const hasMediaBg = data.settings.background.kind !== 'none';
  const started = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    if (!started.current) {
      started.current = true;
      const v = localStorage.getItem('z3.view');
      const id = localStorage.getItem('z51.note');
      if(resumeEnabled() && onboardingDone && id && data.notes.some(n=>n.id===id&&!n.deletedAt)) useApp.getState().setSelectedNoteId(id);
      if (
        localStorage.getItem('z3.restore') === '1' &&
        onboardingDone && localStorage.getItem('z4.tour') &&
        NAV.some((n) => n.key === v && allowed(n.key,pro) && v!=='mentor') &&
        v !== view
      ) {
        setView(v as any);
        return;
      }
    }
    if (!onboardingOpen && resumeEnabled()) localStorage.setItem('z3.view', view);
  }, [view, loaded, onboardingOpen]);
  useEffect(()=>{
    if(loaded && !onboardingOpen && resumeEnabled() && selectedNote)localStorage.setItem('z51.note',selectedNote)
  },[selectedNote,loaded,onboardingOpen,view])
  const theme = data.settings.theme;
  const accent = data.settings.accent;
  const focusCfg = data.settings.focus;
  const sync = data.settings.sync;

  /* 启动 */
  useEffect(() => {
    if (booted) return;
    booted = true;
    void useApp.getState().init();
  }, []);

  /* IPC 事件 */
  useEffect(() => {
    if (ipcBound) return;
    ipcBound = true;
    const offReminder = api().onReminderDue((p) => {
      useApp.getState().notifyReminderFired(p);
      useApp.getState().toast(`⏰ 提醒：${p.title}`, 'info');
    });
    const offResume = api().onResume((p) => {
      useApp.getState().markMissed(p.from, p.to);
    });
    const offData = api().onDataChanged((p) => {
      if (p?.reason === 'sync') void useApp.getState().reloadFromDisk('sync');
    });
    const offFocus = api().onFocusToggle(() => useApp.getState().toggleFocusMode());
    const offQuickNote = api().onQuickNote(() => setQuickOpen(true));
    const offQuickSearch = api().onQuickSearch(() => setSearchOpen(true));
    return () => {
      offReminder();
      offResume();
      offData();
      offFocus();
      offQuickNote();
      offQuickSearch();
    };
  }, []);

  /* v1.1：运行环境缺失时自动提醒（每个会话一次） */
  useEffect(() => {
    if (!pro || !loaded || missingWarnedRef.current) return;
    missingWarnedRef.current = true;
    // 只做 existsSync 的轻量自检；完整占用统计（递归扫 9GB 目录）只在打开「设置 → 运行环境」时按需计算
    api()
      .runtimeQuickStatus()
      .then((st) => {
        if (st.missingCount > 0) {
          toast(`检测到 ${st.missingCount} 项运行环境未安装，可到 设置 → 运行环境 查看并安装`, 'warning');
        }
      })
      .catch(() => undefined);
  }, [pro, loaded, toast]);

  /* v1.2：离开电子书（或切换模块）时广播停止朗读，迟到的 OCR 结果也不会在退出后重新播放 */
  useEffect(() => {
    if (view === 'books') return;
    try {
      window.dispatchEvent(new Event('qj:stop-speech'));
    } catch {
      /* ignore */
    }
  }, [view]);

  /* 新手引导 / 使用说明：首次启动自动打开；之后可由 设置 → 关于 再次打开 */
  useEffect(() => {
    const openGuide = () => setOnboardingOpen(true);
    const openManual = () => setManualOpen(true);
    window.addEventListener('qj:open-onboarding', openGuide);
    window.addEventListener('qj:open-manual', openManual);
    return () => {
      window.removeEventListener('qj:open-onboarding', openGuide);
      window.removeEventListener('qj:open-manual', openManual);
    };
  }, []);

  useEffect(() => {
    if (loaded && !bootError && (!onboardingDone || !localStorage.getItem('z4.tour'))) setOnboardingOpen(true);
  }, [loaded, bootError, onboardingDone]);

  /* 主题 */
  useEffect(() => {
    return applyTheme(theme, accent);
  }, [theme, accent]);

  useEffect(() => {
    const m = window.matchMedia('(prefers-color-scheme: dark)');
    const h = () => setSysDark(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, []);

  /* 快捷键 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.quest30')) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === (localStorage.getItem('z3.cmd') || 'p') &&
        !document.querySelector('.modal-backdrop')
      ) {
        e.preventDefault();
        CommandsOpen(true);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        useApp.getState().toggleFocusMode();
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useApp.getState().setView('notes');
        setTimeout(() => window.dispatchEvent(new CustomEvent('qj:focus-search')), 80);
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickOpen(true);
        return;
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        const st = useApp.getState();
        if (st.data.settings.focusMode && !document.querySelector('.modal-backdrop')) {
          st.toggleFocusMode();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isDark = theme === 'dark' || (theme === 'auto' && sysDark);
  const activeNav = useMemo(() => NAV.find((n) => n.key === view) || NAV[0], [view]);
  const counts = useMemo(() => {
    const notes = data.notes.filter((n) => !n.deletedAt).length;
    const books = data.books.filter((b) => !b.deletedAt).length;
    const pendingReminders = data.reminders.filter((r) => !r.done).length;
    return {
      notes: notes || '',
      books: books || '',
      papers: data.papers?.length || '',
      courses: data.courses.length || '',
      reminders: pendingReminders || '',
    } as Record<string, string | number>;
  }, [data.notes, data.books, data.papers, data.courses, data.reminders]);

  const nextTheme = () => {
    useApp.getState().updateData((d) => {
      d.settings.theme = isDark ? 'light' : 'dark';
    });
  };

  const topbarHidden = focusMode && focusCfg.hideTopbar;
  const sidebarHidden = focusMode && focusCfg.hideSidebar;

  if (!loaded) {
    return (
      <div className="app-shell" data-focus="0">
        <div
          style={{
            margin: 'auto',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div className="brand-mark" style={{ width: 64, height: 64, borderRadius: 20 }}>
            <img src={brandIcon} alt="" />
          </div>
          <div className="serif" style={{ fontSize: 20, letterSpacing: '0.14em', color: 'var(--ink-2)' }}>
            Z-study
          </div>
          <div className="muted small">正在整理你的书桌…</div>
        </div>
        <ToastHost />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="app-shell">
        <div style={{ margin: 'auto', maxWidth: 520, textAlign: 'center' }}>
          <div className="page-title" style={{ marginBottom: 10 }}>
            启动遇到问题
          </div>
          <div className="notice danger" style={{ textAlign: 'left' }}>
            {bootError}
          </div>
          <button className="btn primary" style={{ marginTop: 16 }} onClick={() => location.reload()}>
            重新加载
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={classNames(
        'app-shell',
        focusMode && 'focus-mode',
        sidebarHidden && 'focus-hide-sidebar',
        topbarHidden && 'focus-hide-topbar',
        focusMode && focusCfg.dimBackground && 'focus-dim',
        hasMediaBg && 'has-media-bg',
      )}
      style={
        {
          '--accent': document.documentElement.style.getPropertyValue('--custom-accent') || undefined,
        } as React.CSSProperties
      }
    >
      <Suspense fallback={null}>
        <BackgroundLayer />
      </Suspense>

      {/* 侧边栏 */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <img src={brandIcon} alt="" />
          </div>
          <div className="brand-text">
            <div className="brand-name">Z-study</div>
            <div className="brand-sub">STUDIO　/　05</div>
          </div>
        </div>
        <ModeSwitch/><Rail items={NAV.filter(n=>['home','books','notes','mentor','review','papers','subjects','settings'].includes(n.key))} view={root(view)} counts={counts} />
        <div className="sidebar-spacer" />
        <div className="sidebar-foot">
          <div className="side-status" title="数据保存在本机数据目录，自动保存">
            <span
              className={classNames('dot', saveState === 'saved' && 'ok', saveState === 'saving' && 'warn')}
            />
            {saveState === 'saving' ? '保存中…' : saveState === 'saved' ? '已自动保存' : '本地优先存储'}
          </div>
          <button
            className="side-status"
            style={{ border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }}
            onClick={() => setView('settings')}
            title="同步设置"
          >
            <span className={classNames('dot', sync.folder && sync.auto ? 'ok' : sync.folder ? 'warn' : '')} />
            {sync.folder ? (sync.auto ? '自动同步已开启' : '同步已配置 · 手动') : '仅本机保存'}
          </button>
        </div>
      </aside>

      {/* 主区域 */}
      <div className="main">
        {!topbarHidden && (
          <header className="topbar">
            <div className="topbar-title">
              <h1>{activeNav.title}</h1>
              <span className="crumb">{activeNav.crumb}</span>
            </div>
            <div className="topbar-spacer" />
            <Tools4 />
            <button className="btn sm ghost pro42" onClick={() => CommandsOpen(true)} data-desk="commands" title="打开命令面板">
              命令　Ctrl ⇧ {(localStorage.getItem('z3.cmd') || 'p').toUpperCase()}
            </button>
            <button
              className="icon-btn pro42"
              onClick={() => setAiOpen(true)}
              title="AI 学习助手（总结 / 出题 / 解释）"
              data-desk="ai" aria-label="AI 学习助手"
            >
              <Sparkles size={17} />
            </button>
            <button
              className="icon-btn"
              onClick={() => setSearchOpen(true)}
              title="全局搜索 (Ctrl+Shift+K / Ctrl+Alt+K)"
              data-desk="search" aria-label="全局搜索"
            >
              <Search size={17} />
            </button>
            <button
              className="icon-btn"
              onClick={() => setQuickOpen(true)}
              title="快速笔记 (Ctrl+Alt+N)"
              data-desk="quick" aria-label="快速笔记"
            >
              <NotebookPen size={17} />
            </button>
            <span data-desk="date" className="topbar-date">{dateLabel()}</span>
            {focusMode ? (
              <button className="btn sm" onClick={toggleFocusMode} title="退出专注模式 (Esc)">
                <Minimize2 size={14} /> 退出专注
              </button>
            ) : (
              <button className="btn sm ghost" onClick={toggleFocusMode} title="专注模式 (Ctrl+Shift+F)">
                <Focus size={15} /> 专注
              </button>
            )}
            <button className="icon-btn" data-desk="theme" onClick={nextTheme} title={isDark ? '切换到浅色' : '切换到深色'}>
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </header>
        )}
        {!topbarHidden&&!onboardingOpen&&<><Sections view={view}/><Hint key={view} view={view}/></>}
        <WorkArea guide={onboardingOpen}>
          <main className="content">
            <div className="content-inner">
              <Suspense fallback={<div className="loading4">正在打开…</div>}>
                
                {view === 'sound' && <Sound />}
                {view === 'system' && <System4 />}
                {view === 'mistakes' && <Mistakes />}
                {view === 'atlas' && <Atlas />}
                {view === 'review' && <Review />}
                {view === 'papers' && <PapersView />}
                {view === 'subjects' && <Subjects />}
                {view === 'lab' && <Lab />}
                {view === 'home' && <HomeView />}
                {view === 'notes' && <NotesView />}
                {view === 'books' && <BooksView />}
                {view === 'timetable' && <TimetableView />}
                {view === 'reminders' && <RemindersView />}
                {view === 'settings' && <SettingsView />}
              </Suspense>
            </div>
          </main>
        </WorkArea>
      </div>

      <Companion guide={onboardingOpen} />
      {/* 专注模式悬浮元素 */}
      {focusMode && topbarHidden && (
        <button className="focus-exit" onClick={toggleFocusMode} title="退出专注模式 (Esc)">
          <Minimize2 size={14} /> 退出专注
        </button>
      )}
      {focusMode && (
        <div className="focus-chip">
          <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
          专注模式 ·{' '}
          {focusCfg.pauseMedia && data.settings.background.kind === 'video' ? '动态背景已暂停 · ' : ''}
          {fmtDateTime(Date.now())}
        </div>
      )}

      <StudyHost />
      <ToastHost />

      <Suspense fallback={null}>
        {commands && <Commands items={NAV.filter(n=>allowed(n.key,pro))} close={() => CommandsOpen(false)} />}
        {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} />}
        <QuickNoteDialog open={quickOpen} onClose={() => setQuickOpen(false)} />
        {aiOpen && (
          <AiAssistantDialog
            context={context}
            onClose={() => {
              setAiOpen(false);
              Context(undefined);
            }}
          />
        )}
        {paperGen && <ExamGenDialog request={paperGen} onClose={() => setPaperGen(null)} />}

        <OnboardingDialog
          open={onboardingOpen}
          onDone={() => {
            localStorage.setItem('z3.tour', 'done');
            localStorage.setItem('z4.tour', 'done');
            setOnboardingOpen(false);
            if (!useApp.getState().data.settings.onboardingDone) {
              useApp.getState().updateData((d) => {
                d.settings.onboardingDone = true;
              });
            }
          }}
          onOpenManual={() => setManualOpen(true)}
        />
        {manualOpen && (
          <ManualDialog
            open={manualOpen}
            onClose={() => setManualOpen(false)}
            onReplayOnboarding={() => {
              setManualOpen(false);
              setOnboardingOpen(true);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

function dateLabel(): string {
  const d = new Date();
  const wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  const hour = d.getHours();
  const greet =
    hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  void weekdayIndex;
  return `${greet} · ${d.getMonth() + 1}月${d.getDate()}日 周${wd}`;
}
