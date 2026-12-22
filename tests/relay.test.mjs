import test from 'node:test';
import assert from 'node:assert/strict';
import { rewrite, startRelay } from '../scripts/relay.mjs';

test('mọi địa chỉ trong danh sách phát đi qua bộ chuyển tiếp', () => {
  const t = rewrite('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\nseg.mp4\n/a/b.m3u8', 'https://x.vn/p/i.m3u8', 'http://r');
  assert.equal(t, '#EXTM3U\n#EXT-X-MAP:URI="http://r/?u=https%3A%2F%2Fx.vn%2Fp%2Finit.mp4"\nhttp://r/?u=https%3A%2F%2Fx.vn%2Fp%2Fseg.mp4\nhttp://r/?u=https%3A%2F%2Fx.vn%2Fa%2Fb.m3u8');
});

test('bộ chuyển tiếp từ chối máy chủ lạ và trang lạ', async () => {
  const s = startRelay(5199, 'http://localhost:5178');
  await new Promise((ok) => s.once('listening', ok));
  const ask = (u, origin) => fetch('http://127.0.0.1:5199/?u=' + encodeURIComponent(u), { headers: { origin } }).then((r) => r.status);
  assert.equal(await ask('http://127.0.0.1:1/', 'http://localhost:5178'), 403);
  assert.equal(await ask('https://dethich.pw/htv7/index.m3u8', 'https://evil.example'), 403);
  s.close(); s.closeAllConnections();
});
