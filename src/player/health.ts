import type { Channel, Stream } from '../types.ts';
import { isTouchyHost } from './manifest.ts';

/** f: số lần lỗi liên tiếp, u: tránh dùng tới lúc này, h: độ cao hình đo thật, t: lần ghi cuối. */
export interface HealthEntry { f?: number; u?: number; h?: number; t: number }
export type HealthData = { [url: string]: HealthEntry };

const MINUTE = 60000;
const MAX_PAUSE = 6 * 60 * MINUTE;
const MAX_ENTRIES = 800;

const OFFICIAL = /(?:^|\.)(?:vtvdigital\.vn|vtv\.vn|vtvprime\.vn|qpvn\.vn|canthotv\.vn|angiangtv\.vn|gialaitv\.vn|ctvcamau\.vn|huetv\.com\.vn|sonlatv\.vn|thainguyentv\.vn|tuyenquangtv\.vn|drt\.vn|bao[a-z]+\.vn)$/;

export class Health {
  data: HealthData;
  private save: (d: HealthData) => void;
  private now: () => number;

  constructor(data: HealthData, save: (d: HealthData) => void, now: () => number = Date.now) {
    this.data = data;
    this.save = save;
    this.now = now;
  }

  private entry(url: string): HealthEntry {
    const e = this.data[url] || (this.data[url] = { t: 0 });
    e.t = this.now();
    return e;
  }

  failed(url: string, pause?: number): void {
    const e = this.entry(url);
    e.f = Math.min((e.f || 0) + 1, 8);
    // Link trung gian thường hỏng vài giây rồi lại được: chỉ cho nghỉ rất ngắn.
    const rest = isTouchyHost(url) ? MINUTE / 2 : Math.min(10 * MINUTE * Math.pow(2, e.f - 1), MAX_PAUSE);
    e.u = this.now() + (pause || rest);
    this.commit();
  }

  worked(url: string, height?: number): void {
    const e = this.entry(url);
    delete e.f;
    delete e.u;
    // Trình phát có thể tạm hạ mức nét khi mạng chậm; nhớ mức cao nhất luồng này từng đạt.
    if (height) e.h = Math.max(e.h || 0, height);
    this.commit();
  }

  /** Quên mọi lỗi, giữ lại độ nét đã đo. */
  forgive(): void {
    for (const url of Object.keys(this.data)) { delete this.data[url].f; delete this.data[url].u; }
    this.commit();
  }

  private commit(): void {
    const keys = Object.keys(this.data);
    if (keys.length > MAX_ENTRIES) {
      keys.sort((a, b) => this.data[a].t - this.data[b].t);
      for (const k of keys.slice(0, keys.length - MAX_ENTRIES + 100)) delete this.data[k];
    }
    this.save(this.data);
  }

  isResting(url: string): boolean {
    const e = this.data[url];
    return !!(e && e.u && e.u > this.now());
  }

  heightOf(s: Stream): number {
    const e = this.data[s.url];
    return (e && e.h) || s.height;
  }

  /** Mọi luồng của kênh đều vừa lỗi. */
  isDown(c: Channel): boolean {
    return c.streams.every((s) => this.isResting(s.url));
  }

  /** Luồng đang tốt trước, rồi nét nhất, rồi luồng của chính đài. */
  rank(streams: Stream[]): Stream[] {
    const score = (s: Stream): number[] => {
      const host = (s.url.match(/^https?:\/\/([^/:]+)/i) || ['', ''])[1].toLowerCase();
      return [
        this.isResting(s.url) ? 1 : 0,
        s.needsReferrer ? 1 : 0, // tivi không gửi được referrer nên thường bị từ chối
        -(this.heightOf(s) || 600), // chưa biết độ nét: xếp dưới 720p, trên 576p
        OFFICIAL.test(host) ? 0 : 1,
      ];
    };
    return streams
      .map((s, i) => ({ s, k: score(s).concat(i) }))
      .sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return a.k[i] - b.k[i]; return 0; })
      .map((x) => x.s);
  }
}
