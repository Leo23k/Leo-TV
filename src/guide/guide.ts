import type { Channel } from '../types.ts';
import { nameKey } from '../catalog/normalize.ts';

/** Lịch chiếu lấy từ API công khai của VNEPG, tải từng kênh từng ngày cho nhẹ tivi. Chỉ có kênh Việt Nam. */
const API = 'https://epg.io.vn/api/v1';
const DAY = 86400000;
/** Hỏi không được thì nghỉ chừng này mới hỏi lại. */
const REST = 5 * 60000;
/** Đài hay sửa lịch trong ngày, nên lâu lâu tải lại. */
const FRESH = 3 * 3600000;

export interface Show { start: number; stop: number; title: string }
export interface NowNext { now?: Show; next?: Show }
/** Khoá tên kênh -> mã kênh bên VNEPG. */
export type GuideIds = { [key: string]: string };
type Get = (url: string) => Promise<string>;

interface Day { at: number; shows: Show[] | null }

/** Ngày theo giờ Việt Nam, dù tivi đặt múi giờ nào. */
export const vnDate = (t: number): string => new Date(t + 7 * 3600000).toISOString().slice(0, 10);

/** Tên chung chung như "Phim truyện" thì ghép thêm tên phim ở phần mô tả ngắn. */
export function showTitle(title: string, description: string): string {
  const t = (title || '').trim(), d = (description || '').trim();
  if (!d || d.length > 80 || t.indexOf(d) >= 0) return t || d;
  return d.indexOf(t) === 0 ? d : `${t}: ${d}`;
}

export function idsFrom(rows: { id: string; name: string }[]): GuideIds {
  const ids: GuideIds = {};
  for (const r of rows) for (const k of [nameKey(r.name), r.id.replace(/hd$/, '')]) if (k && !ids[k]) ids[k] = r.id;
  return ids;
}

export function matchId(ids: GuideIds, c: Channel): string | undefined {
  const own = c.id.replace(/^vn:/, '');
  let k = nameKey(c.name);
  if (ids[own] || ids[k]) return ids[own] || ids[k];
  // "AXN Asia Vietnam" bên kho kênh là "AXN" bên lịch.
  while (/.(?:vietnam|asia)$/.test(k)) {
    k = k.replace(/(?:vietnam|asia)$/, '');
    if (ids[k]) return ids[k];
  }
  return undefined;
}

export class Guide {
  private days: { [key: string]: Day } = {};
  private asking: { [key: string]: Promise<void> } = {};
  private idsAt = 0;
  private get: Get;
  private ids: GuideIds;
  private saveIds: (ids: GuideIds) => void;

  constructor(get: Get, ids: GuideIds, saveIds: (ids: GuideIds) => void) {
    this.get = get;
    this.ids = ids;
    this.saveIds = saveIds;
  }

  /** Các chương trình đã tải của hôm qua, hôm nay và ngày mai, theo thứ tự giờ. */
  shows(c: Channel): Show[] {
    const id = this.idOf(c), now = Date.now(), out: Show[] = [];
    if (!id) return out;
    for (const t of [now - DAY, now, now + DAY]) {
      const d = this.days[id + vnDate(t)];
      for (const s of (d && d.shows) || []) if (!out.length || s.start > out[out.length - 1].start) out.push(s);
    }
    return out;
  }

  nowNext(c: Channel): NowNext {
    const t = Date.now(), all = this.shows(c);
    return { now: all.filter((s) => s.start <= t && s.stop > t)[0], next: all.filter((s) => s.start > t)[0] };
  }

  /** Tải đủ để biết đang chiếu gì và tiếp theo là gì; full = thêm trọn ngày mai. Không bao giờ báo lỗi ra ngoài. */
  async load(c: Channel, full = false): Promise<void> {
    if (c.id.indexOf('vn:') !== 0) return;
    await this.once('ids', () => this.loadIds());
    const id = this.idOf(c);
    if (!id) return;
    const now = Date.now();
    await this.loadDay(id, now);
    const has = this.nowNext(c);
    const first = this.shows(c)[0];
    // Chương trình vắt qua nửa đêm nằm ở lịch hôm trước.
    if (!has.now && first && first.start > now) await this.loadDay(id, now - DAY);
    if (full || !has.next) await this.loadDay(id, now + DAY);
  }

  private idOf(c: Channel): string | undefined {
    return c.id.indexOf('vn:') === 0 ? matchId(this.ids, c) : undefined;
  }

  private once(key: string, work: () => Promise<void>): Promise<void> {
    if (!this.asking[key]) {
      const done = () => { delete this.asking[key]; };
      this.asking[key] = work().then(done, done);
    }
    return this.asking[key];
  }

  private async loadIds(): Promise<void> {
    if (Date.now() - this.idsAt < (Object.keys(this.ids).length ? DAY : REST)) return;
    this.idsAt = Date.now();
    const ids = idsFrom(JSON.parse(await this.get(API + '/channels')).data);
    if (!Object.keys(ids).length) return;
    this.ids = ids;
    this.saveIds(ids);
  }

  private loadDay(id: string, t: number): Promise<void> {
    const date = vnDate(t), key = id + date, old = this.days[key];
    if (old && Date.now() - old.at < (old.shows ? FRESH : REST)) return Promise.resolve();
    return this.once(key, async () => {
      // Đánh dấu trước, để hỏng thì vẫn giữ lịch cũ và nghỉ một lúc.
      this.days[key] = { at: old && old.shows ? Date.now() - FRESH + REST : Date.now(), shows: old ? old.shows : null };
      const rows = JSON.parse(await this.get(`${API}/guide?channel=${encodeURIComponent(id)}&date=${date}`)).data;
      const shows: Show[] = rows
        .map((r: any): Show => ({ start: Date.parse(r.start), stop: Date.parse(r.stop), title: showTitle(r.title, r.description) }))
        .filter((s: Show) => s.title && s.stop > s.start)
        .sort((a: Show, b: Show) => a.start - b.start);
      this.days[key] = { at: Date.now(), shows };
      // Bỏ lịch của những ngày đã qua.
      const oldest = vnDate(Date.now() - DAY);
      for (const k of Object.keys(this.days)) if (k.slice(-10) < oldest) delete this.days[k];
    });
  }
}
