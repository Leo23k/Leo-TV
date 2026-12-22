import test from 'node:test';
import assert from 'node:assert/strict';
import { Guide, idsFrom, matchId, showTitle, vnDate } from '../src/guide/guide.ts';

const ch = (key, name) => ({ id: 'vn:' + key, name, number: 1, category: 'x', streams: [] });
const ids = idsFrom([{ id: 'vtv1hd', name: 'VTV1' }, { id: 'sctv2hd', name: 'SCTV2 - TodayTV' }, { id: 'axnhd', name: 'AXN' }, { id: 'discoveryhd', name: 'Discovery' }, { id: 'discoveryasiahd', name: 'Discovery Asia' }]);

test('khớp tên kênh với mã lịch', () => {
  assert.equal(matchId(ids, ch('vtv1', 'VTV1')), 'vtv1hd');
  assert.equal(matchId(ids, ch('sctv2', 'SCTV2')), 'sctv2hd');
  assert.equal(matchId(ids, ch('a', 'AXN Asia Vietnam')), 'axnhd');
  assert.equal(matchId(ids, ch('b', 'Discovery Asia')), 'discoveryasiahd');
  assert.equal(matchId(ids, ch('c', 'Quảng Nam')), undefined);
});

test('ghép tên phim vào tên chung chung', () => {
  assert.equal(showTitle('Phim truyện', 'Mặt trời không lặn - Tập 6'), 'Phim truyện: Mặt trời không lặn - Tập 6');
  assert.equal(showTitle('Thời sự', ''), 'Thời sự');
  assert.equal(showTitle('Thời sự', 'x'.repeat(200)), 'Thời sự');
});

const at = (s) => Date.parse(s + '+07:00');
const show = (a, b, title) => ({ start: a + ':00+07:00', stop: b + ':00+07:00', title, description: '' });
const DATA = {
  '2026-12-22': [show('2026-12-22T22:00', '2026-12-22T23:30', 'A'), show('2026-12-22T23:30', '2026-12-23T00:30', 'Đêm')],
  '2026-12-23': [show('2026-12-23T00:30', '2026-12-23T06:00', 'B'), show('2026-12-23T06:00', '2026-12-23T07:00', 'C')],
};
function rig(t, now, broken = false) {
  t.mock.timers.enable({ apis: ['Date'], now: at(now) });
  const asked = [];
  const g = new Guide(async (u) => {
    asked.push(u.split('/v1/')[1]);
    if (broken) throw new Error('x');
    if (u.endsWith('/channels')) return JSON.stringify({ data: [{ id: 'vtv1hd', name: 'VTV1' }] });
    return JSON.stringify({ data: DATA[u.slice(-10)] || [] });
  }, {}, () => {});
  return { g, asked, c: ch('vtv1', 'VTV1') };
}
const names = (n) => [n.now && n.now.title, n.next && n.next.title];

test('ngày tính theo giờ Việt Nam', () => assert.equal(vnDate(Date.parse('2026-12-22T17:30:00Z')), '2026-12-23'));

test('cuối ngày: chương trình tiếp theo lấy từ ngày mai', async (t) => {
  const { g, c } = rig(t, '2026-12-22T23:45');
  await g.load(c); assert.deepEqual(names(g.nowNext(c)), ['Đêm', 'B']);
});
test('quá nửa đêm: chương trình đang chiếu nằm ở lịch hôm trước', async (t) => {
  const { g, c } = rig(t, '2026-12-23T00:10');
  await g.load(c); assert.deepEqual(names(g.nowNext(c)), ['Đêm', 'B']);
});
test('đã tải thì không hỏi lại; gọi trùng chỉ hỏi một lần', async (t) => {
  const { g, c, asked } = rig(t, '2026-12-22T22:30');
  await Promise.all([g.load(c), g.load(c)]); await g.load(c);
  assert.deepEqual(asked, ['channels', 'guide?channel=vtv1hd&date=2026-12-22']);
});
test('nguồn lịch hỏng thì im lặng và không hỏi dồn dập', async (t) => {
  const { g, c, asked } = rig(t, '2026-12-22T22:30', true);
  await g.load(c); await g.load(c);
  assert.equal(asked.length, 1); assert.deepEqual(names(g.nowNext(c)), [undefined, undefined]);
});
test('kênh nước ngoài không hỏi lịch', async (t) => {
  const { g, asked } = rig(t, '2026-12-22T22:30');
  await g.load({ ...ch('x', 'X'), id: 'us:x' }); assert.equal(asked.length, 0);
});
