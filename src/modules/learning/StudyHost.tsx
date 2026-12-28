import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { useApp } from '../../state/store';
import { Modal } from '../../components/ui';
import { jump, state, update, subjects, plannedGoal, schedule } from '../../study';
import { Live } from './StudyTimer';
import { Editor, type Draft } from './CardEditor';
export function StudyHost() {
  const data = useApp((s) => s.data);
  const [draft, D] = useState<Draft | null>(null);
  const [finished, Finished] = useState<{ id: string; title: string; minutes: number; at: number } | null>(
    null,
  );
  const active = data.studySessions.find((s) => !s.endedAt);
  useEffect(() => {
    const handle = (e: Event) => D((e as CustomEvent).detail);
    const onFinished = (e: Event) => Finished((e as CustomEvent).detail);
    const key = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey || document.querySelector('.modal-backdrop')) return;
      if (e.code === 'KeyR') {
        e.preventDefault();
        state().setView('review');
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        const t = document.activeElement;
        const text =
          t instanceof HTMLTextAreaElement
            ? t.value.slice(t.selectionStart, t.selectionEnd)
            : window.getSelection()?.toString() || '';
        D({ prompt: '', answer: text });
      }
    };
    const openSource=(e:MouseEvent)=>{
      const link=e.target instanceof Element?e.target.closest('a[href^="#zstudy-origin="]'):null;
      if(!link)return;
      e.preventDefault();
      const ref=link.getAttribute('href')?.split('=')[1];
      if(!ref)return;
      try{
        const source=JSON.parse(decodeURIComponent(ref));
        const keys=['note','book','location','paperId','attemptId','questionId'];
        if(source&&Object.keys(source).every(k=>keys.includes(k)&&typeof source[k]==='string'))jump({...source,label:'学习来源',text:''});
      }catch{state().toast('无法打开来源')}
    };
    document.addEventListener('click',openSource,true);
    window.addEventListener('study:draft', handle);
    window.addEventListener('study:finished', onFinished);
    window.addEventListener('keydown', key, true);
    const tick = () => {
      const now = Date.now(),
        d = state().data;
      const finished = schedule(d, now).filter((c) => c.end <= now && !d.recaps.some((r) => r.id === c.id));
      if (finished.length)
        update((x) => {
          for (const { c, end, id } of finished) {
            x.recaps.push({ id, at: end, subject: c.name, updatedAt: now });
            plannedGoal(x, '复盘 · ' + c.name, c.name);
          }
        });
    };
    tick();
    const timer = setInterval(tick, 30000);
    return () => {
      clearInterval(timer);
      document.removeEventListener('click',openSource,true);
      window.removeEventListener('study:draft', handle);
      window.removeEventListener('study:finished', onFinished);
      window.removeEventListener('keydown', key, true);
    };
  }, []);
  return (
    <>
      <datalist id="z-subjects">
        {subjects(data).map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
      {active && <Live s={active} />}
      {draft && <Editor draft={draft} onClose={() => D(null)} />}
      {finished && (
        <Modal
          open
          narrow
          title="学习任务时间到"
          subtitle="倒计时结束，本次学习已自动记录"
          icon={<Timer size={18} />}
          onClose={() => Finished(null)}
          footer={
            <button type="button" className="btn primary" onClick={() => Finished(null)}>
              知道了
            </button>
          }
        >
          <div className="z-stack">
            <div className="notice accent tt-notice">
              「{finished.title}」已学习 {finished.minutes} 分钟，时间到了。
            </div>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.75 }}>
              {data.settings.reminders.notify
                ? '系统通知已发送；如果 Windows 开启了勿扰模式或关闭了 Z-study 的通知权限，可能被系统拦截。'
                : '系统通知目前在「设置 → 提醒与后台」中关闭；应用内提示仍会保留。'}
              关闭后可以休息一下，或开始下一项任务。
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
