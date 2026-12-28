import { useState, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { jump, say, state } from '../../study';
type Pick = { name: string; body: string; focus?: string; math?: boolean };
const commands: Pick[] = [
  { name: '公式块', body: '$$\nE=mc^2\n$$\n', focus: 'E=mc^2' },
  { name: '数学符号库', body: '', math: true },
  { name: '表格', body: '| 概念 | 说明 |\n| --- | --- |\n| 名称 | 内容 |\n', focus: '名称' },
  { name: '代码块', body: '```\n代码\n```\n', focus: '代码' },
  { name: '高亮', body: '==重点==', focus: '重点' },
  {
    name: '课堂笔记',
    body: '## 主要问题\n\n## 推导与例子\n\n## 尚待弄清\n\n## 一句话总结\n',
    focus: '主要问题',
  },
];
export function followRef(e: MouseEvent) {
  const a = (e.target as Element).closest<HTMLElement>('.ref43');
  if (!a) return;
  e.preventDefault();
  const { noteTitle, bookId, page } = a.dataset;
  if (bookId) return jump({ book: bookId, location: page, label: '原文', text: '' });
  const found = state().data.notes.filter((n) => !n.deletedAt && n.title.trim() === noteTitle);
  if (found.length !== 1) return say(found.length ? '存在同名笔记，请先区分标题' : '未找到这篇笔记');
  jump({ note: found[0].id, label: '笔记', text: '' });
}
type Edit = { value: string; selectionStart: number; selectionEnd: number };
export function useNoteCommands(apply: (r: Edit) => void, math: () => void) {
  const [popup, setPopup] = useState<{
    text: string;
    start: number;
    end: number;
    list: Pick[];
    active: number;
  }>();
  const close = () => setPopup(undefined);
  function detect(input: HTMLTextAreaElement) {
    const { value, selectionStart: end } = input;
    const prefix = value.slice(0, end);
    const ref = /\[\[([^\]\n]{0,80})$/.exec(prefix);
    const slash = /(?:^|\n)[ \t]*\/([^\s/]{0,12})$/.exec(prefix);
    if ((!ref && !slash) || input.selectionEnd !== end || prefix.split('```').length % 2 === 0)
      return close();
    const list = ref
      ? state()
          .data.notes.filter(
            (n) =>
              !n.deletedAt &&
              n.title.trim() &&
              !n.title.includes(']') &&
              n.title.toLowerCase().includes(ref[1].toLowerCase()),
          )
          .slice(0, 7)
          .map((n) => ({ name: n.title, body: '[[' + n.title + ']]' }))
      : commands.filter((c) => c.name.includes(slash![1]));
    if (!list.length) return close();
    setPopup({
      text: value,
      start: end - (ref ? ref[0].length : slash![1].length + 1),
      end: end + (ref && value.slice(end, end + 2) === ']]' ? 2 : 0),
      active: 0,
      list,
    });
  }
  function select(item: Pick) {
    if (!popup) return;
    const { text, start, end } = popup;
    const at = start + (item.focus ? item.body.indexOf(item.focus) : item.body.length);
    apply({
      value: text.slice(0, start) + item.body + text.slice(end),
      selectionStart: at,
      selectionEnd: at + (item.focus?.length || 0),
    });
    close();
    if (item.math) requestAnimationFrame(math);
  }
  function key(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!popup) return false;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
      setPopup({
        ...popup,
        active: (popup.active + (e.key === 'ArrowUp' ? -1 : 1) + popup.list.length) % popup.list.length,
      });
    else if (e.key === 'Enter' || e.key === 'Tab') select(popup.list[popup.active]);
    else {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) close();
      return false;
    }
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  const menu = popup && (
    <div className="insert43" role="listbox" aria-label="插入内容">
      {popup.list.map((p, i) => (
        <button
          type="button"
          key={i}
          role="option"
          aria-selected={popup.active === i}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => select(p)}
        >
          {p.name}
        </button>
      ))}
    </div>
  );
  return { menu, detect, close, key };
}
export function usePairedScroll() {
  const last = useRef<{ target: HTMLElement; top: number } | undefined>(undefined);
  return (from: HTMLElement | null, to: HTMLElement | null) => {
    if (!from || !to) return;
    if (last.current?.target === from && Math.abs(last.current.top - from.scrollTop) < 1) return;
    const max = from.scrollHeight - from.clientHeight;
    if (max <= 0) return;
    to.scrollTop = (from.scrollTop / max) * (to.scrollHeight - to.clientHeight);
    last.current = { target: to, top: to.scrollTop };
  };
}
