/* 提醒页：已错过 / 待办·即将到来 / 已完成 分组、增删改、稍后提醒、重复推进与到点反馈 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClockOff,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ListTodo,
  Plus,
  Repeat,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import type { Course, Reminder } from '../../types';
import { api } from '../../lib/api';
import { useNow } from '../../lib/hooks';
import { nextOccurrence, reminderStep } from '../../lib/logic';
import { useApp } from '../../state/store';
import { ConfirmDialog, EmptyState, classNames } from '../../components/ui';
import { ReminderEditor } from './ReminderEditor';
import { ClearedNotice, DoneRow, MissedCard, TodoCard, type ReminderHandlers } from './ReminderCards';
import {
  fmtWhen,
  missedOccurrenceAt,
  repeatCurrentAt,
  shortTitle,
  snoozeTarget,
  tomorrowAt,
  type ReminderPreset,
  type SnoozeKey,
} from './reminderUtils';
import './reminders.css';

interface EditorState {
  key: number;
  mode: 'create' | 'edit';
  reminder?: Reminder;
  preset?: ReminderPreset;
}

export default function RemindersView() {
  const reminders = useApp((s) => s.data.reminders);
  const tasks=useApp(s=>s.data.goals).filter(g=>!g.dismissed&&!g.done).sort((a,b)=>a.day.localeCompare(b.day))
  const courses = useApp((s) => s.data.courses);
  const settings = useApp((s) => s.data.settings);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const setView = useApp((s) => s.setView);
  const lastReminderEvent = useApp((s) => s.lastReminderEvent);
  const now = useNow(15000);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; title: string } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  /* ---------------- 打开 / 关闭弹窗 ---------------- */

  const openCreate = useCallback((preset?: ReminderPreset) => {
    setConfirm(null);
    setEditor((prev) => ({ key: (prev?.key ?? 0) + 1, mode: 'create', preset }));
  }, []);

  const openEdit = useCallback((r: Reminder) => {
    setEditor((prev) => ({ key: (prev?.key ?? 0) + 1, mode: 'edit', reminder: r }));
  }, []);

  const closeEditor = useCallback(() => setEditor(null), []);

  const goTimetable = useCallback(() => {
    setEditor(null);
    setView('timetable');
  }, [setView]);

  /* 首页快捷操作 / 全局事件：打开新增弹窗 */
  useEffect(() => {
    const onAdd = () => openCreate();
    window.addEventListener('qj:add-reminder', onAdd);
    return () => window.removeEventListener('qj:add-reminder', onAdd);
  }, [openCreate]);

  /* 到点高亮：收到 store 的 lastReminderEvent 后短暂高亮该提醒 */
  useEffect(() => {
    if (!lastReminderEvent) return;
    if (Date.now() - lastReminderEvent.at > 12000) return;
    const id = lastReminderEvent.id;
    setFlashId(id);
    const t = window.setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 7000);
    return () => window.clearTimeout(t);
  }, [lastReminderEvent]);

  /* ---------------- 数据操作 ---------------- */

  const mutate = useCallback(
    (id: string, fn: (r: Reminder) => void): boolean => {
      const out = { found: false };
      updateData((d) => {
        const r = d.reminders.find((x) => x.id === id);
        if (!r) return;
        out.found = true;
        fn(r);
      });
      return out.found;
    },
    [updateData],
  );

  /** 完成：非重复 → done；重复 → 推进到下一次（保持周期，不堆积） */
  const complete = useCallback(
    (r: Reminder) => {
      const nowMs = Date.now();
      const out = { repeat: false, next: 0, title: r.title };
      const ok = mutate(r.id, (rr) => {
        out.title = rr.title;
        const step = reminderStep(rr.repeat);
        if (!step) {
          rr.done = true;
          rr.doneAt = nowMs;
          rr.missed = false;
          out.repeat = false;
          return;
        }
        // 本次 occurrence：未到点取本次，已到点取最近一次已到点的那次
        const current = repeatCurrentAt(rr.dueAt, rr.repeat, nowMs);
        const next = current + step;
        rr.dueAt = next;
        rr.lastFiredAt = Math.max(rr.lastFiredAt ?? 0, Math.min(nowMs, current));
        rr.missed = false;
        rr.done = false;
        rr.doneAt = null;
        out.repeat = true;
        out.next = next;
      });
      if (!ok) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        return;
      }
      if (out.repeat) {
        toast(`已推进到下一次：${fmtWhen(out.next, nowMs)}`, 'success');
      } else {
        toast(`已完成：${shortTitle(out.title)}`, 'success');
        setShowDone(true);
      }
    },
    [mutate, toast],
  );

  /** 知道了：只清除 missed，保留待办、不改时间 */
  const ack = useCallback(
    (r: Reminder) => {
      const ok = mutate(r.id, (rr) => {
        rr.missed = false;
      });
      if (!ok) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        return;
      }
      toast('已清除错过提示，保留为待办', 'info');
    },
    [mutate, toast],
  );

  const ackAll = useCallback(() => {
    const out = { n: 0 };
    updateData((d) => {
      for (const r of d.reminders) {
        if (r.missed && !r.done) {
          r.missed = false;
          out.n += 1;
        }
      }
    });
    if (out.n > 0) toast(`已清除 ${out.n} 条错过提示`, 'info');
  }, [updateData, toast]);

  /** 稍后提醒：dueAt=目标时间、missed=false、lastFiredAt=now、done=false（重复提醒同样延后本次） */
  const snooze = useCallback(
    (r: Reminder, key: SnoozeKey) => {
      const nowMs = Date.now();
      const current = useApp.getState().data.reminders.find((x) => x.id === r.id) ?? r;
      const target = snoozeTarget(current, key, nowMs);
      const ok = mutate(r.id, (rr) => {
        rr.dueAt = target;
        rr.missed = false;
        rr.lastFiredAt = nowMs;
        rr.done = false;
        rr.doneAt = null;
      });
      if (!ok) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        return;
      }
      toast(`已延后到 ${fmtWhen(target, nowMs)}`, 'success');
    },
    [mutate, toast],
  );

  /** 跳过本次（仅重复提醒）：不标记完成，直接推进到下一次 */
  const skip = useCallback(
    (r: Reminder) => {
      const nowMs = Date.now();
      const out = { repeat: false, next: 0 };
      const ok = mutate(r.id, (rr) => {
        const step = reminderStep(rr.repeat);
        if (!step) return;
        const current = repeatCurrentAt(rr.dueAt, rr.repeat, nowMs);
        const next = current + step;
        rr.dueAt = next;
        rr.lastFiredAt = Math.max(rr.lastFiredAt ?? 0, Math.min(nowMs, current));
        rr.missed = false;
        rr.done = false;
        rr.doneAt = null;
        out.repeat = true;
        out.next = next;
      });
      if (!ok) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        return;
      }
      if (!out.repeat) {
        toast('只有重复提醒可以跳过本次', 'info');
        return;
      }
      toast(`已跳过本次，下次：${fmtWhen(out.next, nowMs)}`, 'info');
    },
    [mutate, toast],
  );

  /** 撤销完成：放回待办 */
  const undo = useCallback(
    (r: Reminder) => {
      const ok = mutate(r.id, (rr) => {
        rr.done = false;
        rr.doneAt = null;
        rr.missed = false;
      });
      if (!ok) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        return;
      }
      toast(`已撤销完成：${shortTitle(r.title)}`, 'info');
    },
    [mutate, toast],
  );

  const askRemove = useCallback((r: Reminder) => {
    setConfirm({ id: r.id, title: r.title });
  }, []);

  const doRemove = useCallback(
    (id: string) => {
      const out = { found: false };
      updateData((d) => {
        const i = d.reminders.findIndex((x) => x.id === id);
        if (i >= 0) {
          d.reminders.splice(i, 1);
          out.found = true;
        }
      });
      if (out.found) toast('已删除提醒', 'info');
      else toast('这条提醒已不存在', 'warning');
    },
    [updateData, toast],
  );

  const handlers: ReminderHandlers = useMemo(
    () => ({ complete, ack, snooze, skip, edit: openEdit, remove: askRemove, undo }),
    [complete, ack, snooze, skip, openEdit, askRemove, undo],
  );

  /* ---------------- 测试通知 ---------------- */

  const handleTestNotify = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const res: unknown = await api().testNotification();
      if (res === false) toast('当前系统不支持桌面通知，请检查系统通知设置', 'warning');
      else if (!notifyOn) toast('测试通知已发送；注意「系统通知」开关当前为关闭，到点不会弹出系统通知', 'warning');
      else toast('已发送测试通知，请留意系统通知中心', 'success');
    } catch (e) {
      toast(`测试通知发送失败：${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setTesting(false);
    }
  };

  /* ---------------- 分组 / 排序 ---------------- */

  const courseMap = useMemo(() => {
    const m = new Map<string, Course>();
    for (const c of courses) m.set(c.id, c);
    return m;
  }, [courses]);
  const courseFor = (r: Reminder) => (r.courseId ? courseMap.get(r.courseId) : undefined);

  const { missed, todo, done } = useMemo(() => {
    const missedList = reminders
      .filter((r) => r.missed && !r.done)
      .map((r) => ({ r, at: missedOccurrenceAt(r, now) }))
      .sort((a, b) => b.at - a.at || a.r.createdAt - b.r.createdAt);
    const todoList = reminders
      .filter((r) => !r.done && !r.missed)
      .map((r) => ({ r, nextAt: nextOccurrence(r, now) }))
      .sort(
        (a, b) =>
          a.nextAt - b.nextAt ||
          a.r.createdAt - b.r.createdAt ||
          a.r.title.localeCompare(b.r.title, 'zh-Hans-CN'),
      );
    const doneList = reminders
      .filter((r) => !!r.done)
      .sort((a, b) => (b.doneAt ?? b.dueAt) - (a.doneAt ?? a.dueAt) || b.createdAt - a.createdAt);
    return { missed: missedList, todo: todoList, done: doneList };
  }, [reminders, now]);

  /* ---------------- 顶部状态 ---------------- */

  const remSettings = settings.reminders;
  const notifyOn = remSettings.notify !== false;
  const trayOn = remSettings.closeToTray !== false;
  const autoOn = !!remSettings.autoLaunch;
  const guardWarn = !notifyOn || !trayOn;

  let guardTitle = '后台提醒守护中';
  let guardDesc = '关闭窗口后会最小化到系统托盘继续计时，到点照常发送系统通知；错过的提醒会在下次启动或唤醒时提示。';
  if (!notifyOn && !trayOn) {
    guardTitle = '系统通知与托盘守护均已关闭';
    guardDesc = '到点只会在应用内提示，关闭窗口后也不再提醒；建议到「设置 → 提醒与后台」中开启。';
  } else if (!notifyOn) {
    guardTitle = '系统通知已关闭';
    guardDesc = '到点只会在应用内提示；在「设置 → 提醒与后台」开启后，关闭窗口也能收到桌面通知。';
  } else if (!trayOn) {
    guardTitle = '关闭窗口将直接退出程序';
    guardDesc = '退出期间到点的提醒会在下次启动时标记为「已错过」；建议开启「关闭窗口时最小化到托盘」。';
  }

  const pendingTotal = reminders.filter((r) => !r.done).length;
  const pageSub =
    reminders.length === 0
      ? '把作业、复习与课程安排交给 Z-study 记着'
      : `共 ${pendingTotal} 条未完成${missed.length ? ` · ${missed.length} 条已错过` : ''}${
          done.length ? ` · ${done.length} 条已完成` : ''
        }`;

  return (
    <div className="page rem-page">
      {/* 顶部标题 / 操作 */}
      <div className="page-head">
        <div>
          <h2 className="page-title">任务提醒</h2>
          <div className="page-sub">{pageSub}</div>
        </div>
        <div className="page-actions">
          {!!tasks.length&&<select className="select" style={{maxWidth:200}} aria-label="为学习任务设提醒" value="" onChange={e=>{
            const g=tasks.find(x=>x.id===e.target.value)
            if(!g)return
            const start=new Date(g.day+'T00:00:00')
            const existing=reminders.find(r=>!r.done&&r.title===g.title&&new Date(r.dueAt).toDateString()===start.toDateString())
            if(existing)return openEdit(existing)
            openCreate({title:g.title,note:'学习计划 · '+g.day,dueAt:Math.max(Date.now()+3600000,new Date(g.day+'T09:00:00').getTime()),kind:'task',repeat:'none'})
          }}><option value="">为学习任务设提醒</option>{tasks.map(g=><option key={g.id} value={g.id}>{g.day} · {g.title}</option>)}</select>}
          <button
            type="button"
            className="btn"
            data-rem-action="test-notify"
            onClick={() => void handleTestNotify()}
            disabled={testing}
            title="发送一条系统测试通知，检查桌面通知是否正常"
          >
            <BellRing size={15} /> {testing ? '发送中…' : '测试通知'}
          </button>
          <button type="button" className="btn primary" data-rem-action="create" onClick={() => openCreate()}>
            <Plus size={15} /> 新建提醒
          </button>
        </div>
      </div>

      {/* 通知 / 托盘状态提示 */}
      <section className={classNames('rem-guard', guardWarn && 'is-warn')} aria-label="提醒与后台状态">
        <div className="rem-guard-icon" aria-hidden="true">
          {guardWarn ? <ShieldAlert size={18} /> : <ShieldCheck size={18} />}
        </div>
        <div className="rem-guard-text">
          <div className="rem-guard-title">{guardTitle}</div>
          <div className="rem-guard-desc">{guardDesc}</div>
        </div>
        <div className="rem-guard-chips">
          <span
            className={classNames('rem-status', notifyOn ? 'on' : 'off')}
            title={notifyOn ? '到点会发送系统通知' : '到点不会发送系统通知'}
          >
            <span className="rem-status-dot" /> 系统通知 {notifyOn ? '已开启' : '已关闭'}
          </span>
          <span
            className={classNames('rem-status', trayOn ? 'on' : 'off')}
            title={trayOn ? '关闭窗口后留在托盘继续提醒' : '关闭窗口将直接退出'}
          >
            <span className="rem-status-dot" /> 关闭到托盘 {trayOn ? '已开启' : '已关闭'}
          </span>
          <span
            className={classNames('rem-status', autoOn ? 'on' : 'off')}
            title={autoOn ? '开机后自动启动并驻留托盘' : '开机不会自动启动'}
          >
            <span className="rem-status-dot" /> 开机自启 {autoOn ? '已开启' : '已关闭'}
          </span>
        </div>
        <button
          type="button"
          className="btn sm rem-guard-btn"
          data-rem-action="open-settings"
          onClick={() => setView('settings')}
          title="前往设置 → 提醒与后台"
        >
          <Settings2 size={13} /> 提醒设置
        </button>
      </section>

      {/* 已错过提醒 */}
      {missed.length > 0 && (
        <section className="rem-missed" aria-label="已错过提醒">
          <div className="rem-missed-head">
            <h3 className="section-title rem-missed-title">
              <span className="rem-missed-mark" aria-hidden="true">
                <AlertTriangle size={15} />
              </span>
              已错过提醒
              <span className="rem-count danger">{missed.length}</span>
            </h3>
            <span className="rem-missed-note">应用未运行或电脑休眠期间到点的提醒 · 原定时间如下</span>
            {missed.length > 1 && (
              <button type="button" className="section-more rem-ack-all" data-rem-action="ack-all" onClick={ackAll}>
                <CheckCheck size={13} /> 全部知道了
              </button>
            )}
          </div>
          <div className="rem-list">
            {missed.map(({ r }) => (
              <MissedCard
                key={r.id}
                r={r}
                course={courseFor(r)}
                now={now}
                flash={flashId === r.id}
                handlers={handlers}
              />
            ))}
          </div>
        </section>
      )}

      {/* 主体两栏 */}
      <div className="rem-grid">
        <div className="rem-col-main">
          <div className="rem-sec-head">
            <h3 className="section-title">
              <ListTodo size={17} /> 待办 · 即将到来
              <span className="rem-count">{todo.length}</span>
            </h3>
            {todo.length > 1 && <span className="rem-sec-sub">按最近一次提醒时间排序</span>}
          </div>

          {reminders.length === 0 ? (
            <EmptyState
              icon={<BellRing size={24} />}
              title="还没有提醒"
              desc="把作业截止、复习计划和课程安排交给 Z-study 记着。到点会发送系统通知，关闭窗口后也会在托盘继续守候；错过的时间会在下次打开时提醒你。"
              action={
                <div className="rem-empty-actions">
                  <button type="button" className="btn primary" onClick={() => openCreate()}>
                    <Plus size={15} /> 新建第一条提醒
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      openCreate({
                        title: '提交作业',
                        note: '检查一遍再提交。',
                        dueAt: tomorrowAt(Date.now(), 9, 0),
                        repeat: 'none',
                        kind: 'task',
                      })
                    }
                  >
                    <CalendarClock size={14} /> 明天 09:00 交作业
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      openCreate({
                        title: '复习今天的课程',
                        note: '整理笔记，并用三道题检验。',
                        dueAt: Date.now() + 60 * 60 * 1000,
                        repeat: 'none',
                        kind: 'task',
                      })
                    }
                  >
                    <Timer size={14} /> 1 小时后复习
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      openCreate({
                        title: '背单词',
                        note: '每天 20:00，坚持 30 分钟。',
                        dueAt: tomorrowAt(Date.now(), 20, 0),
                        repeat: 'daily',
                        kind: 'task',
                      })
                    }
                  >
                    <Repeat size={14} /> 每天 20:00 背单词
                  </button>
                </div>
              }
            />
          ) : todo.length === 0 ? (
            <ClearedNotice hasMissed={missed.length > 0} onCreate={() => openCreate()} />
          ) : (
            <div className="rem-list">
              {todo.map(({ r, nextAt }) => (
                <TodoCard
                  key={r.id}
                  r={r}
                  nextAt={nextAt}
                  course={courseFor(r)}
                  now={now}
                  flash={flashId === r.id}
                  handlers={handlers}
                />
              ))}
            </div>
          )}
        </div>

        <aside className="rem-col-side">
          {/* 已完成（可折叠） */}
          {done.length > 0 && (
            <section className="card rem-done-card" aria-label="已完成提醒">
              <button
                type="button"
                className="rem-done-head"
                data-rem-action="toggle-done"
                onClick={() => setShowDone((v) => !v)}
                aria-expanded={showDone}
                aria-controls="rem-done-list"
                title={showDone ? '收起已完成' : '展开已完成'}
              >
                <span className="section-title">
                  <CheckCircle2 size={17} /> 已完成
                  <span className="rem-count">{done.length}</span>
                </span>
                <span className="rem-done-toggle">
                  {showDone ? '收起' : '展开'}
                  <ChevronDown size={14} className={classNames('rem-chev', showDone && 'open')} />
                </span>
              </button>
              {showDone && (
                <div className="rem-done-list" id="rem-done-list">
                  {done.map((r) => (
                    <DoneRow key={r.id} r={r} course={courseFor(r)} now={now} handlers={handlers} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 小贴士 */}
          <section className="card pad rem-tips" aria-label="使用小贴士">
            <h3 className="section-title">
              <Sparkles size={17} /> 小贴士
            </h3>
            <ul className="rem-tip-list">
              <li>
                <span className="rem-tip-ico" aria-hidden="true">
                  <Repeat size={13} />
                </span>
                <span>
                  <b>重复提醒</b>完成后会自动推进到下一次，不会堆积重复项；也可以在「稍后提醒」菜单里选择<b>跳过本次</b>。
                </span>
              </li>
              <li>
                <span className="rem-tip-ico" aria-hidden="true">
                  <Timer size={13} />
                </span>
                <span>
                  <b>稍后提醒</b>可把本次延后 10 分钟、1 小时，或明天同一时间；重复提醒会以新时间继续循环，已错过的也能这样重新安排。
                </span>
              </li>
              <li>
                <span className="rem-tip-ico" aria-hidden="true">
                  <AlarmClockOff size={13} />
                </span>
                <span>
                  <b>已错过</b>只标记应用未运行或电脑休眠期间到点的提醒；点「知道了」会保留为待办，不会丢失。
                </span>
              </li>
              <li>
                <span className="rem-tip-ico" aria-hidden="true">
                  <ShieldCheck size={13} />
                </span>
                <span>
                  关闭主窗口后 Z-study 会留在<b>系统托盘</b>继续计时，到点照常发送系统通知。
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>

      {/* 新建 / 编辑弹窗 */}
      {editor && (
        <ReminderEditor
          key={editor.key}
          mode={editor.mode}
          reminder={editor.reminder}
          preset={editor.preset}
          courses={courses}
          onClose={closeEditor}
          onGoTimetable={goTimetable}
        />
      )}

      {/* 删除确认 */}
      <ConfirmDialog
        open={confirm !== null}
        title="删除提醒"
        message={
          confirm ? (
            <>
              确定删除「<b>{confirm.title}</b>」吗？删除后无法恢复，后台也不会再提醒。
            </>
          ) : undefined
        }
        confirmText="删除"
        cancelText="取消"
        danger
        onConfirm={() => {
          if (confirm) doRemove(confirm.id);
        }}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
