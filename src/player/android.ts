import type { Stream } from '../types.ts';
import type { PlayerEvents, VideoPlayer } from './engine.ts';
import { leoHost } from '../host.ts';

/** ExoPlayer bên Android. Mỗi lần mở mang một token; sự kiện của token cũ bị bỏ qua. */
export class AndroidPlayer implements VideoPlayer {
  private token = 0;
  private events: PlayerEvents | null = null;

  constructor() {
    const host = leoHost();
    const live = (t: number) => (t === this.token ? this.events : null);
    host.onPlaying = (t, height) => { const ev = live(t); if (ev) ev.onPlaying(height); };
    host.onBuffering = (t, active) => { const ev = live(t); if (ev) ev.onBuffering(active); };
    host.onError = (t, reason) => { const ev = live(t); if (ev) ev.onError(reason); };
  }

  open(stream: Stream, gentle: boolean, ev: PlayerEvents): void {
    const id = ++this.token; // Android tự đóng luồng cũ khi mở luồng mới
    this.events = ev;
    try {
      LeoNative.open(id, stream.url, stream.userAgent || '', gentle);
    } catch (e) {
      // Báo lỗi ở lượt sau để engine không bị gọi lồng nhau.
      setTimeout(() => { if (id === this.token) ev.onError(String(e)); }, 0);
    }
  }

  close(): void {
    this.token++;
    this.events = null;
    try { LeoNative.close(); } catch (e) { /* chưa mở */ }
  }
}
