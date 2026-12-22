import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseM3u, parseFamelack } from '../src/sources/parse.ts';
import { nameKey, stableId } from '../src/catalog/normalize.ts';
import { mergeEntries, reviveEntries } from '../src/catalog/merge.ts';

const e = (source, name, url, tvgId, group) => ({ source, name, url, tvgId, group });

test('M3U: dấu phẩy trong logo, tuỳ chọn VLC, bỏ udp', () => {
  const r = parseM3u('#EXTM3U\r\n#EXTINF:-1 tvg-id="A.vn" tvg-logo="http://x/a,b.png" group-title="News",Kênh A, B (720p)\r\n#EXTVLCOPT:http-user-agent=UA\r\nhttps://h/a.m3u8\r\n#EXTINF:0,U\r\nudp://@225.1.1.1:1\r\n#EXTINF:0,Y\r\nhttps://www.youtube.com/watch?v=1', 'iptvorg');
  assert.equal(r.length, 1);
  assert.equal(r[0].name, 'Kênh A, B (720p)');
  assert.equal(r[0].userAgent, 'UA');
});

test('famelack: bỏ mục thiếu luồng', () => {
  assert.equal(parseFamelack('[{"name":"A","sources":{"streams":["https://a/x"]}},{"name":"B","sources":{}},null]').length, 1);
});

test('khoá tên', () => {
  assert.equal(nameKey('Đà Nẵng 2'), nameKey('Da Nang TV2 (1080p) [Not 24/7]'));
  assert.equal(nameKey('VTV1 HD'), 'vtv1');
  assert.notEqual(nameKey('VTV5'), nameKey('VTV5 Tây Nam Bộ'));
  assert.notEqual(nameKey('ON Sports'), nameKey('ON Sports+'));
  assert.equal(stableId('VTV3.vn@HD'), 'vtv3.vn');
  assert.equal(stableId('ABC.us@East'), 'abc.us@east');
});

test('gộp Việt Nam: cùng kênh thành một, khác vùng thì tách', () => {
  const c = mergeEntries('vn', [
    e('iptvorg', 'VTV5 HD (1080p)', 'https://a/5', 'VTV5.vn@HD'), e('khanh71', 'VTV5', 'https://b/5', 'vtv5hd'),
    e('famelack', 'VTV5', 'https://a/5'), e('khanh71', 'VTV5 Tây Nam Bộ', 'https://b/5t', 'vtv5hdtnb'),
    e('streamline', 'Đồng Tháp TV2 (540p)', 'https://t', 'TienGiangTV.vn@SD'), e('iptvorg', 'Tien Giang TV', 'https://t', 'TienGiangTV.vn@SD'),
  ], {}, 1);
  assert.deepEqual(c.channels.filter((x) => x.category !== 'htv').map((x) => [x.number, x.name, x.streams.length]), [[5, 'VTV5', 2], [11, 'VTV5 Tây Nam Bộ', 1], [92, 'Đồng Tháp 2', 1]]);
  assert.deepEqual(c.channels[0].streams[0].sources, ['iptvorg', 'famelack']);
});

test('nước khác: bảng Việt Nam không can thiệp; East/West tách riêng', () => {
  const c = mergeEntries('us', [e('iptvorg', 'ABC', 'https://1', 'ABC.us@East'), e('iptvorg', 'ABC', 'https://2', 'ABC.us@West'), e('famelack', 'VTV1', 'https://3')], {}, 1);
  assert.equal(c.channels.length, 3);
  assert.ok(c.channels.every((x) => !x.id.startsWith('vn:')));
});

test('số kênh không nhảy khi nguồn thêm bớt', () => {
  const book = {};
  mergeEntries('us', [e('famelack', 'Bravo', 'https://b'), e('famelack', 'Delta', 'https://d')], book, 1);
  const c = mergeEntries('us', [e('famelack', 'Alpha', 'https://a'), e('famelack', 'Delta', 'https://d')], book, 2);
  assert.deepEqual(c.channels.map((x) => [x.name, x.number]), [['Delta', 2], ['Alpha', 3]]);
});

test('kho lỗi: kênh của kho đó được giữ từ danh sách cũ', () => {
  const book = {};
  const old = mergeEntries('vn', [e('iptvorg', 'VTV1', 'https://a', 'VTV1.vn'), e('khanh71', 'VTV2', 'https://b'), e('iptvorg', 'Foo TV', 'https://f', 'Foo.vn', 'Kids')], book, 1);
  const again = mergeEntries('vn', [e('khanh71', 'VTV2', 'https://b'), ...reviveEntries(old, ['iptvorg'])], book, 2);
  assert.deepEqual(again.channels, old.channels);
});

test('dữ liệu đi kèm: không trùng số, tên hay mã', () => {
  const { catalog } = JSON.parse(fs.readFileSync(new URL('../src/data/vn-snapshot.json', import.meta.url)));
  for (const k of ['id', 'number', 'name']) assert.equal(new Set(catalog.channels.map((c) => c[k])).size, catalog.channels.length, k);
  assert.ok(catalog.channels.length > 100);
  assert.equal(catalog.channels[0].name, 'VTV1');
});

test('luồng dự phòng: HTV có thêm địa chỉ thứ hai, chỉ ở Việt Nam', () => {
  const dead = e('famelack', 'HTV2', 'https://freem3u.xyz/x');
  const htv2 = mergeEntries('vn', [dead], {}, 1).channels.find((c) => c.name === 'HTV2');
  assert.deepEqual([htv2.number, htv2.streams.length], [22, 2]);
  assert.equal(mergeEntries('us', [dead], {}, 1).channels.length, 1);
});

test('kênh mua sắm không vào danh sách và không chiếm số', () => {
  const c = mergeEntries('us', [e('iptvorg', 'A Shop', 'https://a', 'AShop.us', 'Shop'), e('famelack', 'A Shop', 'https://a'), e('iptvorg', 'B News', 'https://b', 'BNews.us', 'News')], {}, 1);
  assert.deepEqual(c.channels.map((x) => [x.number, x.name]), [[1, 'B News']]);
  const { catalog } = JSON.parse(fs.readFileSync(new URL('../src/data/vn-snapshot.json', import.meta.url)));
  assert.ok(catalog.channels.every((x) => x.category !== 'shop'));
});

test('kho dự phòng chỉ thêm luồng cho kênh HTV đã có, không tạo kênh mới, không tự nhận 1080p', () => {
  const c = mergeEntries('vn', [e('thung65', 'HTV7 HD (1080p)', 'https://d/7'), e('thung65', 'HTV Kênh Lạ', 'https://d/x')], {}, 1);
  const htv7 = c.channels.find((x) => x.name === 'HTV7');
  assert.equal(htv7.streams.find((x) => x.url === 'https://d/7').height, 0);
  assert.ok(!c.channels.some((x) => x.streams.some((y) => y.url === 'https://d/x')));
});
