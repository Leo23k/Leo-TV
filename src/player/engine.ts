import type { Channel, Stream } from '../types.ts';
import type { Health } from './health.ts';

export interface PlayerEvents {
  onPlaying(height: number): void;
  onBuffering(active: boolean): void;
  onError(reason: string): void;
}

/** Một trình phát chỉ mở một luồng; engine lo việc chọn và đổi luồng. */
export interface VideoPlayer {
  open(stream: Stream, gentle: boolean, events: PlayerEvents): void;
  close(): void;
}

export type EngineState =
  | { kind: 'opening' | 'switching' | 'playing' | 'buffering'; channel: Channel; height: number; index: number; total: number }
  /** retryAt: lúc tự thử lại; wait: tổng thời gian nghỉ (ms). */
  | { kind: 'failed' | 'offline'; channel: Channel; retryAt: number; wait: number };

export interface EngineOptions {
  startTimeout: number;
  stallTimeout: number;
  retryDelay: number;
  isOnline: () => boolean;
}

const DEFAULTS: EngineOptions = { startTimeout: 10000, stallTimeout: 10000, retryDelay: 15000, isOnline: () => true };
const STALL_WINDOW = 60000;
const STALL_LIMIT = 4;

export class Engine {
  private player: VideoPlayer;
  private health: Health;
  private notify: (s: EngineState) => void;
  private opt: EngineOptions;
  private session = 0;
  private channel: Channel | null = null;
  private queue: Stream[] = [];
  private index = 0;
  private height = 0;
  private started = false;
  private gentle = false;
  private stalls: number[] = [];
  private timer: any = 0;
  private settleTimer: any = 0;

  constructor(player: VideoPlayer, health: Health, notify: (s: EngineState) => void, opt?: Partial<EngineOptions>) {
    this.player = player;
    this.health = health;
    this.notify = notify;
    this.opt = Object.assign({}, DEFAULTS, opt);
  }

  play(channel: Channel): void {
    this.channel = channel;
    this.queue = this.health.rank(channel.streams);
    this.index = 0;
    this.gentle = false;
    this.open('opening');
  }

  retry(): void {
    if (this.channel) this.play(this.channel);
  }

  stop(): void {
    this.session++;
    this.clear();
    this.player.close();
  }

  private clear(): void {
    clearTimeout(this.timer);
    clearTimeout(this.settleTimer);
  }

  private emit(kind: 'opening' | 'switching' | 'playing' | 'buffering'): void {
    this.notify({ kind, channel: this.channel!, height: this.height, index: this.index, total: this.queue.length });
  }

  private open(kind: 'opening' | 'switching'): void {
    this.stop();
    const id = this.session;
    const stream = this.queue[this.index];
    if (!stream) { this.giveUp(); return; }
    this.started = false;
    this.stalls = [];
    this.height = this.health.heightOf(stream);
    this.emit(kind);
    this.timer = setTimeout(() => this.next(id, 'start-timeout'), this.opt.startTimeout);
    const live = () => id === this.session;
    this.player.open(stream, this.gentle, {
      onPlaying: (h) => { if (live()) this.playing(id, stream, h); },
      onBuffering: (b) => { if (live() && this.started) this.buffering(id, b); },
      onError: (r) => { if (live()) this.next(id, r); },
    });
  }

  private playing(id: number, stream: Stream, height: number): void {
    clearTimeout(this.timer);
    if (height) this.height = height;
    if (!this.started) {
      this.started = true;
      // Chạy yên một phút thì coi là ổn: lần lỗi sau được thử lại từ luồng nét nhất.
      this.settleTimer = setTimeout(() => {
        if (id !== this.session || !this.channel) return;
        this.queue = [stream].concat(this.health.rank(this.channel.streams).filter((s) => s.url !== stream.url));
        this.index = 0;
        this.gentle = false;
      }, STALL_WINDOW);
    }
    this.health.worked(stream.url, height);
    this.emit('playing');
  }

  private buffering(id: number, active: boolean): void {
    clearTimeout(this.timer);
    if (!active) { this.emit('playing'); return; }
    this.emit('buffering');
    const now = Date.now();
    this.stalls = this.stalls.filter((t) => now - t < STALL_WINDOW).concat(now);
    if (this.stalls.length >= STALL_LIMIT) { this.next(id, 'unstable'); return; }
    this.timer = setTimeout(() => this.next(id, 'stall'), this.opt.stallTimeout);
  }

  private next(id: number, reason: string): void {
    if (id !== this.session) return;
    if (!this.opt.isOnline()) { this.pauseThenRetry('offline'); return; }
    if (reason === 'unstable' && !this.gentle && this.index === this.queue.length - 1) {
      this.gentle = true; // chỉ còn luồng này: mở lại ở mức vừa phải thay vì bỏ
      this.open('switching');
      return;
    }
    this.health.failed(this.queue[this.index].url);
    this.index++;
    if (this.index < this.queue.length) this.open('switching');
    else this.giveUp();
  }

  private giveUp(): void { this.pauseThenRetry('failed'); }

  /** Dừng lại, báo người xem, và âm thầm thử lại; không tự nhảy kênh. */
  private pauseThenRetry(kind: 'failed' | 'offline'): void {
    this.stop();
    const id = this.session;
    const wait = kind === 'offline' ? 5000 : this.opt.retryDelay;
    this.notify({ kind, channel: this.channel!, retryAt: Date.now() + wait, wait });
    this.timer = setTimeout(() => { if (id === this.session) this.retry(); }, wait);
  }
}
