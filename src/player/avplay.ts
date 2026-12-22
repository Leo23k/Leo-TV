import type { Stream } from '../types.ts';
import type { PlayerEvents, VideoPlayer } from './engine.ts';

/** Trình phát gốc của tivi Samsung. */
export class AvPlayer implements VideoPlayer {
  private token = 0;

  open(stream: Stream, gentle: boolean, ev: PlayerEvents): void {
    this.close();
    const id = ++this.token;
    const live = () => id === this.token;
    const av = webapis.avplay;
    let shown = false;
    const playing = () => { if (live()) { shown = true; ev.onPlaying(this.videoHeight()); } };
    try {
      av.open(stream.url);
      av.setListener({
        onbufferingstart: () => { if (live()) ev.onBuffering(true); },
        onbufferingcomplete: () => { if (live()) ev.onBuffering(false); },
        // Đổi mức nét giữa chừng: cập nhật lại độ cao hình.
        onevent: (type: string) => { if (shown && /RESOLUTION|BITRATE/i.test(String(type))) playing(); },
        onerror: (e: any) => { if (live()) ev.onError(String(e)); },
        onstreamcompleted: () => { if (live()) ev.onError('ended'); },
        oncurrentplaytime: () => { if (!shown) playing(); },
      });
      av.setDisplayRect(0, 0, 1920, 1080);
      av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
      this.option('ADAPTIVE_INFO', gentle
        ? 'STARTBITRATE=AVERAGE|SKIPBITRATE=AVERAGE'
        : 'STARTBITRATE=HIGHEST|SKIPBITRATE=HIGHEST');
      if (stream.userAgent) this.option('USER_AGENT', stream.userAgent);
      av.prepareAsync(
        () => { if (live()) { try { av.play(); } catch (e) { ev.onError(String(e)); } } },
        (e: any) => { if (live()) ev.onError(String((e && e.name) || e)); },
      );
    } catch (e) {
      // Báo lỗi ở lượt sau để engine không bị gọi lồng nhau.
      setTimeout(() => { if (live()) ev.onError(String(e)); }, 0);
    }
  }

  private option(key: string, value: string): void {
    try { webapis.avplay.setStreamingProperty(key, value); } catch (e) { /* đời tivi này không hỗ trợ */ }
  }

  private videoHeight(): number {
    try {
      for (const t of webapis.avplay.getCurrentStreamInfo()) {
        if (t.type !== 'VIDEO') continue;
        const x = JSON.parse(t.extra_info);
        return +(x.Height || x.height) || 0;
      }
    } catch (e) { /* chưa có thông tin */ }
    return 0;
  }

  close(): void {
    this.token++;
    try { webapis.avplay.stop(); } catch (e) { /* chưa phát */ }
    try { webapis.avplay.close(); } catch (e) { /* chưa mở */ }
  }
}
