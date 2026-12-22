import Hls from 'hls.js';
import type { Stream } from '../types.ts';
import type { PlayerEvents, VideoPlayer } from './engine.ts';

/** Máy chủ không cho trình duyệt đọc: đi qua scripts/relay.mjs trên máy tính. */
const NEEDS_RELAY = /^https:\/\/(dethich\.pw|livecdn[\w-]*\.vieon\.vn)\//;
export const viaRelay = (url: string) => 'http://localhost:5179/?u=' + encodeURIComponent(url);

/** Chỉ dùng để thử giao diện trên máy tính; nhiều luồng bị trình duyệt chặn (CORS) nhưng chạy trên tivi. */
export class BrowserPlayer implements VideoPlayer {
  private video: HTMLVideoElement;
  private hls: Hls | null = null;
  private token = 0;

  constructor(video: HTMLVideoElement) { this.video = video; }

  open(stream: Stream, gentle: boolean, ev: PlayerEvents): void {
    this.close();
    const id = ++this.token;
    const live = () => id === this.token;
    const v = this.video;
    v.onplaying = () => { if (live()) { ev.onPlaying(v.videoHeight); ev.onBuffering(false); } };
    v.onresize = () => { if (live() && v.videoHeight && !v.paused) ev.onPlaying(v.videoHeight); };
    v.onwaiting = () => { if (live()) ev.onBuffering(true); };
    const hls = (this.hls = new Hls({ abrEwmaDefaultEstimate: 2e7 }));
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (!gentle) hls.startLevel = hls.levels.length - 1;
      v.play().catch(() => { v.muted = true; v.play().catch(() => undefined); });
    });
    hls.on(Hls.Events.ERROR, (_e, d) => { if (live() && d.fatal) ev.onError(d.details); });
    hls.loadSource(NEEDS_RELAY.test(stream.url) ? viaRelay(stream.url) : stream.url);
    hls.attachMedia(v);
  }

  close(): void {
    this.token++;
    if (this.hls) this.hls.destroy();
    this.hls = null;
  }
}
