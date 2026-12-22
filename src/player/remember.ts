import type { Stream } from '../types.ts';
import { httpGet } from '../host.ts';
import type { PlayerEvents, VideoPlayer } from './engine.ts';
import { isTouchyHost } from './manifest.ts';

/** Địa chỉ thật đã tìm được cho mỗi link trung gian, kèm hạn dùng (ms). */
export interface Places { [url: string]: { at: string; until: number } }

/** Trả về địa chỉ thật; null = nguồn trả lời nhưng chưa có link; undefined = không hỏi được. */
export type Locate = (url: string) => Promise<string | null | undefined>;

const TRIES = 4;
const GAP = 1500;
const MAX_AGE = 12 * 3600e3;
const MARGIN = 30 * 60e3;

function expiry(url: string, now: number): number {
  const m = /\/(\d{13})\//.exec(url); // VieON ghi giờ hết hạn trong đường dẫn
  return Math.min(now + MAX_AGE, m ? +m[1] - MARGIN : Infinity);
}

/**
 * dethich.pw chỉ chuyển hướng sang luồng thật, và thỉnh thoảng trả link hỏng rồi vài giây sau lại được.
 * Lớp này hỏi lại vài lần và nhớ link tốt, để đổi kênh qua lại không phải hỏi nguồn nữa.
 */
export class RememberingPlayer implements VideoPlayer {
  private inner: VideoPlayer;
  private locate: Locate;
  private places: Places;
  private save: (p: Places) => void;
  private token = 0;
  private timer: any = 0;

  constructor(inner: VideoPlayer, locate: Locate, places: Places, save: (p: Places) => void) {
    this.inner = inner;
    this.locate = locate;
    this.places = places;
    this.save = save;
  }

  open(stream: Stream, gentle: boolean, ev: PlayerEvents): void {
    this.close();
    if (!isTouchyHost(stream.url)) { this.inner.open(stream, gentle, ev); return; }
    const id = this.token;
    const known = this.places[stream.url];
    if (!known || known.until < Date.now()) { this.search(id, stream, gentle, ev, 1); return; }
    this.inner.open(Object.assign({}, stream, { url: known.at }), gentle, {
      onPlaying: ev.onPlaying,
      onBuffering: ev.onBuffering,
      onError: () => {
        if (id !== this.token) return;
        this.forget(stream.url);
        this.inner.close();
        this.search(id, stream, gentle, ev, 1);
      },
    });
  }

  private search(id: number, stream: Stream, gentle: boolean, ev: PlayerEvents, attempt: number): void {
    this.locate(stream.url).catch(() => undefined).then((at) => {
      if (id !== this.token) return;
      if (at === null) {
        if (attempt >= TRIES) { ev.onError('no-link'); return; }
        this.timer = setTimeout(() => this.search(id, stream, gentle, ev, attempt + 1), GAP);
        return;
      }
      if (at) {
        this.places[stream.url] = { at, until: expiry(at, Date.now()) };
        this.save(this.places);
      }
      this.inner.open(at ? Object.assign({}, stream, { url: at }) : stream, gentle, {
        onPlaying: ev.onPlaying,
        onBuffering: ev.onBuffering,
        onError: (r) => { if (id === this.token) { this.forget(stream.url); ev.onError(r); } },
      });
    });
  }

  private forget(url: string): void {
    delete this.places[url];
    this.save(this.places);
  }

  close(): void {
    this.token++;
    clearTimeout(this.timer);
    this.inner.close();
  }
}

/** Mở link trung gian và xem cuối cùng nó dẫn tới đâu. */
export function locateByRequest(ask: (url: string) => string): Locate {
  const found = (at: string) => (at && !isTouchyHost(at) ? at : undefined);
  if (__ANDROID__) return (url) => httpGet(ask(url), 5000).then((r) => {
    if (!r.status) return undefined;
    return r.status !== 200 || r.body.indexOf('#EXTM3U') < 0 ? null : found(r.finalUrl);
  });
  return (url) => new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open('GET', ask(url));
    x.timeout = 5000;
    x.onload = () => {
      if (x.status !== 200 || x.responseText.indexOf('#EXTM3U') < 0) { resolve(null); return; }
      resolve(found(x.getResponseHeader('x-final-url') || x.responseURL));
    };
    x.onerror = () => resolve(undefined);
    x.ontimeout = () => resolve(undefined);
    x.send();
  });
}
