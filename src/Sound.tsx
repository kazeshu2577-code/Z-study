import { useEffect, useState, useRef } from 'react';
import { speakers, splitSpeechText } from './modules/books/speech';
import { job, fail4, read4, write4, chat4, endpoint } from './lib/jobs4';
import { api } from './lib/api';
import { useApp } from './state/store';
import { pages4 } from './lib/pages4';
type Cue = { text: string; strength: number; pause: number; emphasis: string; chapter: boolean };
const preset = { speaker: '', rate: 1, pitch: 1, strength: 1 };
function cues(text: string): Cue[] {
  return text
    .split(/\n+/)
    .filter(Boolean)
    .flatMap((line) =>
      splitSpeechText(line, 90).map((text, i) => ({
        text,
        strength: 1,
        pause: 300,
        emphasis: '',
        chapter: i === 0,
      })),
    );
}
export default function Sound() {
  const [text, T] = useState(read4('script', '')),
    [rows, R] = useState<Cue[]>(() => read4('cues', [])),
    [msg, M] = useState(''),
    [busy, B] = useState(false),
    [sel, S] = useState(0),
    [idx, I] = useState(-1),
    [voices, V] = useState(
      read4('ab', [
        { ...preset, speaker: localStorage.getItem('zs.speaker') || '' },
        { ...preset, rate: 0.93, strength: 1.22 },
      ]),
    ),
    [book, K] = useState(''),
    [range, N] = useState('1-5');
  const audio = useRef<HTMLAudioElement | null>(null),
    stop = useRef(false),
    books = useApp((s) => s.data.books),
    v = voices[sel];
  useEffect(
    () => () => {
      stop.current = true;
      audio.current?.pause();
    },
    [],
  );
  useEffect(() => {
    if (text.length < 100000) write4('cues', rows);
  }, [rows, text]);
  const [offset, Offset] = useState(0);
  const from = Math.min(offset, Math.max(0, Math.floor((rows.length - 1) / 32) * 32));
  const shown = rows.slice(from, from + 32).map((r, j) => ({ r, i: from + j }));
  useEffect(() => {
    if (idx >= 0) Offset(Math.floor(idx / 32) * 32);
  }, [idx]);
  function config(p: Partial<typeof v>) {
    const next = voices.map((a, i) => (i === sel ? { ...a, ...p } : a));
    V(next);
    write4('ab', next);
    write4('tone.' + next[sel].speaker, next[sel]);
  }
  function patch(i: number, p: Partial<Cue>) {
    R(rows.map((r, j) => (i === j ? { ...r, ...p } : r)));
  }
  function script(x: string) {
    Offset(0);
    T(x);
    write4('listen', 0);
    write4('script', x.length < 100000 ? x : '');
    if (x.length >= 100000) {
      write4('cues', []);
      M('长文通过当前窗口处理，关闭前请导出。');
    }
    R([]);
  }
  async function task(name: string, fn: Parameters<typeof job>[1]) {
    stop.current = false;
    B(true);
    M('');
    try {
      await job(name, fn);
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  async function synth(r: Cue, i: number, s: typeof preset) {
    let line = r.text;
    for (const x of (localStorage.getItem('z3.lexicon') || '').split('\n').slice(0, 200)) {
      const [a, b] = x.split('=').map((t) => t.trim());
      if (a && b && b.length < 64) line = line.split(a).join(b).slice(0, 400);
    }
    if (r.emphasis) line = line.replace(r.emphasis, '，' + r.emphasis + '，');
    const res = await api().voiceCloneSpeak({
      text: line,
      speaker: s.speaker,
      speed: s.rate,
      englishSpeed: s.rate,
      pitch: s.pitch,
      strength: Math.min(1.3, s.strength * r.strength),
      trained: localStorage.getItem('zs.adapt.' + s.speaker) !== 'off',
      expressive: true,
      refText: localStorage.getItem('qj-speech-clone-reftext') || '',
      before: rows[i - 1]?.text,
      after: rows[i + 1]?.text,
      idle: Number(localStorage.getItem('z3.idle') || 10),
    });
    if (!res.ok || !res.audioBase64) throw Error(res.error || '无法合成，请在运行环境中检查所选声线');
    return res.audioBase64;
  }
  function play(i: number, all: boolean, s = sel) {
    const group = rows.length ? rows : cues(text);
    if (!group.length) return;
    R(group);
    audio.current?.pause();
    task('工作室试听', async (step) => {
      let pending: ReturnType<typeof synth> | undefined;
      for (let j = i; j < (all ? group.length : i + 1); j++) {
        if (stop.current) break;
        await step('片段 ' + (j + 1));
        I(j);
        write4('listen', j);
        const wav = await (pending || synth(group[j], j, voices[s]));
        if (stop.current) break;
        const a = new Audio('data:audio/wav;base64,' + wav);
        audio.current = a;
        await a.play();
        if (all && group[j + 1]) {
          pending = synth(group[j + 1], j + 1, voices[s]);
          pending.catch(() => {});
        }
        while (!a.ended && !stop.current && !a.error) await new Promise((r) => setTimeout(r, 90));
        if (!all || stop.current) break;
        await new Promise((r) => setTimeout(r, group[j].pause));
      }
      I(-1);
    });
  }
  function export4() {
    task('导出有声书', async (step) => {
      const path = await api().audio4('begin');
      if (!path) return;
      const ctx = new AudioContext({ sampleRate: 24000 });
      try {
        for (const [i, r] of rows.entries()) {
          if (stop.current) break;
          const info = '导出片段 ' + (i + 1) + ' / ' + rows.length;
          M(info);
          await step(info);
          const wav = await synth(r, i, v);
          const chunk = await ctx.decodeAudioData(Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer),
            channel = chunk.getChannelData(0);
          const pcm = new Int16Array(channel.length + Math.round(r.pause * 24));
          for (let j = 0; j < channel.length; j++) pcm[j] = Math.max(-1, Math.min(1, channel[j])) * 32767;
          await api().audio4('append', { pcm: new Uint8Array(pcm.buffer), text: r.text, chapter: r.chapter });
        }
        M((stop.current ? '已停止，已生成部分保存在 ' : '已导出 WAV、字幕和章节到 ') + path);
      } finally {
        await ctx.close();
        await api().audio4('end');
      }
    });
  }
  return (
    <div className="page desk4">
      <div className="head4">
        <div>
          <small>AUDIO　/　03</small>
          <h2>声音工作室</h2>
        </div>
        <button className="btn primary" disabled={!rows.length || busy} onClick={export4}>
          导出有声书
        </button>
      </div>
      <div className="columns4">
        <div className="card pad z-stack">
          <div className="z-row">
            <select className="input" value={book} onChange={(e) => K(e.target.value)}>
              <option value="">导入书中片段</option>
              {books
                .filter((x) => !x.deletedAt)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
            <input
              className="input"
              style={{ maxWidth: 94 }}
              value={range}
              onChange={(e) => N(e.target.value)}
              title="PDF 页码或章节片段范围"
            />
            <button
              className="btn"
              disabled={busy || !book}
              onClick={() =>
                task('读取书中内容', async (step) => {
                  const [a, b] = range.split('-').map(Number);
                  let x = '';
                  if (!a || a < 1 || b < a) throw Error('请输入 1-5 这样的范围');
                  await pages4(
                    books.find((x) => x.id === book)!,
                    step,
                    async (p) => {
                      x += p.text + '\n';
                    },
                    a,
                    b || a,
                  );
                  script(x);
                })
              }
            >
              读取
            </button>
          </div>
          <textarea
            rows={5}
            className="textarea"
            placeholder="粘贴要朗读的中外文。每行开头视为新章节。"
            disabled={busy}
            value={text}
            onChange={(e) => script(e.target.value)}
          />
          <div className="z-row">
            <button className="btn" disabled={!text || busy} onClick={() => R(cues(text))}>
              自动分句
            </button>
            <button
              className="btn sm ghost"
              disabled={busy || !text}
              onClick={() => {
                if (confirm('清除工作室当前脚本、分句和续听位置？')) script('');
              }}
            >
              清除脚本
            </button>
            <button className="btn primary" disabled={busy || !text} onClick={() => play(0, true)}>
              连续朗读
            </button>
            {busy ? (
              <button
                className="btn"
                onClick={() => {
                  stop.current = true;
                  audio.current?.pause();
                }}
              >
                停止播放或导出
              </button>
            ) : (
              <button
                className="btn"
                disabled={!text}
                onClick={() => play(Math.min(read4('listen', 0), Math.max(rows.length - 1, 0)), true)}
              >
                续听
              </button>
            )}
          </div>
          <b role="status">{msg}</b>
          <details>
            <summary>双语交替朗读</summary>
            <p>将当前文本发往 {endpoint()} 生成逐句英汉对照，结果可编辑。</p>
            <button
              disabled={!text || busy || text.length > 4500}
              className="btn"
              onClick={() =>
                task('生成双语对照', async () => {
                  const x = await chat4('逐句输出原句和英汉互译，每行一句，无需解释', text);
                  script(x);
                  R(cues(x));
                })
              }
            >
              发送并替换文本 · 限 4500 字符
            </button>
          </details>
          {rows.length > 0 && (
            <>
              <div className="z-row">
                {rows.length} 段 · 当前 {from + 1}–{from + shown.length}
                <button className="btn sm" disabled={!from} onClick={() => Offset(from - 32)}>
                  上一组
                </button>
                <button
                  className="btn sm"
                  disabled={from + 32 >= rows.length}
                  onClick={() => Offset(from + 32)}
                >
                  下一组
                </button>
              </div>
              <div className="curve4">
                {shown.map(({ r, i }) => (
                  <button
                    key={i}
                    style={{ height: r.strength * 30 }}
                    title={'跳到 ' + (i + 1)}
                    onClick={() => document.getElementById('cue4' + i)?.scrollIntoView({ block: 'center' })}
                  />
                ))}
              </div>
            </>
          )}
          {shown.map(({ r, i }) => (
            <article id={'cue4' + i} className={'z-stack ' + (idx === i ? 'reading4' : '')} key={i}>
              <button className="cue4" disabled={busy} onClick={() => play(i, true)}>
                {i + 1}　{r.text}
              </button>
              <div className="z-row">
                <label>
                  语气{' '}
                  <input
                    type="range"
                    min=".55"
                    max="1.3"
                    step=".05"
                    value={r.strength}
                    onChange={(e) => patch(i, { strength: +e.target.value })}
                  />
                </label>
                <label>
                  停顿{' '}
                  <input
                    type="number"
                    style={{ width: 70 }}
                    min={0}
                    max={5000}
                    step={50}
                    value={r.pause}
                    onChange={(e) => patch(i, { pause: Math.max(0, Math.min(5000, +e.target.value)) })}
                  />{' '}
                  ms
                </label>
                <input
                  className="input"
                  style={{ width: 108 }}
                  placeholder="重读词"
                  value={r.emphasis}
                  onChange={(e) => patch(i, { emphasis: e.target.value })}
                />
                <button className="btn sm" disabled={busy} onClick={() => play(i, false)}>
                  试听
                </button>
              </div>
            </article>
          ))}
        </div>
        <aside className="card pad z-stack">
          <h3>音色对比</h3>
          <div className="z-row">
            {['A', 'B'].map((a, i) => (
              <button key={a} className={'btn ' + (sel === i ? 'primary' : '')} onClick={() => S(i)}>
                方案 {a}
              </button>
            ))}
          </div>
          <select
            className="input"
            value={v.speaker}
            onChange={(e) => config(read4('tone.' + e.target.value, { ...preset, speaker: e.target.value }))}
          >
            {speakers.map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
          {(['strength', 'rate', 'pitch'] as const).map((k, i) => (
            <label key={k}>
              {['语气强度', '语速', '音高'][i]}　{v[k].toFixed(2)}
              <input
                type="range"
                className="input"
                min={i === 0 ? 0.55 : 0.8}
                max="1.3"
                step=".05"
                value={v[k]}
                onChange={(e) => config({ [k]: +e.target.value })}
              />
            </label>
          ))}
          <div className="z-row">
            {['A', 'B'].map((a, i) => (
              <button className="btn" disabled={!text || busy} key={a} onClick={() => play(0, false, i)}>
                试听 {a}
              </button>
            ))}
          </div>
          <small>
            逐句调整语气和停顿。重读词通过加停连提示模型，实际效果取决于声线。导出时会在所选目录中新建文件夹。
          </small>
          <h3>多语言词典</h3>
          <textarea
            className="textarea"
            rows={4}
            placeholder="β=贝塔"
            defaultValue={localStorage.getItem('z3.lexicon') || ''}
            onChange={(e) => localStorage.setItem('z3.lexicon', e.target.value)}
          />
        </aside>
      </div>
    </div>
  );
}
