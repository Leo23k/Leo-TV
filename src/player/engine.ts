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
  /** retryAt: lúc tự thử lại; wait: tổng thời gian nghỉ (ms); blip: có thể chỉ trục trặc thoáng qua, đang gọi lại dồn. */
  | { kind: 'failed' | 'offline'; channel: Channel; retryAt: number; wait: number; blip: boolean; noSource: boolean };

export interface EngineOptions {
  startTimeout: number;
  stallTimeout: number;
  /** Nghỉ bao lâu trước mỗi lần thử lại; hết dãy thì lặp số cuối. */
  retrySteps: number[];
  isOnline: () => boolean;
}

const DEFAULTS: EngineOptions = { startTimeout: 10000, stallTimeout: 10000, retrySteps: [2000, 4000, 8000, 15000], isOnline: () => true };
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
  private attempt = 0;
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
    this.attempt = 0;
    this.begin(channel);
  }

  private begin(channel: Channel): void {
    this.channel = channel;
    this.queue = this.health.rank(channel.streams);
    // Mấy lần gọi lại đầu chỉ hỏi luồng có triển vọng, khỏi mất thời gian chờ link chết.
    if (this.isQuick()) {
      const good = this.queue.filter((s) => this.health.isPromising(s.url));
      if (good.length) this.queue = good;
    }
    this.index = 0;
    this.gentle = false;
    this.open('opening');
  }

  private isQuick(): boolean { return this.attempt > 0 && this.attempt < this.opt.retrySteps.length; }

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
        this.attempt = 0;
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
    const channel = this.channel!;
    const steps = this.opt.retrySteps;
    if (kind === 'failed') this.attempt++;
    const wait = kind === 'offline' ? 5000 : steps[Math.min(this.attempt, steps.length) - 1];
    this.notify({
      kind, channel, retryAt: Date.now() + wait, wait,
      blip: kind === 'failed' && this.isQuick(),
      noSource: kind === 'failed' && this.attempt > 1 && !channel.streams.some((s) => this.health.isPromising(s.url)),
    });
    this.timer = setTimeout(() => { if (id === this.session) this.begin(channel); }, wait);
  }
}
