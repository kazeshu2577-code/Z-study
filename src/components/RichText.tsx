import { memo } from 'react';
import { renderMarkdown } from '../lib/markdown';
export const RichText = memo(function RichText({
  text,
  inline = false,
}: {
  text?: string;
  inline?: boolean;
}) {
  const html = renderMarkdown(text || '', true);
  if (inline && !/<(?:div|ul|ol|pre|table|blockquote|h[1-6])\b|<\/p>\s*<p>/i.test(html)) {
    return (
      <span
        className="rich43"
        dangerouslySetInnerHTML={{ __html: html.trim().replace(/^<p>|<\/p>$/g, '') }}
      />
    );
  }
  return <div className="rich43" dangerouslySetInnerHTML={{ __html: html }} />;
});
