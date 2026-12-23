import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/player/engine.ts';
import { Health } from '../src/player/health.ts';

const s = (url, height) => ({ url, height, sources: ['iptvorg'] });
const ch = (...streams) => ({ id: 'x', number: 1, name: 'X', category: 'vtv', streams });
function rig(t, opt) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const health = new Health({}, () => {});
  const opened = [], states = []; let ev;
  const player = { open(st, gentle, e) { opened.push(st.url + (gentle ? '*' : '')); ev = e; }, close() {} };
  const engine = new Engine(player, health, (x) => states.push(x.kind), opt);
  return { engine, health, opened, states, ev: () => ev, tick: (ms) => t.mock.timers.tick(ms) };
}

test('mở luồng 1080p trước 720p; độ nét đo thật thắng nhãn', (t) => {
  const r = rig(t);
  assert.deepEqual(r.health.rank([s('https://qpvn.vn/a', 720), s('https://x/b', 1080)]).map((x) => x.height), [1080, 720]);
  r.health.worked('https://x/b', 480);
  assert.deepEqual(r.health.rank([s('https://qpvn.vn/a', 720), s('https://x/b', 1080)]).map((x) => x.height), [720, 1080]);
});

test('lỗi -> luồng kế; hết giờ mở -> luồng kế; hết luồng -> báo rồi tự thử lại', (t) => {
  const r = rig(t);
  r.engine.play(ch(s('https://a', 1080), s('https://b', 720)));
  r.ev().onError('x');
  assert.deepEqual(r.opened, ['https://a', 'https://b']);
  r.tick(10000);
  assert.deepEqual(r.states, ['opening', 'switching', 'failed']);
  r.tick(30000);
  assert.equal(r.opened.length, 3);
});

test('đứng hình 10 giây thì đổi; hồi phục kịp thì giữ', (t) => {
  const r = rig(t);
  r.engine.play(ch(s('https://a', 1080), s('https://b', 720)));
  r.ev().onPlaying(1080);
  r.ev().onBuffering(true); r.tick(9000); r.ev().onBuffering(false); r.tick(9000);
  assert.equal(r.opened.length, 1);
  r.ev().onBuffering(true); r.tick(10000);
  assert.deepEqual(r.opened, ['https://a', 'https://b']);
});

test('giật liên tục mà chỉ có một luồng: mở lại ở mức vừa phải', (t) => {
  const r = rig(t);
  r.engine.play(ch(s('https://a', 1080)));
  r.ev().onPlaying(1080);
  for (let i = 0; i < 4; i++) { r.ev().onBuffering(true); r.ev().onBuffering(false); r.tick(1000); }
  assert.deepEqual(r.opened, ['https://a', 'https://a*']);
});

test('mất mạng: không đổ lỗi cho luồng', (t) => {
  let online = false;
  const r = rig(t, { isOnline: () => online });
  r.engine.play(ch(s('https://a', 1080), s('https://b', 720)));
  r.ev().onError('net');
  assert.equal(r.states.at(-1), 'offline');
  assert.equal(r.health.isResting('https://a'), false);
  online = true; r.tick(5000);
  assert.deepEqual(r.opened, ['https://a', 'https://a']);
});

test('sự kiện của kênh cũ không ảnh hưởng kênh mới', (t) => {
  const r = rig(t);
  r.engine.play(ch(s('https://a', 1080), s('https://b', 720)));
  const old = r.ev();
  r.engine.play(ch(s('https://c', 1080)));
  old.onError('late'); r.tick(500);
  assert.deepEqual(r.opened, ['https://a', 'https://c']);
});

test('luồng lỗi xếp cuối rồi được thử lại sau thời gian nghỉ', (t) => {
  const r = rig(t);
  const list = [s('https://a', 1080), s('https://b', 720)];
  r.health.failed('https://a');
  assert.equal(r.health.rank(list)[0].url, 'https://b');
  r.tick(10 * 60000 + 1);
  assert.equal(r.health.rank(list)[0].url, 'https://a');
});

test('tạm hạ mức nét không làm luồng 1080p mất hạng', (t) => {
  const r = rig(t);
  r.health.worked('https://a', 1080);
  r.health.worked('https://a', 480);
  assert.equal(r.health.heightOf(s('https://a', 0)), 1080);
});

test('hết luồng thì báo đúng lúc sẽ tự thử lại; link trung gian chỉ nghỉ ngắn', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const health = new Health({}, () => {});
  let last, ev;
  const engine = new Engine({ open(_s, _g, e) { ev = e; }, close() {} }, health, (x) => { last = x; });
  const link = 'https://dethich.pw/htv2/index.m3u8';
  engine.play(ch(s(link, 1080)));
  ev.onError('x');
  assert.deepEqual([last.kind, last.retryAt - Date.now(), last.wait], ['failed', 2000, 2000]);
  assert.ok(health.isResting(link));
  t.mock.timers.tick(2000);
  assert.equal(last.kind, 'opening');
  t.mock.timers.tick(15001);
  assert.ok(!health.data[link] || health.data[link].u - Date.now() <= 30000);
});

test('gọi lại sau 2, 4, 8 rồi 15 giây; mở lại kênh thì đếm từ đầu', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  let last, ev; const waits = [];
  const engine = new Engine({ open(_s, _g, e) { ev = e; }, close() {} }, new Health({}, () => {}), (x) => { last = x; });
  const c = ch(s('https://a', 1080));
  engine.play(c);
  for (let i = 0; i < 5; i++) { ev.onError('x'); waits.push(last.wait); t.mock.timers.tick(last.wait); }
  assert.deepEqual(waits, [2000, 4000, 8000, 15000, 15000]);
  engine.play(c); ev.onError('x');
  assert.equal(last.wait, 2000);
});

test('luồng vừa xem được mà chập chờn: gọi lại đúng nó, bỏ qua link chưa từng chạy', (t) => {
  const r = rig(t);
  r.health.worked('https://a', 720);
  r.engine.play(ch(s('https://a', 720), s('https://chet', 1080)));
  assert.equal(r.opened[0], 'https://chet');
  r.ev().onError('x'); r.ev().onError('x');
  r.tick(2000); r.ev().onError('x'); r.tick(4000);
  assert.deepEqual(r.opened.slice(2), ['https://a', 'https://a']);
  r.ev().onPlaying(720);
  assert.equal(r.health.isResting('https://a'), false);
});

test('gọi lại dồn dập chỉ tính một đợt lỗi; ba đợt không lên hình thì coi là chết', (t) => {
  const r = rig(t);
  const list = [s('https://chet', 1080), s('https://b', 720)];
  for (let i = 0; i < 6; i++) r.health.failed('https://chet');
  assert.equal(r.health.data['https://chet'].f, 1);
  for (let i = 0; i < 2; i++) { r.tick(6 * 60000); r.health.failed('https://chet'); }
  r.tick(7 * 3600000); r.health.failed('https://b');
  assert.deepEqual(r.health.rank(list).map((x) => x.url), ['https://b', 'https://chet']);
  r.health.worked('https://chet', 1080);
  assert.equal(r.health.rank(list)[0].url, 'https://chet');
});

test('báo "chưa có nguồn" chỉ khi không luồng nào từng chạy', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  let last, ev; const health = new Health({ 'https://a': { h: 720, t: 1 } }, () => {});
  const engine = new Engine({ open(_s, _g, e) { ev = e; }, close() {} }, health, (x) => { last = x; });
  engine.play(ch(s('https://a', 720))); ev.onError('x');
  assert.deepEqual([last.noSource, last.blip], [false, true]);
  engine.play(ch(s('https://moi', 720))); ev.onError('x');
  assert.equal(last.noSource, false);
  t.mock.timers.tick(2000); ev.onError('x');
  assert.equal(last.noSource, true);
});
