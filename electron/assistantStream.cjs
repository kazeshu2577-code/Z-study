'use strict';
// OpenAI-compatible SSE. Decode across arbitrary byte boundaries, including split UTF-8.
async function consume(body, send, alive) {
  let pending = '',
    text = '',
    batch = '',
    sent = 0;
  const decoder = new TextDecoder();
  function flush() {
    if (batch) {
      send(batch);
      batch = '';
      sent = Date.now();
    }
  }
  function event(raw) {
    const content = raw
      .split(/\r?\n/)
      .filter((s) => s.startsWith('data:'))
      .map((s) => s.slice(5).trimStart())
      .join('\n')
      .trim();
    if (!content) return;
    if (content === '[DONE]') return true;
    const msg = JSON.parse(content);
    if (msg.error) throw Error(String(msg.error.message || msg.error).slice(0, 320));
    const choice = msg.choices?.[0];
    const delta = choice?.delta?.content || choice?.message?.content;
    if (typeof delta === 'string') {
      text += delta;
      batch += delta;
      if (text.length > 1000000) throw Error('回答过长，请分段提问');
      if (Date.now() - sent > 65) flush();
    }
    if (choice?.finish_reason === 'length') throw Error('回答已达到模型的长度限制，请缩短问题或分段提问');
  }
  for await (const chunk of body) {
    alive();
    pending += decoder.decode(chunk, { stream: true });
    const events = pending.split(/\r?\n\r?\n/);
    pending = events.pop();
    for (const raw of events)
      if (event(raw)) {
        flush();
        return text;
      }
  }
  event(pending + decoder.decode());
  flush();
  return text;
}
module.exports = { consume };
