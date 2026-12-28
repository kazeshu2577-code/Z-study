'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');

module.exports = function assistant({ ipcMain, USERDATA, readJsonSync, writeJsonSync }) {
  const { safeStorage } = require('electron');
  const secretFile = path.join(USERDATA, 'ai.bin');
  function isLocal(url) {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  }
  function readVault() {
    const saved = readJsonSync(secretFile, {});
    if (saved.url && saved.key) return { main: { url: saved.url, key: saved.key } };
    return saved.profiles || {};
  }
  function profileName(name) {
    return ['main', 'vision', 'local'].includes(name) ? name : 'main';
  }
  function readKey(url, profile) {
    const entry = readVault()[profileName(profile)];
    return entry?.url === url && entry.key ? safeStorage.decryptString(Buffer.from(entry.key, 'base64')) : '';
  }
  /* ---------- v1.1 AI 学习助手（用户主动点击才联网：OpenAI 兼容 /chat/completions） ---------- */
  const { consume } = require('./assistantStream.cjs');
  const requests = new Map();
  async function aiChat(payload, sender) {
    try {
      const baseUrl = String((payload && payload.baseUrl) || 'https://api.deepseek.com/v1')
        .trim()
        .replace(/\/+$/, '');
      const apiKey = String(payload.apiKey || '').trim() || readKey(baseUrl, payload.profile);
      const model = String((payload && payload.model) || 'deepseek-chat').trim();
      const messages = Array.isArray(payload && payload.messages)
        ? payload.messages
            .filter(
              (m) => m && typeof m.content === 'string' && ['system', 'user', 'assistant'].includes(m.role),
            )
            .slice(-20)
        : [];
      if (!apiKey && !isLocal(baseUrl)) return { ok: false, error: '请配置 API Key 或选择本机模型' };
      if (!isLocal(baseUrl) && new URL(baseUrl).protocol !== 'https:') throw Error('远程服务需要 HTTPS');
      if (!messages.length) return { ok: false, error: '没有要发送的内容' };
      if (payload.image) {
        const last = messages[messages.length - 1];
        if (
          last.role !== 'user' ||
          typeof payload.image !== 'string' ||
          payload.image.length > 15000000 ||
          !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(payload.image)
        )
          return { ok: false, error: '框选图过大或无效，请缩小范围' };
        last.content = [
          { type: 'text', text: last.content },
          { type: 'image_url', image_url: { url: payload.image } },
        ];
      }
      const ctrl = new AbortController();
      const id =
        sender && typeof payload.requestId === 'string' && /^[\w-]{1,100}$/.test(payload.requestId)
          ? sender.id + ':' + payload.requestId
          : '';
      const stream = !!id && payload.stream !== false;
      if (id && requests.has(id)) throw Error('请求已在进行');
      if (id) requests.set(id, ctrl);
      const abort = () => ctrl.abort();
      if (id) sender.once('destroyed', abort);
      let timer;
      function refresh() {
        clearTimeout(timer);
        timer = setTimeout(abort, 180000);
      }
      refresh();
      try {
        const res = await fetch(baseUrl + '/chat/completions', {
          method: 'POST',
          redirect: 'error',
          signal: ctrl.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {}),
          },
          body: JSON.stringify({ model, messages, temperature: 0.6, stream }),
        });
        if (stream && res.ok && res.headers.get('content-type')?.includes('text/event-stream')) {
          const text = await consume(
            res.body,
            (delta) => {
              if (!sender.isDestroyed()) sender.send('ai:delta', { id: payload.requestId, delta });
            },
            refresh,
          );
          return text ? { ok: true, text } : { ok: false, error: '模型未返回正文，请检查配置或关闭流式显示' };
        }
        const raw = await res.text();
        let data = null;
        try {
          data = JSON.parse(raw);
        } catch {
          /* ignore */
        }
        if (!res.ok) {
          const msg =
            (data && data.error && (data.error.message || data.error)) ||
            'HTTP ' + res.status + ' ' + raw.slice(0, 200);
          return { ok: false, error: String(msg).slice(0, 500) };
        }
        const text =
          data &&
          data.choices &&
          data.choices[0] &&
          data.choices[0].message &&
          data.choices[0].message.content;
        if (!text) return { ok: false, error: 'AI 没有返回内容（请检查模型名是否正确）' };
        return { ok: true, text: String(text) };
      } finally {
        if (id) {
          requests.delete(id);
          sender.removeListener('destroyed', abort);
        }
        clearTimeout(timer);
      }
    } catch (e) {
      const msg = String((e && e.message) || e);
      return {
        ok: false,
        error:
          msg.includes('aborted') || msg.includes('Abort')
            ? '生成已停止或长时间没有响应'
            : 'AI 请求失败：' + msg,
      };
    }
  }

  ipcMain.handle('study:key', (_, url, key, profile) => {
    url = url.trim().replace(/\/+$/, '');
    if (key === null) return !!readKey(url, profile);
    if (key && !safeStorage.isEncryptionAvailable()) throw Error('系统加密不可用，未保存密钥');
    const profiles = readVault(),
      name = profileName(profile);
    if (key) profiles[name] = { url, key: safeStorage.encryptString(key).toString('base64') };
    else if (profiles[name]?.url === url) delete profiles[name];
    writeJsonSync(secretFile, { profiles });
    return !!key;
  });
  ipcMain.handle('study:activate', async (_, model, load) => {
    if (typeof model !== 'string' || !model.trim() || model.length > 300) throw Error('无效模型名');
    const res = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: false, keep_alive: load ? '10m' : 0 }),
      signal: AbortSignal.timeout(90000),
      redirect: 'error',
    });
    if (!res.ok) throw Error('操作失败，请检查本机 Ollama 和剩余内存');
    await res.json();
    return true;
  });
  ipcMain.handle('study:models', async () => {
    const res = await fetch('http://127.0.0.1:11434/api/tags', {
      signal: AbortSignal.timeout(4500),
      redirect: 'error',
    });
    return (await res.json()).models.map((m) => ({ name: m.name, size: m.size }));
  });
  ipcMain.handle('ai:chat', async (e, payload) => aiChat(payload, e.sender));
  ipcMain.handle('ai:stop', (e, id) => requests.get(e.sender.id + ':' + id)?.abort());
  return {};
};
