declare const __BROWSER__: boolean;
/** Bản Android TV: giao diện chạy trong WebView, xem android/BRIDGE.md. */
declare const __ANDROID__: boolean;
declare const LeoNative: {
  open(token: number, url: string, userAgent: string, gentle: boolean): void;
  close(): void;
  isOnline(): boolean;
  httpGet(id: number, url: string, timeoutMs: number): void;
  exit(): void;
};
/** Các hàm Android gọi vào web. */
interface LeoHost {
  onPlaying(token: number, height: number): void;
  onBuffering(token: number, active: boolean): void;
  onError(token: number, reason: string): void;
  onHttp(id: number, status: number, finalUrl: string, body: string): void;
  onKey(code: number, down: boolean, repeat: boolean): void;
}
interface Window { leoHost?: LeoHost }
declare const tizen: any;
declare const webapis: any;
