import { clozeCards,makeBlank,type HoleMode } from '../../lib/review43';
import { RichText } from '../../components/RichText';
import { useState,useRef } from 'react';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import { Modal } from '../../components/ui';
import type { Flashcard, Source } from '../../types';
import { say, update, makeCard } from '../../study';

export type Draft = { source?: Source; prompt: string; answer: string; card?: Flashcard };
export function Editor({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const d = useApp((s) => s.data),
    [q, Q] = useState(draft.prompt),
    [a, A] = useState(draft.answer),
    [subject, S] = useState(draft.card?.subject || draft.source?.subject || '');
  const [type, T] = useState(()=>draft.prompt.includes('{{c')?'填空':'问答');
  const front=useRef<HTMLTextAreaElement>(null), back=useRef<HTMLTextAreaElement>(null);
  const editing=useRef<'front'|'back'>('front');
  function blank(mode:HoleMode){
    const source=editing.current==='back'&&a.trim()?back.current:front.current;
    if(!source)return;
    const made=makeBlank(source.value,mode,source.selectionStart,source.selectionEnd);
    if(!made)return say(mode==='formula'?'请先输入 $公式$ 或 $$公式$$':mode==='variable'?'请选中单个变量，或在公式内放置光标':'请完整选中一个词、公式或步骤，避免重复挖空');
    Q(source===back.current?(q.trim()?q.trim()+'\n\n':'')+made:made);
    if(source===back.current)A('');
    T('填空');
    editing.current='front';
    requestAnimationFrame(()=>front.current?.focus());
  }
  const [figureId, setPic] = useState(draft.card?.figureId),
    [clipId, setClip] = useState(draft.card?.clipId);
  async function attach(kind: 'image' | 'audio') {
    try {
      const m = await api().pickAsset(kind);
      if (!m) return;
      update((data) => {
        data.assets[m.id] = m;
      });
      if (kind === 'image') setPic(m.id);
      else setClip(m.id);
    } catch {
      say('素材导入失败，请检查文件是否可以读取');
    }
  }
  const clozes = draft.card ? [] : clozeCards(q, a);
  const invalid=!draft.card&&/\{\{c\d+::/i.test(q)&&(!clozes.length||clozes.some(row=>/\{\{c\d+::/i.test(row.prompt)));
  const save = () => {
    if(invalid)return;
    if (clozes.length) {
      const fresh = clozes.filter(
        (row) => !d.flashcards.some((c) => !c.archived && c.prompt === row.prompt && c.answer === row.answer),
      );
      if (!fresh.length) return say('这些填空卡已经存在');
      update((data) => {
        data.flashcards.unshift(
          ...fresh.map((row) => ({
            ...makeCard(row.prompt, row.answer, draft.source, subject),
            figureId,
            clipId,
            tags: ['填空'],
          })),
        );
      });
      onClose();
      say('已添加 ' + fresh.length + ' 张填空卡');
      return;
    }
    if (!q.trim() || !a.trim()) return;
    if (
      d.flashcards.some(
        (c) => !c.archived && c.prompt === q.trim() && c.answer === a.trim() && c.id !== draft.card?.id,
      )
    )
      return say('这张卡片已经存在');
    update((data) => {
      const c = data.flashcards.find((c) => c.id === draft.card?.id);
      if (c)
        Object.assign(c, {
          figureId,
          clipId,
          prompt: q.trim(),
          answer: a.trim(),
          subject,
          updatedAt: Date.now(),
        });
      else
        data.flashcards.unshift({ ...makeCard(q, a, draft.source, subject), figureId, clipId, tags: [type] });
    });
    onClose();
    say(draft.card ? '已更新卡片' : '已加入今日复习');
  };
  return (
    <Modal
      open
      title={draft.card ? '编辑卡片' : '制作复习卡'}
      subtitle={draft.source?.label}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={invalid||!q.trim() || (!a.trim() && !clozes.length)}
            onClick={save}
          >
            {draft.card ? '保存修改' : clozes.length ? '加入 ' + clozes.length + ' 张填空卡' : '加入复习'}
          </button>
        </>
      }
    >
      <div className="z-stack">
        {!draft.card && (
          <small>
            多重填空可在问题中写 {'{{c1::词语}}、{{c2::词语}}'}，相同编号同时隐藏，答案栏可填补充说明。
          </small>
        )}
        <div className="z-row">
          {!draft.card && (
            <select
              className="input"
              value={type}
              onChange={(e) => {
                T(e.target.value);
                if (!q || q.startsWith('请'))
                  Q(
                    (
                      {
                        公式: '请写出公式并说明适用条件',
                        概念: '请解释这个概念并举例',
                        填空: '请补全 ____',
                        问答: '',
                      } as Record<string, string>
                    )[e.target.value],
                  );
              }}
            >
              {['问答', '概念', '公式', '填空'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
          <input
            className="input"
            list="z-subjects"
            placeholder="所属课程（可选）"
            value={subject}
            onChange={(e) => S(e.target.value)}
          />
        </div>
        <label>
          正面 · 问题
          <textarea
            className="textarea"
            ref={front} onFocus={()=>editing.current='front'}
            autoFocus
            value={q}
            rows={3}
            placeholder="例如，独立与互斥有什么区别？"
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <label>
          背面 · 答案
          <textarea
            className="textarea"
            rows={5}
            ref={back} onFocus={()=>editing.current='back'}
            value={a}
            onChange={(e) => A(e.target.value)}
            placeholder="支持 Markdown 和 $公式$"
          />
        </label>
        <div className="z-row">
          {(['image', 'audio'] as const).map((k) => {
            const id = k === 'image' ? figureId : clipId;
            return (
              <button
                className="btn sm"
                key={k}
                onClick={() =>
                  id ? (k === 'image' ? setPic(undefined) : setClip(undefined)) : void attach(k)
                }
              >
                {id ? '移除 ' + (d.assets[id]?.name || '附件') : k === 'image' ? '正面加图' : '正面加音频'}
              </button>
            );
          })}
        </div>
        {!draft.card&&<>
          <div className="z-row">
           {(['selection','formula','variable','step'] as const).map((k,i)=><button type="button" key={k} className="btn sm" onMouseDown={e=>e.preventDefault()} onClick={()=>blank(k)}>{['挖空选区','整条公式','公式变量','当前步骤'][i]}</button>)}
          </div>
          <small>在正面选词或把光标放进公式、步骤。对背面挖空会把答案移到正面作为填空材料。</small>
          {invalid&&<div role="alert" className="notice danger">请检查填空编号和成对的大括号。</div>}
          {!invalid&&clozes.length>0&&<div className="z-stack">
            <b>预览 · {clozes.length} 张填空卡</b>
            {clozes.slice(0,8).map((c,i)=><div className="z-tile" key={i}><RichText text={c.prompt}/><details><summary>核对答案</summary><RichText text={c.answer}/></details></div>)}
            {clozes.length>8&&<small>仅展示前 8 张</small>}
          </div>}
         </>}
        {draft.source?.text && (
          <details>
            <summary>查看原始材料</summary>
            <pre>{draft.source.text}</pre>
          </details>
        )}
      </div>
    </Modal>
  );
}
