import type { Catalog, Channel, RawEntry } from './types.ts';
import { CATEGORIES } from './catalog/categories.ts';
import { mergeEntries, reviveEntries } from './catalog/merge.ts';
import { getText } from './net.ts';
import { fetchSources } from './sources/fetch.ts';
import { Engine, type EngineState, type VideoPlayer } from './player/engine.ts';
import { Health } from './player/health.ts';
import { AvPlayer } from './player/avplay.ts';
import { AndroidPlayer } from './player/android.ts';
import { leoHost } from './host.ts';
import { BrowserPlayer, viaRelay } from './player/browser.ts';
import { RememberingPlayer, locateByRequest } from './player/remember.ts';
import { isTouchyHost, manifestHeight } from './player/manifest.ts';
import { Guide, vnDate, type Show } from './guide/guide.ts';
import { store } from './storage/store.ts';
import { $, el, icon, logoPlate, qualityLabel } from './ui/dom.ts';
import { keyOf, registerTvKeys, type Key } from './ui/keys.ts';
import { RowList } from './ui/list.ts';
import snapshot from './data/vn-snapshot.json';
import countryRows from './data/countries.json';

interface Side { id: string; name: string; icon?: string; count?: number }
type Item =
  | { type: 'channel'; channel: Channel }
  | { type: 'country'; code: string; name: string }
  | { type: 'setting'; id: string; name: string; value: string };
type View = 'watch' | 'list' | 'guide' | 'exit';

const REFRESH_EVERY = 6 * 3600 * 1000;
/** Xem được chừng này mới tính là đã xem, để lướt qua không làm đầy danh sách. */
const WATCHED_AFTER = 10000;
/** Chờ quá mức này mới hiện thông báo đang tìm hình. */
const WAIT_NOTICE = 3000;
const SURVEY_REST = 45 * 60 * 1000;
const COUNTRIES = countryRows as unknown as [string, string][];

let country = store.country();
let settings = store.settings();
let favourites = store.favourites(country);
let catalog: Catalog = loadCatalog(country);
let current: Channel | null = null;
let engineState: EngineState | null = null;
let view: View = 'watch';
let busyText = '';

const health = new Health(Object.assign({}, snapshot.health as any, store.health()), (d) => { store.setHealth(d); });
const player: VideoPlayer = new RememberingPlayer(
  __ANDROID__ ? new AndroidPlayer() : __BROWSER__ ? new BrowserPlayer($('video') as HTMLVideoElement) : new AvPlayer(),
  locateByRequest(__BROWSER__ ? viaRelay : (u) => u),
  store.places(), store.setPlaces,
);
const engine = new Engine(player, health, onEngine, { isOnline });
const guide = new Guide(getText, store.guideIds(), store.setGuideIds);

function isOnline(): boolean {
  if (__ANDROID__) {
    try { return LeoNative.isOnline(); } catch (e) { /* dùng cách dưới */ }
  } else if (!__BROWSER__) {
    try { return webapis.network.getActiveConnectionType() !== webapis.network.NetworkActiveConnectionType.DISCONNECTED; } catch (e) { /* dùng cách dưới */ }
  }
  return navigator.onLine !== false;
}

/* ---------- Danh sách kênh ---------- */

function loadCatalog(c: string): Catalog {
  const saved = store.catalog(c);
  // Bản app mới có thể kèm danh sách mới hơn danh sách đã lưu trên tivi.
  const bundled = snapshot.catalog as Catalog;
  if (c === 'vn' && !(saved && saved.updatedAt > bundled.updatedAt)) return bundled;
  if (saved && saved.channels.length) return saved;
  return { country: c, updatedAt: 0, channels: [] };
}

let refreshing = '';
async function refresh(): Promise<boolean> {
  const c = country;
  if (refreshing === c) return false;
  refreshing = c;
  try {
    const r = await fetchSources(c, getText);
    if (c !== country || !r.entries.length) return false;
    const old = catalog.channels.length ? catalog : null;
    const entries: RawEntry[] = r.entries.concat(reviveEntries(old, r.failed));
    const book = store.numbers(c);
    // Giữ đúng số đang hiện trên màn hình, kể cả số từ danh sách đi kèm app.
    if (old) for (const ch of old.channels) if (ch.id.indexOf('vn:') !== 0 && !book[ch.id]) book[ch.id] = ch.number;
    const fresh = mergeEntries(c, entries, book, Date.now());
    store.setNumbers(c, book);
    store.setCatalog(fresh);
    catalog = fresh;
    if (current) current = byId(current.id) || current;
    if (view === 'list') rebuildList(true);
    return true;
  } finally {
    if (refreshing === c) refreshing = '';
  }
}

function byId(id: string): Channel | undefined {
  return catalog.channels.filter((c) => c.id === id)[0];
}

/**
 * Trên tivi, lần lượt hỏi thăm từng luồng để biết trước luồng nào hỏng và nét bao nhiêu.
 * Chỉ tin lỗi có mã HTTP rõ ràng, vì lỗi mạng có thể do chính nhà mình.
 */
async function surveyStreams(): Promise<void> {
  if (__BROWSER__ || country !== 'vn') return;
  const channels = catalog.channels;
  for (const c of channels) for (const s of c.streams) {
    if (country !== 'vn' || catalog.channels !== channels) return;
    if (isTouchyHost(s.url)) continue;
    try {
      const h = manifestHeight(await getText(s.url, 8000));
      if (h !== null) health.worked(s.url, h || undefined, false);
    } catch (e) {
      if ((e as any).status >= 400) health.failed(s.url, SURVEY_REST);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

/* ---------- Xem kênh ---------- */

let zapTimer: any = 0;
let tunedAt = 0;
let watchedTimer: any = 0;
function tune(c: Channel, delay = 0): void {
  current = c;
  engineState = null;
  clearTimeout(zapTimer);
  clearTimeout(watchedTimer);
  watchedTimer = 0;
  tunedAt = Date.now();
  hideMessage();
  showBanner(6000);
  // Lướt nhanh nhiều kênh thì chỉ mở kênh dừng lại sau cùng.
  if (delay) engine.stop();
  zapTimer = setTimeout(() => {
    store.setLastChannel(country, c);
    engine.play(c);
    guide.load(c).then(() => { if (bannerShown && current && current.id === c.id) drawBanner(); });
  }, delay);
}

function zap(step: number): void {
  const list = catalog.channels;
  if (!list.length) return;
  let i = -1;
  list.forEach((c, k) => { if (current && c.id === current.id) i = k; });
  const at = (k: number) => (((i + step * k) % list.length) + list.length) % list.length;
  let target = at(1);
  for (let k = 1; k < list.length; k++) if (!health.isDown(list[at(k)])) { target = at(k); break; }
  tune(list[target], 400);
}

function onEngine(s: EngineState): void {
  engineState = s;
  if (s.kind === 'playing' && !watchedTimer) {
    const where = country;
    watchedTimer = setTimeout(() => store.addRecent(where, s.channel.id), WATCHED_AFTER);
  } else if (s.kind === 'failed' || s.kind === 'offline' || s.kind === 'switching') { clearTimeout(watchedTimer); watchedTimer = 0; }
  showWaiting();
  if (s.kind === 'opening' || s.kind === 'switching') showBanner(0);
  else if (bannerShown && s.kind !== 'buffering') showBanner(s.kind === 'playing' ? 4000 : 8000);
  document.body.classList.toggle('has-video', s.kind === 'playing' || s.kind === 'buffering');
  $('waiting').hidden = s.kind !== 'buffering';
}

/* ---------- Thanh thông tin ---------- */

let bannerShown = false;
let bannerTimer: any = 0;
function showBanner(ms: number): void {
  if (!current) return;
  drawBanner();
  $('banner').classList.add('show');
  bannerShown = true;
  clearTimeout(bannerTimer);
  if (ms) bannerTimer = setTimeout(hideBanner, ms);
}
function drawBanner(): void {
  const c = current!;
  const box = $('banner');
  box.textContent = '';
  box.appendChild(el('span', 'banner-number', String(c.number)));
  box.appendChild(logoPlate(c.logo, c.name.slice(0, 5)));
  const mid = el('div', 'banner-text');
  const s = engineState;
  let status = 'Đang mở kênh...';
  if (s && s.kind === 'switching') status = 'Đang tìm đường truyền khác...';
  else if (s && s.kind === 'failed') status = 'Tạm thời chưa xem được';
  else if (s && s.kind === 'offline') status = 'Chưa có mạng';
  else if (s && (s.kind === 'playing' || s.kind === 'buffering')) {
    status = [qualityLabel(s.height), s.total > 1 ? `Đường truyền ${s.index + 1}/${s.total}` : ''].filter(Boolean).join('  ·  ') || 'Đang phát';
  }
  const on = guide.nowNext(c);
  const known = !!(on.now || on.next);
  // Có lịch chiếu thì tình trạng kênh nhường chỗ, lên đứng cạnh tên kênh.
  const top = el('div', 'banner-top');
  top.appendChild(el('div', 'banner-name', c.name));
  if (known) top.appendChild(el('div', 'banner-status', status.split('  ·  ')[0]));
  mid.appendChild(top);
  if (on.now) mid.appendChild(el('div', 'banner-show', on.now.title));
  if (on.next) mid.appendChild(el('div', 'banner-status', `${clockText(on.next.start)}  ${on.next.title}`));
  if (!known) mid.appendChild(el('div', 'banner-status', status));
  box.classList.toggle('tall', known);
  box.appendChild(mid);
  box.appendChild(hint([['OK', 'Danh sách kênh'], ['Phải', 'Lịch chiếu']]));
}
function hideBanner(): void {
  clearTimeout(bannerTimer);
  bannerShown = false;
  $('banner').classList.remove('show');
}

function hint(pairs: [string, string][]): HTMLElement {
  const h = el('div', 'hint');
  for (const p of pairs) {
    const g = el('span', 'hint-item');
    g.appendChild(el('kbd', '', p[0]));
    g.appendChild(el('span', '', p[1]));
    h.appendChild(g);
  }
  return h;
}

/** Nói rõ đang chờ gì, đã chờ bao lâu và bao giờ tự thử lại; tự cập nhật mỗi nửa giây tới khi có hình. */
let waitTimer: any = 0;
function showWaiting(): void {
  clearTimeout(waitTimer);
  const s = engineState;
  if (!s || s.kind === 'playing' || s.kind === 'buffering') { hideMessage(); return; }
  waitTimer = setTimeout(showWaiting, 500);
  const name = s.channel.name;
  const waited = Date.now() - tunedAt;
  // Đang gọi lại dồn thì giữ nguyên một thông báo, khỏi nhấp nháy đếm ngược 2 giây.
  if (!('retryAt' in s) || (s.blip && !s.noSource)) {
    if (waited < WAIT_NOTICE) return; // mở nhanh thì khỏi báo
    const way = 'total' in s && s.total > 1 ? `Đang thử đường truyền ${s.index + 1}/${s.total}` : 'Đang gọi lại nguồn phát';
    showMessage(`Đang tìm hình cho ${name}`, `${way}, đã chờ ${Math.round(waited / 1000)} giây`, 'Có hình là tự hiện, không cần bấm gì.', 0);
    return;
  }
  const left = Math.max(0, s.retryAt - Date.now());
  const again = left > 0 ? `Tự thử lại sau ${Math.ceil(left / 1000)} giây` : 'Đang thử lại...';
  if (s.kind === 'offline') showMessage('Tivi chưa có mạng', again, 'Kiểm tra dây mạng hoặc Wi-Fi.', left / s.wait);
  else if (s.noSource) showMessage(`${name} hiện chưa có nguồn phát`, 'Bấm Lên / Xuống để sang kênh khác.', left > 0 ? `App vẫn tự thử lại sau ${Math.ceil(left / 1000)} giây.` : 'App đang thử lại...', left / s.wait);
  else showMessage(`${name} tạm thời chưa có hình`, again, 'Có thể chờ, hoặc bấm Lên / Xuống để sang kênh khác.', left / s.wait);
}
function showMessage(title: string, body: string, note: string, left: number): void {
  $('message-title').textContent = title;
  $('message-body').textContent = body;
  $('message-hint').textContent = note;
  $('message-bar').hidden = !left;
  $('message-fill').style.transform = `scaleX(${left})`;
  $('message').hidden = false;
}
function hideMessage(): void { clearTimeout(waitTimer); $('message').hidden = true; }

let toastTimer: any = 0;
function toast(text: string): void {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

/* ---------- Danh sách phủ bên trái ---------- */

const sideList = new RowList<Side>($('sides'), (s, row) => {
  if (s.icon) row.appendChild(icon(s.icon, s.icon === 'star'));
  row.appendChild(el('span', 'side-name', s.name));
  if (s.count) row.appendChild(el('span', 'side-count', String(s.count)));
});

const itemList = new RowList<Item>($('items'), (it, row) => {
  if (it.type === 'channel') {
    const c = it.channel;
    row.appendChild(el('span', 'number', String(c.number)));
    row.appendChild(logoPlate(c.logo, c.name.slice(0, 5)));
    const both = el('div', 'both');
    both.appendChild(el('div', 'name', c.name));
    const line = el('div', 'now');
    both.appendChild(line);
    row.appendChild(both);
    wantNow(c, line);
    if (current && c.id === current.id) { const t = el('span', 'tag'); t.appendChild(icon('play', true)); t.appendChild(el('span', '', 'Đang xem')); row.appendChild(t); }
    else if (health.isDown(c)) { row.appendChild(el('span', 'tag', 'Tạm nghỉ')); row.classList.add('down'); }
    if (favourites.indexOf(c.id) >= 0) row.appendChild(icon('star', true));
  } else if (it.type === 'country') {
    row.appendChild(el('span', 'name', it.name));
    if (it.code === country) row.appendChild(el('span', 'tag', 'Đang chọn'));
  } else {
    row.appendChild(el('span', 'name', it.name));
    row.appendChild(el('span', 'tag', it.value));
  }
}, '');

/** Điền "đang chiếu gì" cho các hàng đang thấy; chờ dừng cuộn rồi mới tải, mỗi lần hai kênh. */
let nowTimer: any = 0;
let nowQueue: { c: Channel; line: HTMLElement }[] = [];
let nowBusy = 0;
function fillNow(c: Channel, line: HTMLElement): boolean {
  const on = guide.nowNext(c).now;
  line.textContent = on ? on.title : '';
  return !!on;
}
function wantNow(c: Channel, line: HTMLElement): void {
  if (fillNow(c, line)) return;
  nowQueue.push({ c, line });
  clearTimeout(nowTimer);
  nowTimer = setTimeout(pumpNow, 400);
}
function pumpNow(): void {
  nowQueue = nowQueue.filter((w) => document.body.contains(w.line)); // hàng đã cuộn qua thì thôi
  while (view === 'list' && nowBusy < 2 && nowQueue.length) {
    const w = nowQueue.shift()!;
    nowBusy++;
    guide.load(w.c).then(() => { nowBusy--; fillNow(w.c, w.line); pumpNow(); });
  }
}

/* ---------- Lịch chiếu của kênh đang xem ---------- */

const showList = new RowList<Show>($('shows'), (s, row) => {
  const now = Date.now();
  row.appendChild(el('span', 'time', clockText(s.start)));
  row.appendChild(el('span', 'name', s.title));
  if (s.stop <= now) row.classList.add('past');
  else if (s.start <= now) { const t = el('span', 'tag'); t.appendChild(icon('play', true)); t.appendChild(el('span', '', 'Đang chiếu')); row.appendChild(t); }
  else if (vnDate(s.start) !== vnDate(now)) row.appendChild(el('span', 'tag', 'Ngày mai'));
});
showList.focused = true;

function openGuide(): void {
  const c = current;
  if (!c) return;
  view = 'guide';
  hideBanner();
  $('guide-title').textContent = 'Lịch chiếu ' + c.name;
  $('guide-foot').textContent = '';
  $('guide-foot').appendChild(hint([['Lên / Xuống', 'Xem giờ khác'], ['Back', 'Đóng']]));
  const fill = () => {
    const now = Date.now();
    const list = guide.shows(c).filter((s) => vnDate(s.stop) >= vnDate(now));
    let at = 0;
    list.forEach((s, i) => { if (s.start <= now) at = i; });
    // Đặt chương trình đang chiếu gần đầu bảng, bên dưới là các chương trình sắp tới.
    showList.set(list, at + showList.rows);
    showList.select(at);
  };
  showList.empty = 'Đang tải lịch chiếu...';
  fill();
  $('guide').classList.add('show');
  touchList();
  guide.load(c, true).then(() => {
    if (view !== 'guide' || current !== c && current!.id !== c.id) return;
    showList.empty = 'Kênh này chưa có lịch chiếu.';
    const at = showList.current && showList.current.start;
    fill();
    if (at) showList.items.forEach((s, i) => { if (s.start === at) showList.select(i); });
  });
}
function closeGuide(): void {
  view = 'watch';
  clearTimeout(idleTimer);
  $('guide').classList.remove('show');
}
function pressGuide(k: Key): void {
  if (k === 'up' || k === 'down') showList.move(k === 'up' ? -1 : 1);
  else if (k === 'chUp' || k === 'chDown') showList.move((k === 'chUp' ? -1 : 1) * (showList.rows - 1));
  else if (k === 'list') { closeGuide(); openList(); }
  else closeGuide();
}

function sides(): Side[] {
  const count: { [id: string]: number } = {};
  for (const c of catalog.channels) count[c.category] = (count[c.category] || 0) + 1;
  const out: Side[] = [{ id: 'fav', name: 'Yêu thích', icon: 'star' }, { id: 'recent', name: 'Xem gần đây', icon: 'clock' }, { id: 'all', name: 'Tất cả kênh' }];
  for (const c of CATEGORIES) if (count[c.id]) out.push({ id: c.id, name: c.name, count: count[c.id] });
  out.push({ id: 'countries', name: 'Quốc gia', icon: 'globe' }, { id: 'settings', name: 'Cài đặt', icon: 'gear' });
  return out;
}

function itemsFor(side: string): Item[] {
  if (side === 'countries') return COUNTRIES.map((c): Item => ({ type: 'country', code: c[0], name: c[1] }));
  if (side === 'settings') return [
    { type: 'setting', id: 'text', name: 'Cỡ chữ', value: settings.bigText ? 'Rất lớn' : 'Lớn' },
    { type: 'setting', id: 'refresh', name: 'Cập nhật danh sách kênh', value: busyText || updatedText() },
    { type: 'setting', id: 'forgive', name: 'Thử lại các kênh tạm nghỉ', value: 'Bấm OK' },
    { type: 'setting', id: 'exit', name: 'Thoát Leo TV', value: '' },
  ];
  if (side === 'recent') return store.recent(country).map(byId).filter((c) => !!c).map((c): Item => ({ type: 'channel', channel: c! }));
  return catalog.channels
    .filter((c) => (side === 'fav' ? favourites.indexOf(c.id) >= 0 : side === 'all' || c.category === side))
    .map((channel): Item => ({ type: 'channel', channel }));
}

function updatedText(): string {
  const min = Math.round((Date.now() - catalog.updatedAt) / 60000);
  if (!catalog.updatedAt) return 'Chưa có';
  return min < 2 ? 'Vừa xong' : min < 60 ? `${min} phút trước` : min < 2880 ? `${Math.round(min / 60)} giờ trước` : `${Math.round(min / 1440)} ngày trước`;
}

const itemKey = (i: Item | undefined): string => (!i ? '' : i.type === 'channel' ? i.channel.id : i.type === 'country' ? i.code : i.id);

function fillItems(keep?: string): void {
  const side = sideList.current!.id;
  const items = itemsFor(side);
  let at = -1;
  const want = keep || (side === 'countries' ? country : current ? current.id : '');
  items.forEach((it, i) => { if (itemKey(it) === want) at = i; });
  itemList.empty = side === 'fav'
    ? 'Chưa có kênh yêu thích. Chọn một kênh rồi bấm phím Phải để thêm vào đây.'
    : side === 'recent' ? 'Chưa có kênh nào. Kênh bạn xem sẽ tự hiện ở đây.'
    : refreshing ? 'Đang tải danh sách kênh...' : 'Chưa tải được kênh. Vào Cài đặt, chọn Cập nhật danh sách kênh.';
  itemList.set(items, Math.max(0, at));
  const channelMode = side !== 'countries' && side !== 'settings';
  const foot = $('panel-foot');
  foot.textContent = '';
  foot.appendChild(hint(channelMode
    ? [['OK', 'Xem'], ['Phải', 'Yêu thích'], ['Số', 'Đến kênh'], ['Back', 'Đóng']]
    : [['OK', 'Chọn'], ['Trái', 'Danh mục'], ['Back', 'Đóng']]));
}

function rebuildList(keepPlace: boolean, side?: string): void {
  const wantSide = side || (sideList.current && sideList.current.id) || 'all';
  const keep = keepPlace ? itemKey(itemList.current) : undefined;
  const s = sides();
  const ids = s.map((x) => x.id);
  const at = ids.indexOf(ids.indexOf(wantSide) >= 0 ? wantSide : 'all');
  sideList.set(s, at);
  fillItems(keep);
  $('panel-country').textContent = countryName(country);
}

const countryName = (code: string): string => (COUNTRIES.filter((c) => c[0] === code)[0] || ['', code.toUpperCase()])[1];

function focusColumn(items: boolean): void {
  if (items && !itemList.items.length) items = false;
  itemList.focused = items;
  sideList.focused = !items;
  sideList.render();
  itemList.render();
}

function openList(): void {
  view = 'list';
  hideBanner();
  const cat = current ? current.category : 'all';
  rebuildList(false, catalog.channels.length ? cat : 'countries');
  focusColumn(true);
  $('panel').classList.add('show');
  touchList();
}
function closeList(): void {
  view = 'watch';
  clearTimeout(idleTimer);
  $('panel').classList.remove('show');
}

/** Bỏ quên danh sách thì tự đóng sau một phút, trả lại hình. */
let idleTimer: any = 0;
function touchList(): void {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (view === 'list') closeList(); else if (view === 'guide') closeGuide(); }, 60000);
}

function toggleFavourite(c: Channel): void {
  const at = favourites.indexOf(c.id);
  if (at >= 0) favourites.splice(at, 1); else favourites.push(c.id);
  store.setFavourites(country, favourites);
  toast(at >= 0 ? `Đã bỏ ${c.name} khỏi Yêu thích` : `Đã thêm ${c.name} vào Yêu thích`);
  if (view === 'list') {
    if (sideList.current!.id === 'fav') { const i = itemList.index; fillItems(); itemList.select(i); focusColumn(true); }
    else itemList.render();
  }
}

function choose(it: Item | undefined): void {
  if (!it) return;
  if (it.type === 'channel') { closeList(); tune(it.channel); }
  else if (it.type === 'country') changeCountry(it.code);
  else runSetting(it.id);
}

function runSetting(id: string): void {
  if (id === 'text') {
    settings.bigText = !settings.bigText;
    store.setSettings(settings);
    applySettings();
    rebuildList(true);
  } else if (id === 'refresh') {
    if (busyText) return;
    busyText = 'Đang tải...';
    rebuildList(true);
    refresh().then((ok) => { toast(ok ? 'Đã cập nhật danh sách kênh' : 'Chưa cập nhật được, vẫn dùng danh sách cũ'); }, () => undefined)
      .then(() => { busyText = ''; if (view === 'list') { rebuildList(true); } });
  } else if (id === 'forgive') {
    health.forgive();
    toast('Đã mở lại các kênh tạm nghỉ');
  } else openExit();
}

function applySettings(): void {
  document.body.classList.toggle('big', settings.bigText);
  sideList.rows = itemList.rows = showList.rows = settings.bigText ? 6 : 8;
}

function changeCountry(code: string): void {
  if (code !== country) {
    country = code;
    store.setCountry(code);
    favourites = store.favourites(code);
    catalog = loadCatalog(code);
  }
  rebuildList(false, 'all');
  focusColumn(true);
  if (Date.now() - catalog.updatedAt < REFRESH_EVERY) return;
  refresh().then((ok) => {
    if (country !== code || view !== 'list') return;
    if (!catalog.channels.length && !ok) rebuildList(false);
    focusColumn(true);
  }, () => undefined);
}

/* ---------- Bấm số để đến kênh ---------- */

let digits = '';
let digitTimer: any = 0;
function pressDigit(n: number): void {
  if (!digits && n === 0) return;
  digits = (digits + n).slice(-4);
  const value = +digits;
  const hit = catalog.channels.filter((c) => c.number === value)[0];
  $('dial-number').textContent = digits;
  $('dial-name').textContent = hit ? hit.name : 'Chưa có kênh số này';
  $('dial').hidden = false;
  clearTimeout(digitTimer);
  // Không còn số kênh nào dài hơn thì chuyển luôn, khỏi chờ.
  const longer = catalog.channels.some((c) => c.number > value && String(c.number).indexOf(digits) === 0);
  digitTimer = setTimeout(goToNumber, longer || !hit ? 2000 : 700);
}
function goToNumber(): void {
  clearTimeout(digitTimer);
  const hit = catalog.channels.filter((c) => c.number === +digits)[0];
  digits = '';
  $('dial').hidden = true;
  if (!hit) return;
  if (view === 'list') closeList(); else if (view === 'guide') closeGuide();
  tune(hit);
}
function cancelDigits(): void { clearTimeout(digitTimer); digits = ''; $('dial').hidden = true; }

/* ---------- Hỏi trước khi thoát ---------- */

let exitYes = false;
function openExit(): void {
  if (view === 'list') closeList();
  view = 'exit';
  exitYes = false;
  hideBanner();
  $('exit').hidden = false;
  drawExit();
}
function drawExit(): void {
  $('exit-stay').className = 'button' + (exitYes ? '' : ' focus');
  $('exit-leave').className = 'button' + (exitYes ? ' focus' : '');
}
function closeExit(): void { view = 'watch'; $('exit').hidden = true; }
function quit(): void {
  engine.stop();
  if (__ANDROID__) { LeoNative.exit(); return; }
  try { tizen.application.getCurrentApplication().exit(); } catch (e) { closeExit(); }
}

/* ---------- Điều khiển từ xa ---------- */

let okTimer: any = 0;
let okDown = false;
let okHeld = false;

function favouriteUnderCursor(): void {
  if (view === 'watch' && current) toggleFavourite(current);
  else if (view === 'list' && itemList.focused && itemList.current && itemList.current.type === 'channel') toggleFavourite(itemList.current.channel);
}

/** Phím từ DOM, hoặc từ Android qua leoHost.onKey. */
type KeyPress = Pick<KeyboardEvent, 'keyCode' | 'repeat' | 'preventDefault'>;

function onKeyDown(ev: KeyPress): void {
  const k = keyOf(ev.keyCode);
  if (k === null) return;
  ev.preventDefault();
  if (view === 'list' || view === 'guide') touchList();
  if (k === 'ok') {
    if (okDown && ev.repeat) return;
    okDown = true;
    okHeld = false;
    clearTimeout(okTimer);
    if ((view === 'watch' || view === 'list') && !digits) okTimer = setTimeout(() => { okHeld = true; favouriteUnderCursor(); }, 800);
    return;
  }
  press(k);
}
function onKeyUp(ev: KeyPress): void {
  if (keyOf(ev.keyCode) !== 'ok' || !okDown) return;
  okDown = false;
  clearTimeout(okTimer);
  if (!okHeld) press('ok');
}

function press(k: Key): void {
  if (typeof k === 'number') { if (view !== 'exit') pressDigit(k); return; }
  if (digits) {
    if (k === 'ok') { goToNumber(); return; }
    cancelDigits();
    if (k === 'back') return;
  }
  if (k === 'exit') { quit(); return; }
  if (view === 'watch') pressWatch(k); else if (view === 'list') pressList(k); else if (view === 'guide') pressGuide(k); else pressExit(k);
}

function pressWatch(k: Key): void {
  // Số tăng dần: Lên và CH+ sang số lớn hơn, như tivi thường.
  if (k === 'up' || k === 'chUp') zap(1);
  else if (k === 'down' || k === 'chDown') zap(-1);
  else if (k === 'ok' || k === 'left' || k === 'list') openList();
  else if (k === 'right' || k === 'guide') openGuide();
  else if (k === 'info') { if (bannerShown) hideBanner(); else showBanner(8000); }
  else if (k === 'back') { if (bannerShown && engineState && engineState.kind === 'playing') hideBanner(); else openExit(); }
}

function pressList(k: Key): void {
  if (k === 'back' || k === 'list') { closeList(); return; }
  const list: RowList<any> = itemList.focused ? itemList : sideList;
  if (k === 'up' || k === 'down') {
    if (list.move(k === 'up' ? -1 : 1) && list === sideList) fillItems();
  } else if (k === 'chUp' || k === 'chDown') {
    if (list.move((k === 'chUp' ? -1 : 1) * (list.rows - 1)) && list === sideList) fillItems();
  } else if (k === 'left') {
    if (itemList.focused) focusColumn(false);
  } else if (k === 'right') {
    if (!itemList.focused) focusColumn(true); else favouriteUnderCursor();
  } else if (k === 'ok') {
    if (itemList.focused) choose(itemList.current); else focusColumn(true);
  }
}

function pressExit(k: Key): void {
  if (k === 'left' || k === 'right' || k === 'up' || k === 'down') { exitYes = !exitYes; drawExit(); }
  else if (k === 'back') closeExit();
  else if (k === 'ok') { if (exitYes) quit(); else closeExit(); }
}

/* ---------- Khởi động ---------- */

function clockText(t: number): string {
  const d = new Date(t);
  const two = (n: number) => (n < 10 ? '0' : '') + n;
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

function tick(): void {
  $('clock').textContent = clockText(Date.now());
}

/** Máy tính và Android TV: thu phóng khung 1920x1080 cho vừa màn, giữ đúng tỉ lệ 16:9. Tivi Samsung luôn đúng 1920x1080. */
function fitWindow(): void {
  const w = window.innerWidth, h = window.innerHeight;
  const k = Math.min(w / 1920, h / 1080);
  // Trên Android, hình nằm dưới WebView nên nền phải để trong suốt.
  document.documentElement.style.cssText = 'width:100%;height:100%' + (__ANDROID__ ? '' : ';background:#000');
  document.body.style.cssText = `position:absolute;left:${(w - 1920 * k) / 2}px;top:${(h - 1080 * k) / 2}px;transform-origin:0 0;transform:scale(${k})`;
}

function start(): void {
  applySettings();
  tick();
  setInterval(tick, 10000);
  if (__ANDROID__) {
    // Mọi phím điều khiển đều do Android gửi sang, không có sự kiện DOM.
    leoHost().onKey = (keyCode, down, repeat) => (down ? onKeyDown : onKeyUp)({ keyCode, repeat: !!repeat, preventDefault() {} });
  } else {
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
  }
  if (__BROWSER__ || __ANDROID__) {
    fitWindow();
    window.addEventListener('resize', fitWindow);
  } else {
    registerTvKeys();
    try { webapis.appcommon.setScreenSaver(webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF); } catch (e) { /* bỏ qua */ }
  }
  // Chuyển sang app khác rồi quay lại: đóng luồng và mở lại, vì truyền hình trực tiếp không tạm dừng được.
  document.addEventListener('visibilitychange', () => {
    okDown = false;
    clearTimeout(okTimer);
    if (document.hidden) { if (!__BROWSER__) engine.stop(); }
    else if (!__BROWSER__ && current) tune(current);
  });

  const last = store.lastChannel(country);
  const first = (last && (byId(last.id) || last)) || catalog.channels[0];
  if (first) tune(first); else openList();

  const update = () => { refresh().then(() => surveyStreams(), () => undefined); };
  setTimeout(update, 4000); // nhường mạng cho hình lên trước
  setInterval(update, REFRESH_EVERY);
}

start();
