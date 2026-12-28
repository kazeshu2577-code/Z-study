/* 使用说明 / 新手引导的块渲染：文字、列表、代码示例、实时预览、提示 */

import { BookOpen, BellRing, CalendarDays, Database, Home, Lightbulb, NotebookPen, Sigma } from 'lucide-react';
import type { GuideBlock, GuideIconKey } from '../../lib/manual';
import { renderMarkdown } from '../../lib/markdown';

export function GuideIcon({ name, size = 18 }: { name: GuideIconKey; size?: number }) {
  switch (name) {
    case 'home':
      return <Home size={size} strokeWidth={1.9} />;
    case 'notes':
      return <NotebookPen size={size} strokeWidth={1.9} />;
    case 'syntax':
      return <Sigma size={size} strokeWidth={1.9} />;
    case 'books':
      return <BookOpen size={size} strokeWidth={1.9} />;
    case 'timetable':
      return <CalendarDays size={size} strokeWidth={1.9} />;
    case 'reminders':
      return <BellRing size={size} strokeWidth={1.9} />;
    case 'data':
    default:
      return <Database size={size} strokeWidth={1.9} />;
  }
}

/** 支持 `行内代码` 与 **加粗** 的轻量行内排版 */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => {
        if (p.length > 2 && p.startsWith('`') && p.endsWith('`')) {
          return (
            <code key={i} className="guide-inline-code">
              {p.slice(1, -1)}
            </code>
          );
        }
        if (p.length > 4 && p.startsWith('**') && p.endsWith('**')) {
          return <strong key={i}>{p.slice(2, -2)}</strong>;
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function GuideBlocks({ blocks }: { blocks: GuideBlock[] }) {
  return (
    <div className="guide-blocks">
      {blocks.map((b, i) => {
        if (b.kind === 'text') {
          return (
            <p key={i} className="guide-p">
              <RichText text={b.text} />
            </p>
          );
        }
        if (b.kind === 'list') {
          const Tag = b.ordered ? 'ol' : 'ul';
          return (
            <Tag key={i} className="guide-list">
              {b.items.map((it, j) => (
                <li key={j}>
                  <RichText text={it} />
                </li>
              ))}
            </Tag>
          );
        }
        if (b.kind === 'code') {
          return (
            <div key={i} className="guide-code-wrap">
              {b.caption ? <div className="guide-code-caption">{b.caption}</div> : null}
              <pre className="guide-code">
                <code>{b.text}</code>
              </pre>
            </div>
          );
        }
        if (b.kind === 'demo') {
          return (
            <div key={i} className="guide-demo">
              {b.caption ? <div className="guide-demo-caption">{b.caption}</div> : null}
              <div
                className="md-body qj-md guide-md"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(b.markdown) }}
              />
            </div>
          );
        }
        return (
          <div key={i} className="guide-tip">
            <Lightbulb size={14} />
            <span>
              <RichText text={b.text} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
