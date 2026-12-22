// Tạo dữ liệu đi kèm app: danh sách Việt Nam (đã đo độ nét) và tên các quốc gia.
import fs from 'node:fs';
import { fetchSources } from '../src/sources/fetch.ts';
import { mergeEntries } from '../src/catalog/merge.ts';
import { isTouchyHost, manifestHeight } from '../src/player/manifest.ts';

const get = async (url, ms = 25000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
};
const out = new URL('../src/data/', import.meta.url);
fs.mkdirSync(out, { recursive: true });

const [{ entries, failed }, meta] = await Promise.all([
  fetchSources('vn', get),
  get('https://raw.githubusercontent.com/famelack/famelack-data/main/tv/countries_metadata.json').then(JSON.parse),
]);
if (failed.length) { console.error('Kho tải lỗi, không ghi đè dữ liệu cũ:', failed); process.exit(1); }
const now = Date.now();
const file = new URL('vn-snapshot.json', out);
const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
// Giữ số kênh đã cấp ở lần trước.
const book = Object.fromEntries((previous?.catalog.channels ?? []).filter((c) => !c.id.startsWith('vn:')).map((c) => [c.id, c.number]));
const catalog = mergeEntries('vn', entries, book, now);

// Giữ độ nét đo được từ lần trước cho luồng lần này không đo.
const urls = [...new Set(catalog.channels.flatMap((c) => c.streams.map((s) => s.url)))];
const before = previous?.health ?? {};
const health = Object.fromEntries(urls.filter((u) => before[u]).map((u) => [u, before[u]]));
const queue = urls.filter((u) => !isTouchyHost(u));
const total = queue.length;
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let u; (u = queue.pop()); ) {
    try { const h = manifestHeight(await get(u, 9000)); if (h) health[u] = { h, t: now }; } catch { /* tivi sẽ tự kiểm tra */ }
  }
}));

const names = new Intl.DisplayNames('vi', { type: 'region' });
const TOP = ['vn', 'us', 'kr', 'jp', 'cn', 'tw', 'hk', 'th', 'fr', 'uk', 'au', 'ca', 'de'];
const codes = Object.keys(meta).filter((c) => meta[c].channelCount > 0).map((c) => c.toLowerCase());
const label = (c) => names.of(c === 'uk' ? 'GB' : c.toUpperCase());
const rest = codes.filter((c) => !TOP.includes(c)).sort((a, b) => label(a).localeCompare(label(b), 'vi'));
const countries = [...TOP.filter((c) => codes.includes(c)), ...rest].map((c) => [c, label(c)]);

fs.writeFileSync(new URL('vn-snapshot.json', out), JSON.stringify({ catalog, health }));
fs.writeFileSync(new URL('countries.json', out), JSON.stringify(countries));
console.log(`${entries.length} dòng -> ${catalog.channels.length} kênh, ${total} luồng, ${Object.keys(health).length} luồng đo được độ nét, ${countries.length} quốc gia`);
console.log('thiếu trong TOP:', TOP.filter((c) => !codes.includes(c)), 'gb' , codes.includes('gb'));
