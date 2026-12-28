import { useEffect, useState } from 'react';
import { api, type RuntimeStats } from './lib/api';
import { useJobs, control, endpoint, fail4 } from './lib/jobs4';
import { update, say, state } from './study';
import { uid } from './lib/logic';
import type { Data } from './types';
export default function System4() {
  const [render, Mode] = useState<{ mode: string; active: string }>();
  useEffect(() => {
    api().graphics4().then(Mode);
  }, []);
  const list = useJobs(),
    [r, R] = useState<Awaited<ReturnType<ReturnType<typeof api>['resources4']>>>(),
    [snap, S] = useState<Data>(),
    [items, I] = useState<string[]>([]),
    [cat, C] = useState<'notes' | 'books' | 'papers' | 'flashcards'>('notes'),
    [stats, T] = useState<RuntimeStats>(),
    [q, Q] = useState('');
  useEffect(() => {
    const refresh = () =>
      api()
        .resources4()
        .then(R)
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 5000);
    api().listDaily().then(I);
    api()
      .runtimeStats()
      .then(T)
      .catch(() => {});
    return () => clearInterval(timer);
  }, []);
  const [date, Date4] = useState('');
  async function recover(id: string) {
    if (!snap || !confirm('恢复为新副本，保留现有内容。继续吗？')) return;
    const a: any = snap[cat].find((x) => x.id === id);
    if (!a) return;
    const now = Date.now(),
      row = {
        ...a,
        id: uid('copy'),
        deletedAt: null,
        updatedAt: now,
        title: a.title ? a.title + ' · 找回' : undefined,
      };
    if (cat === 'books') {
      try {
        row.fileName = await api().recover4(date, id);
      } catch (e) {
        say(fail4(e));
        return;
      }
    }
    if (cat === 'flashcards')
      Object.assign(row, { archived: false, memory: undefined, reps: 0, lapses: 0, dueAt: now });
    if (cat === 'notes') row.folderId = null;
    update((d) => {
      (d[cat] as any[]).unshift(row);
    });
    say('副本已保存');
  }
  return (
    <div className="page desk4">
      <header className="head4">
        <div>
          <small>SYSTEM　/　04</small>
          <h2>任务与隐私</h2>
        </div>
        <button className="btn" onClick={() => state().setView('settings')}>
          打开设置
        </button>
      </header>
      <div className="columns4">
        <div className="z-stack">
          <section className="card pad z-stack">
            <h3>任务队列</h3>
            <small>
              目录、索引、导师、高级组卷与音频导出按顺序执行。暂停和取消在下一页、下一段或当前请求结束时生效。处理期间请保留原页面以接收预览。
            </small>
            {!list.length && <p>目前没有任务。</p>}
            {list.map((t) => (
              <article key={t.id}>
                <div className="row-between">
                  <b>
                    {t.name} · {t.status}
                  </b>
                  {['进行中', '暂停', '等待'].includes(t.status) && (
                    <div className="z-row">
                      {t.status !== '等待' && (
                        <button className="btn sm" onClick={() => control(t)}>
                          {t.status === '暂停' ? '继续' : '暂停'}
                        </button>
                      )}
                      <button className="btn sm" onClick={() => control(t, true)}>
                        取消
                      </button>
                    </div>
                  )}
                </div>
                <small>{t.detail}</small>
              </article>
            ))}
          </section>
          <section className="card pad z-stack">
            <h3>按日期找回资料</h3>
            <small>
              保留 14
              个使用日的快照。本机优先保留书籍文件链接。较早版本的快照及笔记附件仍需原文件。试卷副本不改变原作答记录。
            </small>
            <div className="z-row">
              <select
                className="input"
                defaultValue=""
                onChange={(e) => {
                  const id = e.target.value;
                  S(undefined);
                  api()
                    .readDaily(id)
                    .then((s) => {
                      Date4(id);
                      S(s);
                    })
                    .catch((e) => say(fail4(e)));
                }}
              >
                <option value="" disabled>
                  选择日期
                </option>
                {items.map((x) => (
                  <option value={x} key={x}>
                    {x.slice(0, 10)}
                  </option>
                ))}
              </select>
              <select className="input" value={cat} onChange={(e) => C(e.target.value as typeof cat)}>
                <option value="notes">笔记</option>
                <option value="books">电子书</option>
                <option value="flashcards">知识卡</option>
                <option value="papers">试卷</option>
              </select>
            </div>
            <input
              className="input"
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder="按标题或卡片正面查找"
            />
            {snap?.[cat]
              ?.filter((x: any) => String(x.title || x.prompt).includes(q))
              .slice(0, 50)
              .map((a: any) => (
                <div key={a.id} className="row-between">
                  <span>{(a.title || a.prompt || '未命名').slice(0, 80)}</span>
                  <button className="btn sm" onClick={() => recover(a.id)}>
                    恢复副本
                  </button>
                </div>
              ))}
          </section>
        </div>
        <aside className="card pad z-stack">
          <h3>本机资源</h3>
          <label>
            界面渲染 · 当前{render?.active}
            <select
              className="input"
              value={render?.mode || 'auto'}
              onChange={(e) =>
                api()
                  .graphics4(e.target.value)
                  .then((v) => {
                    Mode(v);
                    say('完全退出托盘并重新打开后生效');
                  })
              }
            >
              <option value="auto">自动选择</option>
              <option value="lite">轻量 · 暂停视频和实时场景</option>
              <option value="gpu">硬件加速</option>
            </select>
          </label>
          <small>
            自动模式在启动时按壁纸类型选择。动态壁纸使用硬件加速，其他桌面采用轻量渲染。切换需重启，语音推理独立运行。
          </small>
          <b>窗口进程工作集　{r?.mem ?? '—'} MiB</b>
          <small>
            语音模型 {r?.voice ? '运行中' : '未加载'}　·　公式识别 {r?.ocr ? '运行中' : '未加载'}　·　朗读缓存{' '}
            {r?.cache || 0} MiB
          </small>
          <button className="btn" onClick={() => api().resources4(true).then(R)}>
            释放空闲模型与缓存
          </button>
          {stats?.components.map((c) => (
            <details key={c.key}>
              <summary>
                {c.label}　{c.ok ? '就绪' : '未安装'}
              </summary>
              <small>{c.detail}</small>
            </details>
          ))}
          <hr />
          <h3>数据去向</h3>
          <p>
            索引、复习记录、语音合成和 OCR
            默认在本机处理。外部翻译会提交所选文本。首页天气默认关闭，手动开启后会发送城市坐标。AI
            请求发送到以下配置的服务。
          </p>
          <small>{endpoint()}</small>
          <p>在设置 → 运行环境管理组件与占用。离线使用可不配置在线接口。</p>
        </aside>
      </div>
    </div>
  );
}
