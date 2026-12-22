// Chỉ cho bản thử trên máy tính: chuyển tiếp các luồng mà trình duyệt chặn vì CORS. Tivi không dùng.
import http from 'node:http';
import { Readable } from 'node:stream';

const ALLOWED = /^(dethich\.pw|livecdn[\w-]*\.vieon\.vn)$/;
const allowed = (u) => /^https?:$/.test(u.protocol) && ALLOWED.test(u.hostname);
export const relayed = (u, base) => `${base}/?u=${encodeURIComponent(u)}`;

/** Đổi mọi địa chỉ trong danh sách phát HLS để đi qua bộ chuyển tiếp. */
export function rewrite(text, from, base) {
  const to = (u) => relayed(new URL(u, from).href, base);
  return text.split(/\r?\n/).map((l) => !l.trim() ? l
    : l[0] === '#' ? l.replace(/URI="([^"]+)"/g, (_, u) => `URI="${to(u)}"`) : to(l.trim())).join('\n');
}

async function open(url, signal) {
  for (let i = 0; i < 5; i++) {
    if (!allowed(url)) return null;
    const res = await fetch(url, { redirect: 'manual', signal });
    const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (!next) return { res, url };
    url = new URL(next, url);
  }
  return null;
}

export function startRelay(port, origin) {
  const base = `http://localhost:${port}`;
  const server = http.createServer(async (q, r) => {
    const stop = new AbortController();
    r.on('close', () => stop.abort());
    const head = (code, type) => r.writeHead(code, { 'access-control-allow-origin': origin, 'cache-control': 'no-store', 'content-type': type });
    try {
      const got = q.headers.origin === origin && await open(new URL(new URL(q.url, base).searchParams.get('u')), stop.signal);
      if (!got) { head(403, 'text/plain'); r.end(); return; }
      const { res, url } = got;
      if (!res.ok || /\.m3u8$/.test(url.pathname)) {
        const text = await res.text();
        r.setHeader('access-control-expose-headers', 'x-final-url');
        r.setHeader('x-final-url', url.href);
        head(res.status, 'application/vnd.apple.mpegurl');
        r.end(res.ok ? rewrite(text, url, base) : '');
      } else {
        head(res.status, res.headers.get('content-type') || 'application/octet-stream');
        if (res.body) Readable.fromWeb(res.body).on('error', () => r.destroy()).pipe(r); else r.end();
      }
    } catch (e) {
      if (!r.headersSent) head(502, 'text/plain');
      r.end();
    }
  });
  server.on('error', (e) => console.log(`Không mở được cổng ${port}:`, e.code));
  server.listen(port, '127.0.0.1', () => console.log(`Chuyển tiếp HTV cho bản thử: ${base}`));
  return server;
}
