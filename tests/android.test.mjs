import test from 'node:test';
import assert from 'node:assert/strict';
import { AndroidPlayer } from '../src/player/android.ts';
import { locateByRequest } from '../src/player/remember.ts';
import { getText } from '../src/net.ts';

globalThis.window = globalThis;
globalThis.__ANDROID__ = true;
const calls = [];
globalThis.LeoNative = {
  open: (...a) => calls.push(['open', ...a]),
  close: () => calls.push(['close']),
  httpGet: (...a) => calls.push(['http', ...a]),
};
const lastHttp = () => calls.filter((c) => c[0] === 'http').at(-1);
const reply = (status, finalUrl = '', body = '') => window.leoHost.onHttp(lastHttp()[1], status, finalUrl, body);

function events() {
  const got = [];
  return { got, ev: { onPlaying: (h) => got.push(['playing', h]), onBuffering: (b) => got.push(['buffering', b]), onError: (r) => got.push(['error', r]) } };
}

test('player: gửi đúng lệnh, bỏ sự kiện của token cũ và sau khi đóng', () => {
  const p = new AndroidPlayer();
  const a = events(), b = events();
  p.open({ url: 'https://a' }, false, a.ev);
  const first = calls.at(-1)[1];
  p.open({ url: 'https://b', userAgent: 'UA' }, true, b.ev);
  const second = calls.at(-1)[1];
  assert.deepEqual(calls.at(-1), ['open', second, 'https://b', 'UA', true]);
  assert.notEqual(first, second);
  window.leoHost.onPlaying(first, 720);
  window.leoHost.onError(first, 'x');
  window.leoHost.onPlaying(second, 1080);
  window.leoHost.onBuffering(second, true);
  window.leoHost.onError(second, 'ended');
  assert.deepEqual([a.got, b.got], [[], [['playing', 1080], ['buffering', true], ['error', 'ended']]]);
  p.close();
  window.leoHost.onPlaying(second, 1080);
  assert.equal(b.got.length, 3);
});

test('player: mở lỗi thì báo ở lượt sau, không gọi ngay', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(LeoNative, 'open', () => { throw new Error('hỏng'); });
  const a = events();
  new AndroidPlayer().open({ url: 'https://a' }, false, a.ev);
  assert.equal(a.got.length, 0);
  t.mock.timers.tick(0);
  assert.equal(a.got[0][0], 'error');
});

test('getText: 2xx trả nội dung; lỗi kèm status', async () => {
  const ok = getText('https://a');
  assert.deepEqual(lastHttp().slice(2), ['https://a', 20000]);
  reply(200, 'https://a', 'xin chào');
  assert.equal(await ok, 'xin chào');
  for (const status of [404, 0]) {
    const bad = getText('https://a', 8000);
    reply(status);
    await assert.rejects(bad, (e) => e.status === status);
  }
});

test('getText: Android im lặng thì tự hết giờ với status 0, trả lời muộn bị bỏ', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const lost = getText('https://a', 8000);
  t.mock.timers.tick(10000);
  await assert.rejects(lost, (e) => e.status === 0);
  reply(200, '', 'muộn');
});

test('locate: null / undefined / địa chỉ thật như bản XHR', async () => {
  const locate = locateByRequest((u) => u);
  const ask = (...r) => { const p = locate('https://dethich.pw/a'); assert.equal(lastHttp()[3], 5000); reply(...r); return p; };
  assert.equal(await ask(404), null);
  assert.equal(await ask(200, 'https://v/a', '<html>'), null);
  assert.equal(await ask(0), undefined);
  assert.equal(await ask(200, 'https://dethich.pw/b', '#EXTM3U'), undefined);
  assert.equal(await ask(200, 'https://v/a', '#EXTM3U'), 'https://v/a');
});
