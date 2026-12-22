import test from 'node:test';
import assert from 'node:assert/strict';
import { RememberingPlayer } from '../src/player/remember.ts';

const LINK = 'https://dethich.pw/htv2/index.m3u8';
const st = { url: LINK, height: 1080, sources: [] };
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function rig(t, answers, places = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const opened = [], errors = []; let inner, asked = 0;
  const p = new RememberingPlayer({ open(s, g, e) { opened.push(s.url); inner = e; }, close() {} },
    async () => { asked++; return answers.shift(); }, places, () => {});
  const ev = { onPlaying() {}, onBuffering() {}, onError(r) { errors.push(r); } };
  return { p, ev, opened, errors, places, asked: () => asked, inner: () => inner, tick: async (ms) => { t.mock.timers.tick(ms); await flush(); } };
}

test('link hỏng thì hỏi lại; link tốt được nhớ cho lần sau', async (t) => {
  const r = rig(t, [null, null, 'https://v/a']);
  r.p.open(st, false, r.ev); await flush(); await r.tick(1500); await r.tick(1500);
  assert.deepEqual(r.opened, ['https://v/a']);
  r.p.open(st, false, r.ev); await flush();
  assert.deepEqual([r.opened.length, r.asked()], [2, 3]);
});

test('link đã nhớ mà hỏng thì tìm link mới, không báo lỗi', async (t) => {
  const r = rig(t, ['https://v/new'], { [LINK]: { at: 'https://v/old', until: 2e12 } });
  r.p.open(st, false, r.ev); r.inner().onError('x'); await flush();
  assert.deepEqual([r.opened, r.errors], [['https://v/old', 'https://v/new'], []]);
});

test('hết hạn theo giờ ghi trong link; hỏi mãi không được thì báo lỗi; đổi kênh thì thôi hỏi', async (t) => {
  const r = rig(t, ['https://v/1000003600000/a', null, null, null, null, null]);
  r.p.open(st, false, r.ev); await flush();
  assert.equal(r.places[LINK].until, 1000003600000 - 1800e3);
  await r.tick(1801e3);
  r.p.open(st, false, r.ev); await flush();
  for (let i = 0; i < 3; i++) await r.tick(1500);
  assert.deepEqual(r.errors, ['no-link']);
  r.p.open(st, false, r.ev); await flush(); const n = r.asked();
  r.p.close(); await r.tick(9000);
  assert.equal(r.asked(), n);
});

test('không hỏi được thì mở thẳng link gốc; link thường không đổi', async (t) => {
  const r = rig(t, [undefined]);
  r.p.open(st, false, r.ev); await flush();
  r.p.open({ ...st, url: 'https://x/a' }, false, r.ev);
  assert.deepEqual([r.opened, r.asked()], [[LINK, 'https://x/a'], 1]);
});
