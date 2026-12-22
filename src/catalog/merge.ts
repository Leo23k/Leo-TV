import type { Catalog, Channel, RawEntry, SourceId, Stream } from '../types.ts';
import { HIDDEN_CATEGORY, categoryFromGroup } from './categories.ts';
import { cleanName, labelledHeight, nameKey, stableId } from './normalize.ts';
import { BACKUPS } from './backups.ts';
import { VIETNAM, VIETNAM_FREE_START } from './vietnam.ts';

/** Kho này chỉ bổ sung luồng cho kênh có trong bảng chuẩn, không tạo kênh mới. */
const BACKUP_ONLY: SourceId = 'thung65';

export type NumberBook = { [channelId: string]: number };

interface Draft { id: string; name: string; category: string; number: number; logo?: string; streams: Stream[] }

function addStream(list: Stream[], e: RawEntry): void {
  const height = e.source === BACKUP_ONLY ? 0 : labelledHeight(e.name); // nhãn của kho dự phòng không đáng tin
  const same = list.filter((s) => s.url === e.url)[0];
  if (same) {
    if (same.sources.indexOf(e.source) < 0) same.sources.push(e.source);
    same.height = Math.max(same.height, height);
    same.userAgent = same.userAgent || e.userAgent;
    return;
  }
  const s: Stream = { url: e.url, sources: [e.source], height };
  if (e.userAgent) s.userAgent = e.userAgent;
  if (e.needsReferrer) s.needsReferrer = true;
  list.push(s);
}

/**
 * Gộp mọi kho thành một danh sách, mỗi kênh một mục.
 * Thứ tự khớp: bảng chuẩn Việt Nam -> tvg-id -> cùng địa chỉ -> cùng tên. Không bao giờ ghép "gần giống".
 * `book` ghi số kênh đã cấp để số không nhảy khi nguồn thay đổi; hàm này bổ sung trực tiếp vào đó.
 */
export function mergeEntries(country: string, entries: RawEntry[], book: NumberBook, now: number): Catalog {
  if (country === 'vn') entries = entries.concat(BACKUPS);
  const byId: { [id: string]: Draft } = Object.create(null);
  const byUrl: { [url: string]: Draft } = Object.create(null);
  const byName: { [key: string]: Draft } = Object.create(null);
  let all: Draft[] = [];

  // Mục có mã chuẩn đi trước để mục không mã tìm được đúng nhóm.
  const ordered = entries.filter((e) => stableId(e.tvgId)).concat(entries.filter((e) => !stableId(e.tvgId)));

  for (const e of ordered) {
    const key = nameKey(e.name);
    if (!key) continue;
    const sid = stableId(e.tvgId);
    const known = country === 'vn'
      ? VIETNAM[key] || (sid && /\.vn$/.test(sid) ? VIETNAM[nameKey(sid.slice(0, -3).replace(/tv(\d*)$/, ' tv$1'))] || VIETNAM[sid.slice(0, -3)] : undefined)
      : undefined;
    if (!known && e.source === BACKUP_ONLY) continue;
    const id = known ? 'vn:' + known.key : sid || 'name:' + key;

    let d: Draft | undefined = byId[id];
    if (!d && !known && !sid) d = byUrl[e.url] || byName[key];
    if (!d) {
      d = {
        id,
        name: known ? known.name : cleanName(e.name),
        category: known ? known.category : categoryFromGroup(e.group),
        number: known ? known.number : 0,
        streams: [],
      };
      byId[id] = d;
      all.push(d);
    }
    if (!known && (d.category === 'other' || d.category === 'general')) {
      const c = categoryFromGroup(e.group);
      if (c !== 'other') d.category = c;
    }
    if (!d.logo && e.logo && /^https?:/.test(e.logo)) d.logo = e.logo;
    addStream(d.streams, e);
    byUrl[e.url] = byUrl[e.url] || d;
    byName[key] = byName[key] || d;
  }

  all = all.filter((d) => d.category !== HIDDEN_CATEGORY);

  const used: { [n: number]: boolean } = Object.create(null);
  let next = country === 'vn' ? VIETNAM_FREE_START : 1;
  for (const id of Object.keys(book)) next = Math.max(next, book[id] + 1);
  for (const d of all) if (d.number) used[d.number] = true;
  const fresh = all.filter((d) => !d.number);
  fresh.sort((a, b) => (nameKey(a.name) < nameKey(b.name) ? -1 : 1));
  for (const d of fresh) {
    if (!book[d.id] || used[book[d.id]]) book[d.id] = next++;
    d.number = book[d.id];
    used[d.number] = true;
  }

  all.sort((a, b) => a.number - b.number);
  return { country, updatedAt: now, channels: all as Channel[] };
}

/** Kho nào tải lỗi thì dùng lại phần của kho đó trong danh sách cũ, để kênh không biến mất. */
export function reviveEntries(old: Catalog | null, failed: SourceId[]): RawEntry[] {
  const out: RawEntry[] = [];
  if (!old) return out;
  for (const c of old.channels) for (const s of c.streams) for (const source of s.sources) {
    if (failed.indexOf(source) < 0) continue;
    out.push({
      source,
      name: c.name + (s.height ? ` (${s.height}p)` : ''),
      url: s.url,
      tvgId: /^(?:vn|name):/.test(c.id) ? undefined : c.id,
      logo: c.logo,
      userAgent: s.userAgent,
      needsReferrer: s.needsReferrer,
      group: GROUP_OF[c.category],
    });
  }
  return out;
}

const GROUP_OF: { [c: string]: string } = {
  news: 'News', movies: 'Movies', sports: 'Sports', kids: 'Kids', music: 'Music', fun: 'Entertainment',
  know: 'Documentary', faith: 'Religious', general: 'General',
};
