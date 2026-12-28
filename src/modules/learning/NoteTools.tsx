import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { useApp, flushPendingSave } from '../../state/store';
import { api } from '../../lib/api';
import { Modal } from '../../components/ui';
import { ymd, fmtDateTime } from '../../lib/logic';
import type { Note } from '../../types';
import { say, emit, ask, jump, sourceNote, cardDraft, cardPrompt, addNote } from '../../study';
export function NoteTools({
  note,
  change,
  selection,
  flush,
}: {
  note: Note;
  change: (s: string) => void;
  selection: () => string;
  flush: () => void;
}) {
  const data = useApp((s) => s.data),
    [visible, V] = useState(false),
    [versions, H] = useState<Note[]>([]),
    [i, I] = useState(0),
    [q, Q] = useState(''),
    [hits, L] = useState<string[]>([]);
  const target = versions[i],
    text = selection() || note.content;
  const source = { ...sourceNote(note.id), label: note.title || '未命名', text };
  const linked = data.notes.filter(
    (n) =>
      !n.deletedAt &&
      n.id !== note.id &&
      (n.content.includes('[[' + note.title + ']]') || note.content.includes('[[' + n.title + ']]')),
  );
  useEffect(() => {
    if (visible)
      api()
        .findNotes(q)
        .then(L)
        .catch(() => L([]));
  }, [q, visible]);
  return (
    <>
      <button
        className="btn sm"
        onClick={() => {
          flush();
          flushPendingSave();
          V(true);
          I(0);
          api()
            .history(note.id)
            .then(H)
            .catch((e) => say(e.message));
        }}
      >
        学习工具
      </button>
      {visible && (
        <Modal open wide title="笔记学习工具" onClose={() => V(false)}>
          <div className="z-stack">
            <div className="z-row">
              <button
                className="btn primary"
                onClick={() => {
                  V(false);
                  cardDraft(source, '回忆「' + source.label + '」的要点');
                }}
              >
                选区或全文制卡
              </button>
              <button
                className="btn"
                onClick={() => {
                  V(false);
                  ask(source, cardPrompt);
                }}
              >
                AI 出题
              </button>
              <button
                className="btn"
                onClick={() => {
                  V(false);
                  ask(source, '请用中文解释这段内容，说明公式与符号的含义，逐步推导并举例。');
                }}
              >
                AI 解释
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  V(false);
                  emit('study:papergen', { source });
                }}
              >
                <ClipboardList size={13} /> AI 生成试卷
              </button>
              <button
                className="btn"
                onClick={() => {
                  change(note.content + '\n\n## 学习目标\n\n## 定义与例题\n\n## 易错点\n\n## 自测\n');
                  V(false);
                }}
              >
                追加课堂模板
              </button>
              <button
                className="btn"
                onClick={() => {
                  V(false);
                  const title = ymd(Date.now()) + ' 日记';
                  jump(
                    sourceNote(
                      data.notes.find((n) => n.title === title && !n.deletedAt)?.id ||
                        addNote(title, '## 今日所得\n\n## 明日计划\n'),
                    ),
                  );
                }}
              >
                每日笔记
              </button>
            </div>
            <h3>双向链接</h3>
            <div className="z-row">
              {linked.map((n) => (
                <button
                  className="btn sm"
                  key={n.id}
                  onClick={() => {
                    V(false);
                    jump(sourceNote(n.id));
                  }}
                >
                  {n.title || '未命名'}
                </button>
              ))}
            </div>
            <input
              className="input"
              placeholder="按标题、标签、正文查找笔记，点击追加链接"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <div className="z-row">
              {data.notes
                .filter((n) => n.title && !n.deletedAt && n.id !== note.id && (!q || hits.includes(n.id)))
                .slice(0, 12)
                .map((n) => (
                  <button
                    className="btn sm"
                    key={n.id}
                    onClick={() => {
                      change(note.content + '\n[[' + n.title + ']]');
                      V(false);
                    }}
                  >
                    ＋ {n.title}
                  </button>
                ))}
            </div>
            <h3>历史版本 · {versions.length}</h3>
            {target ? (
              <>
                <select className="input" value={i} onChange={(e) => I(+e.target.value)}>
                  {versions.map((v, j) => (
                    <option key={j} value={j}>
                      {fmtDateTime(v.updatedAt)} · {v.title} · {v.content.length} 字
                    </option>
                  ))}
                </select>
                <div className="z-cols">
                  <label>
                    当前正文<pre>{note.content}</pre>
                  </label>
                  <label>
                    历史正文<pre>{target.content}</pre>
                  </label>
                </div>
                <div className="z-row">
                  <button
                    className="btn"
                    onClick={() => {
                      addNote(target.title + ' · 历史副本', target.content);
                      V(false);
                    }}
                  >
                    另存副本
                  </button>
                  <button
                    className="btn primary"
                    onClick={() => {
                      change(target.content);
                      V(false);
                    }}
                  >
                    恢复此版正文
                  </button>
                </div>
              </>
            ) : (
              <small>每次保存后，此处保留上一版内容。</small>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
