'use strict'
const fs=require('node:fs'),path=require('node:path'),fsp=fs.promises
module.exports=function prepareProtocol({protocol,companionPacks,DATA_DIR,MIME,safeJoin}){
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'qj',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

function registerProtocol() {
  protocol.handle('qj', async (request) => {
    try {
      const origin = request.headers.get('origin');
      if (origin && !['file://', 'null', 'qj://lib', 'qj://media', 'qj://companion'].includes(origin))
        return new Response('forbidden', { status: 403 });
      const cors = {
        'Access-Control-Allow-Origin': origin || 'null',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*','Access-Control-Expose-Headers':'Content-Range, Accept-Ranges, Content-Length',
      };
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const u = new URL(request.url);
      // qj://companion/<packId>/<relPath> → 内置与自定义学习陪伴角色素材（支持 Range 206 透明 WebM 流式播放）
      if (u.hostname === 'companion') {
        const rawPath = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        const slash = rawPath.indexOf('/');
        if (slash <= 0) return new Response('not found', { status: 404 });
        const packId = rawPath.slice(0, slash);
        const relPath = rawPath.slice(slash + 1);
        const resolved = companionPacks.resolveFile(packId, relPath);
        if (!resolved) return new Response('not found', { status: 404 });
        const { full, st, mime: type } = resolved;
        return require('./media51.cjs')(request,full,type,st.size,cors,'public, max-age=3600');
      }
      // qj://lib/pdfjs/... → 随应用分发的 pdf.js 资源（wasm 解码器 / CMaps / 标准字体）
      if (u.hostname === 'lib') {
        const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        if (!rel.startsWith('pdfjs/')) return new Response('not found', { status: 404 });
        const distDir = path.join(__dirname, '..', 'dist');
        const full = safeJoin(distDir, rel);
        if (!fs.existsSync(full) || !fs.statSync(full).isFile())
          return new Response('not found', { status: 404 });
        const buf = await fsp.readFile(full);
        const ext = path.extname(full).toLowerCase();
        const type = MIME[ext] || 'application/octet-stream';
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': type,
            'Content-Length': String(buf.length),
            'Cache-Control': 'no-cache',
            ...cors,
          },
        });
      }
      if (u.hostname !== 'media') return new Response('not found', { status: 404 });
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      if (/^(assets|books)\/[^/\\:]+$/.test(rel)) {
        const full = safeJoin(DATA_DIR, rel);
        if (!fs.existsSync(full) || !fs.statSync(full).isFile())
          return new Response('not found', { status: 404 });
        const st = fs.statSync(full);
        const ext = path.extname(full).toLowerCase();
        const type = MIME[ext] || 'application/octet-stream';
        return require('./media51.cjs')(request,full,type,st.size,cors);
      }
      return new Response('not found', { status: 404 });
    } catch (e) {
      console.warn('[protocol] error', e.message);
      return new Response('error', { status: 500 });
    }
  });
}


return registerProtocol
}
