import type { RawEntry } from '../types.ts';

/**
 * Luồng dự phòng kèm sẵn trong app, cho kênh mà mọi kho đều chép chung một địa chỉ đang hỏng.
 * Tên phải khớp bảng chuẩn trong vietnam.ts. Đã thử tải được hình ngày 22/12/2026.
 */
const RELAY = 'https://dethich.pw/';
const ROWS: [string, string][] = [
  ['HTV1 (1080p)', RELAY + 'htv1/index.m3u8'],
  ['HTV2 (1080p)', RELAY + 'htv2/index.m3u8'],
  ['HTV3 (1080p)', RELAY + 'htv3/index.m3u8'],
  ['HTV4 (1080p)', RELAY + 'htv4/index.m3u8'],
  ['HTV7 (1080p)', RELAY + 'htv7/index.m3u8'],
  ['HTV9 (1080p)', RELAY + 'htv9/index.m3u8'],
  ['HTV9 (576p)', 'http://125hvt.ddns.net:21585/htv9/index.m3u8'],
];

export const BACKUPS: RawEntry[] = ROWS.map(([name, url]): RawEntry => ({ source: 'leotv', name, url }));
