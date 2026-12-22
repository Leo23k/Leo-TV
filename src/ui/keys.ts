export type Key = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'chUp' | 'chDown' | 'list' | 'info' | 'guide' | 'exit' | number;

const CODES: { [code: number]: Key } = {
  38: 'up', 40: 'down', 37: 'left', 39: 'right', 13: 'ok',
  10009: 'back', 27: 'back', 8: 'back',
  427: 'chUp', 428: 'chDown', 33: 'chUp', 34: 'chDown',
  10073: 'list', 458: 'guide', 457: 'info', 10182: 'exit',
};

export function keyOf(code: number): Key | null {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 96 && code <= 105) return code - 96;
  return CODES[code] || null;
}

export function registerTvKeys(): void {
  const names = ['ChannelUp', 'ChannelDown', 'ChannelList', 'Guide', 'Info'];
  for (let i = 0; i < 10; i++) names.push(String(i));
  for (const n of names) {
    try { tizen.tvinputdevice.registerKey(n); } catch (e) { /* điều khiển không có phím này */ }
  }
}
