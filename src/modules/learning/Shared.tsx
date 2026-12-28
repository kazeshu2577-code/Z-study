import { renderMarkdown } from '../../lib/markdown';
import type { Flashcard } from '../../types';

export const Md = ({ text }: { text: string }) => (
  <div className="markdown-body z-md" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />
);
export const due = (cards: Flashcard[], now: number) =>
  cards.filter((c) => !c.archived && c.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);
