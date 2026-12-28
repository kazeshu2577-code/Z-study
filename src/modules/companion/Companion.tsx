import { memo, useLayoutEffect, useState, useEffect, useRef, type PointerEvent as ReactPointer } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenCheck,
  Clock3,
  Flame,
  PanelLeftClose,
  PanelRightClose,
  EyeOff,
  Timer,
  Settings2,
  Sparkles,
  Waves,
  X,
} from 'lucide-react';
import { useApp } from '../../state/store';
import { uid, ymd } from '../../lib/logic';
import { useEngine, useEnvironment } from './engine';
import Scale from './Scale';
import Sprite, { Still } from './Sprite';
import { change, summon } from './actions';
import {
  activeFocusRing,
  clamp,
  clickable,
  dropPosition,
  pickPhrase,
  position,
  prefs,
  QUICK_ACTIONS,
  studyStreak,
  type Pref,
  type Reaction,
} from './model';

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
function useBounds() {
  const [bounds, set] = useState(viewport);
  useEffect(() => {
    const update = () => set(viewport());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return bounds;
}

function useFocusRing(active: boolean) {
  const sessions = useApp((s) => s.data.studySessions);
  const running = sessions.some((s) => !s.endedAt && !s.pausedAt);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active || !running) return;
    const id = setInterval(() => tick((n) => (n + 1) % 100000), 1000);
    return () => clearInterval(id);
  }, [active, running]);
  return activeFocusRing(sessions, Date.now());
}

function Summary({ close }: { close: () => void }) {
  const data = useApp((s) => s.data);
  const today = ymd(Date.now());
  const active = data.studySessions.find((s) => !s.endedAt);
  const minutes = Math.round(
    data.studySessions.reduce(
      (n, s) =>
        ymd(s.startedAt) === today
          ? n +
            (s.actualMinutes ??
              (s.endedAt
                ? 0
                : Math.min(
                    s.plannedMinutes,
                    Math.max(0, (s.pausedAt || Date.now()) - s.startedAt - (s.pausedMs || 0)) / 60000,
                  )))
          : n,
      0,
    ),
  );
  const streak = studyStreak(data.studySessions, today);
  const cards = data.flashcards.filter((c) => !c.archived && c.dueAt <= Date.now()).length;
  const todayGoals = data.goals.filter((g) => !g.dismissed && g.day === today);
  const pending = todayGoals.find((g) => !g.done);

  function start() {
    close();
    const app = useApp.getState();
    if (app.data.studySessions.some((s) => !s.endedAt)) return;
    app.updateData((d) => {
      d.studySessions.unshift({
        id: uid('s'),
        title: '和大肥鱼一起专注',
        startedAt: Date.now(),
        plannedMinutes: 5,
        sourceType: 'custom',
      });
    });
  }

  return (
    <>
      {streak > 0 && (
        <div className="whale-streak-badge">
          <Flame size={12} />
          <span>连续陪伴打卡 {streak} 天</span>
        </div>
      )}
      <div className="whale-numbers">
        <span>
          <b>{minutes}</b> 分钟专注
        </span>
        <span>
          <b>
            {todayGoals.filter((x) => x.done).length}/{todayGoals.length}
          </b>{' '}
          今日任务
        </span>
        <span>
          <b>{cards}</b> 待复习
        </span>
      </div>
      <p>
        {active
          ? '计时中 · ' + active.title
          : pending
            ? '下一件事 · ' + pending.title
            : cards
              ? '有几张卡片等你回顾。'
              : streak >= 3
                ? `已经坚持 ${streak} 天啦，今天也一起稳稳推进！`
                : '现在想做点什么？'}
      </p>
      <div className="whale-primary">
        {!active && (
          <button onClick={start}>
            <Timer size={14} />
            专注 5 分钟
          </button>
        )}
        <button
          onClick={() => {
            close();
            useApp.getState().setView(cards ? 'review' : 'home');
          }}
        >
          <BookOpenCheck size={14} />
          {cards ? '去复习' : '今日学习'}
        </button>
      </div>
    </>
  );
}

type Drag = {
  id: number;
  startX: number;
  startY: number;
  left: number;
  top: number;
  lastX: number;
  lastT: number;
  moved: boolean;
};

type RubTrack = {
  lastX: number;
  lastDir: number;
  reversals: number;
  travel: number;
  startAt: number;
  cooldownUntil: number;
};

function Pet({
  config: p,
  hidden,
  setHidden,
}: {
  config: Pref;
  hidden: boolean;
  setHidden: (v: boolean) => void;
}) {
  const { width, height } = useBounds();
  const { visible, blocked, working } = useEnvironment();
  const [menu, open] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [petting, setPetting] = useState(false);
  const [systemQuiet, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => reduce(preference.matches);
    preference.addEventListener('change', changed);
    return () => preference.removeEventListener('change', changed);
  }, []);

  const [drag, move] = useState<{ x: number; y: number }>();
  const [dragVx, setDragVx] = useState(0);
  const [pulse, setPulse] = useState(0);
  const press = useRef<Drag | null>(null);
  const skip = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const count = useRef(0);
  const pokeTimes = useRef<number[]>([]);
  const rub = useRef<RubTrack>({
    lastX: 0,
    lastDir: 0,
    reversals: 0,
    travel: 0,
    startAt: 0,
    cooldownUntil: 0,
  });
  const petTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [anchor, freeze] = useState<{ left: number; top: number }>();
  const dock = p.docked !== 'none';
  const active = visible && !hidden && !blocked && !dock;
  const still = p.reducedMotion || systemQuiet;

  const focusRing = useFocusRing(active);

  const { cue, motion, play, clear, quiet } = useEngine(
    still ? { ...p, reducedMotion: true } : p,
    active,
    working,
    blocked && visible && !hidden && !dock,
  );
  const box = position(p, width, height);
  const view = useApp((s) => s.view);
  const [shelf, place] = useState<{ x: number; y: number }>();
  const auto = p.x === undefined && view !== 'home';

  useLayoutEffect(() => {
    if (!auto || !active) return;
    const rail = document.querySelector('.sidebar');
    const last = rail?.querySelector('[data-nav=settings]');
    const foot = rail?.querySelector('.sidebar-foot');
    if (!rail || !last || !foot) {
      place(undefined);
      return;
    }
    const measure = () => {
      const rect = rail.getBoundingClientRect(),
        a = last.getBoundingClientRect(),
        b = foot.getBoundingClientRect();
      place(
        rect.width > box.w + 16 && b.top - a.bottom > box.h + 30
          ? { x: rect.x + (rect.width - box.w) / 2, y: b.top - box.h - 15 }
          : undefined,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const el of [rail, last, foot]) observer.observe(el);
    return () => observer.disconnect();
  }, [auto, active, view, box.w, box.h, width, height]);

  useEffect(() => {
    if (active) clear();
  }, [view, active, clear]);

  const { w, h } = box,
    { x, y } =
      drag ?? (view === 'settings' && p.x === undefined ? { x: 12, y: box.y } : (auto && shelf) || box);

  const close = () => {
    open(false);
    clear();
  };

  useEffect(() => {
    if (!active) {
      open(false);
      move(undefined);
      setDragVx(0);
      setHovered(false);
      setPetting(false);
      press.current = null;
    }
  }, [active]);

  useEffect(
    () => () => {
      if (petTimer.current) clearTimeout(petTimer.current);
    },
    [],
  );

  useEffect(() => {
    const summonPet = (e: Event) => {
      setHidden(false);
      open(false);
      if ((e as CustomEvent).detail === 'hello') {
        setPulse((n) => n + 1);
        requestAnimationFrame(() => play('hello', true));
      }
    };
    window.addEventListener('whale:summon', summonPet);
    return () => window.removeEventListener('whale:summon', summonPet);
  }, [setHidden, play]);

  useEffect(() => {
    if (!menu && !cue) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        open(false);
        clear();
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        open(false);
        clear();
      }
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc, true);
    };
  }, [menu, cue, clear]);

  if (!visible || blocked || hidden) return null;

  if (dock)
    return (
      <button
        className={'whale-tab whale-' + p.docked}
        title="展开大肥鱼"
        aria-label="展开大肥鱼"
        style={{ top: clamp(y + 12, height - 62) }}
        onClick={() => summon()}
      >
        <Still pose="peek" packId={p.packId} />
      </button>
    );

  function grab(e: ReactPointer<HTMLButtonElement>) {
    if (e.button !== 0 || !e.isPrimary) return;
    skip.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      left: x,
      top: y,
      lastX: e.clientX,
      lastT: performance.now(),
      moved: false,
    };
  }

  function detectHeadPet(e: ReactPointer<HTMLButtonElement>) {
    if (press.current || menu) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.height) return;
    const relY = (e.clientY - rect.top) / rect.height;
    const now = performance.now();
    const r = rub.current;

    // Upper 42% is 大肥鱼's head/ahoge zone
    if (relY > 0.42 || now < r.cooldownUntil) {
      r.travel = 0;
      r.reversals = 0;
      r.lastDir = 0;
      return;
    }

    if (now - r.startAt > 1400 || r.startAt === 0) {
      r.startAt = now;
      r.lastX = e.clientX;
      r.lastDir = 0;
      r.reversals = 0;
      r.travel = 0;
      return;
    }

    const dx = e.clientX - r.lastX;
    if (Math.abs(dx) < 2) return;
    const dir = dx > 0 ? 1 : -1;
    if (r.lastDir !== 0 && dir !== r.lastDir) r.reversals += 1;
    r.lastDir = dir;
    r.travel += Math.abs(dx);
    r.lastX = e.clientX;

    if (r.reversals >= 1 && r.travel >= 65) {
      r.cooldownUntil = now + 3500;
      r.travel = 0;
      r.reversals = 0;
      r.startAt = 0;
      setPetting(true);
      setPulse((n) => n + 1);
      play('pet', true);
      if (petTimer.current) clearTimeout(petTimer.current);
      petTimer.current = setTimeout(() => setPetting(false), 1600);
    }
  }

  function slide(e: ReactPointer<HTMLButtonElement>) {
    const a = press.current;
    if (!a) {
      detectHeadPet(e);
      return;
    }
    if (a.id !== e.pointerId) return;
    const dx = e.clientX - a.startX,
      dy = e.clientY - a.startY;
    if (!a.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      close();
      a.moved = true;
      skip.current = true;
    }
    const now = performance.now();
    const dt = Math.max(8, now - a.lastT);
    const vx = ((e.clientX - a.lastX) / dt) * 16;
    a.lastX = e.clientX;
    a.lastT = now;
    setDragVx((prev) => prev * 0.55 + vx * 0.45);
    move({ x: clamp(a.left + dx, width - w), y: clamp(a.top + dy, height - h) });
  }

  function release(e: ReactPointer<HTMLButtonElement>) {
    const a = press.current;
    if (!a || a.id !== e.pointerId) return;
    press.current = null;
    move(undefined);
    setDragVx(0);
    if (!a.moved) return;
    const dropped = dropPosition(
      a.left + e.clientX - a.startX,
      a.top + e.clientY - a.startY,
      w,
      h,
      width,
      height,
    );
    change(dropped);
    if (dropped.docked === 'none') play('landing', true);
  }

  function triggerReaction(kind: Reaction) {
    open(false);
    setPulse((n) => n + 1);
    play(kind, true);
  }

  function interact(detail: number) {
    if (detail && skip.current) {
      skip.current = false;
      return;
    }

    open(false);
    setPulse((n) => n + 1);

    const now = Date.now();
    pokeTimes.current = [...pokeTimes.current.filter((t) => now - t < 2600), now];
    const recentPokes = pokeTimes.current.length;

    if (detail === 2) {
      play('stats', true);
    } else if (recentPokes >= 5) {
      pokeTimes.current = [];
      play('pout', true);
    } else if (detail >= 3 || recentPokes >= 4) {
      play('shy', true);
    } else {
      play(quiet ? 'read' : clickable[count.current++ % clickable.length], true);
    }
  }

  function showMenu() {
    clear();
    freeze(undefined);
    open(true);
  }

  const kind = cue?.kind;
  const wide = menu || kind === 'stats';
  const pw = menu ? 276 : wide ? 254 : 216;
  function panelX(panelW: number) {
    return x + w / 2 > width / 2 ? x - panelW + 4 : x + w - 4;
  }
  const left = Math.max(8, Math.min(width - pw - 8, menu && anchor ? anchor.left : panelX(pw)));
  const top = Math.max(
    8,
    Math.min(
      height - (menu ? 420 : wide ? 228 : 154),
      menu && anchor ? anchor.top : y + h * 0.13 - (menu ? 140 : wide ? 68 : 12),
    ),
  );
  const toLeft = x + w / 2 < width / 2;

  const petTooltip = focusRing.active
    ? `大肥鱼 · ${focusRing.paused ? '已暂停' : `专注中，还剩 ${focusRing.remainMin} 分钟`} · 轻抚头顶摸头，双击看进度，右键开菜单`
    : '大肥鱼 · 轻抚头顶摸头，单击互动，连戳有彩蛋，双击看今日进度，右键打开动作菜单';

  return (
    <div ref={root} className="whale-ui" data-quiet={quiet} data-drag={!!drag}>
      <button
        type="button"
        className="whale-pet"
        aria-label="学习陪伴大肥鱼"
        aria-haspopup="dialog"
        title={petTooltip}
        style={{ left: x, top: y, width: w, height: h }}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => {
          setHovered(false);
          rub.current.travel = 0;
          rub.current.reversals = 0;
        }}
        onPointerDown={grab}
        onPointerMove={slide}
        onPointerUp={release}
        onLostPointerCapture={() => {
          press.current = null;
          move(undefined);
          setDragVx(0);
        }}
        onPointerCancel={() => {
          press.current = null;
          move(undefined);
          setDragVx(0);
        }}
        onClick={(e) => interact(e.detail)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          showMenu();
        }}
        onKeyDown={(e) => {
          if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
            e.preventDefault();
            showMenu();
          }
          if (
            e.key === 'ArrowUp' ||
            e.key === 'ArrowDown' ||
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight'
          ) {
            e.preventDefault();
            e.stopPropagation();
            const dx = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0,
              dy = e.key === 'ArrowUp' ? -20 : e.key === 'ArrowDown' ? 20 : 0;
            change(dropPosition(x + dx, y + dy, w, h, width, height));
          }
        }}
      >
        <Sprite
          motion={drag ? 'drag' : menu ? 'curious' : motion}
          still={still}
          packId={p.packId}
          dragVx={drag ? dragVx : 0}
          pulse={pulse}
          hovered={hovered}
          petting={petting}
          focusProgress={focusRing.active ? focusRing.progress : null}
          focusPaused={focusRing.paused}
        />
      </button>
      {drag && (x < 12 || x + w > width - 12) && (
        <div className="whale-target" style={{ left: x < 12 ? 0 : width - 12, top: y, height: h }} />
      )}
      {!drag && (menu || (kind && kind !== 'landing')) && (
        <section
          key={menu ? 'menu' : cue?.at}
          style={{ left, top, width: pw }}
          className={'whale-card ' + (wide ? 'wide' : '')}
          role={wide ? 'dialog' : 'status'}
          aria-label={menu ? '大肥鱼菜单' : wide ? '今日进度' : '大肥鱼'}
        >
          <div className="whale-title">
            <Waves size={15} />
            <strong>{kind === 'stats' && !menu ? '今日进度' : '大肥鱼'}</strong>
            <button title="关闭" aria-label="关闭大肥鱼面板" onClick={close}>
              <X size={14} />
            </button>
          </div>
          {menu ? (
            <div className="whale-menu">
              <button onClick={() => interact(2)}>
                <Clock3 />
                今日进度
              </button>
              <div className="whale-actions-block">
                <div className="whale-actions-head">
                  <Sparkles size={12} />
                  <span>互动动作</span>
                </div>
                <div className="whale-actions-grid">
                  {QUICK_ACTIONS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      className="whale-action-chip"
                      onClick={() => triggerReaction(act.reaction ?? 'hello')}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
              <Scale value={p.size} onSliding={(down) => freeze(down ? { left, top } : undefined)} />
              <button
                onClick={() => {
                  close();
                  change({ docked: toLeft ? 'left' : 'right' });
                }}
              >
                {toLeft ? <PanelLeftClose /> : <PanelRightClose />}贴边收起
              </button>
              <button
                onClick={() => {
                  close();
                  setHidden(true);
                  useApp.getState().toast('已暂时隐藏，可在设置 → 学习陪伴中唤回大肥鱼');
                }}
              >
                <EyeOff />
                暂时隐藏
              </button>
              <button
                onClick={() => {
                  close();
                  const section = document.getElementById('qj-sec-companion');
                  if (section) section.scrollIntoView({ block: 'start' });
                  else {
                    sessionStorage.setItem('zs.whale.settings', '1');
                    useApp.getState().setView('settings');
                  }
                }}
              >
                <Settings2 />
                陪伴设置
              </button>
            </div>
          ) : kind === 'stats' ? (
            <Summary close={close} />
          ) : (
            kind && (
              <>
                <p>{pickPhrase(kind, cue?.at ?? count.current)}</p>
                {kind === 'welcome' && <small>轻抚头顶摸头 · 连戳有彩蛋 · 右键点选互动动作</small>}
                {(kind === 'cheer' || kind === 'great') && (
                  <button
                    className="whale-link"
                    onClick={() => {
                      close();
                      useApp.getState().setView('mistakes');
                    }}
                  >
                    查看错题 →
                  </button>
                )}
              </>
            )
          )}
        </section>
      )}
    </div>
  );
}

export default memo(function Companion({ guide }: { guide: boolean }) {
  const options = useApp((s) => s.data.settings.companion);
  const [hidden, setHidden] = useState(false);
  const p = prefs(options);
  useEffect(() => {
    if (!p.enabled) setHidden(false);
  }, [p.enabled]);
  if (!p.enabled || guide) return null;
  return createPortal(<Pet config={p} hidden={hidden} setHidden={setHidden} />, document.body);
});
