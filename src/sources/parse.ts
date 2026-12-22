import type { RawEntry, SourceId } from '../types.ts';

function attr(line: string, key: string): string | undefined {
  const m = line.match(new RegExp('(?:^|\\s)' + key + '="([^"]*)"'));
  return m && m[1] ? m[1].trim() : undefined;
}

/** Tên kênh nằm sau dấu phẩy đầu tiên ở ngoài cặp nháy (logo có thể chứa dấu phẩy). */
function titleOf(line: string): string {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ',' && !quoted) return line.slice(i + 1).trim();
  }
  return '';
}

/** Chỉ nhận luồng mà tivi mở được trực tiếp. */
export function isPlayableUrl(url: string): boolean {
  if (!/^https?:\/\/[^/\s]+/i.test(url)) return false; // loại udp://, rtmp://...
  return !/^https?:\/\/(?:[^/]*\.)?(?:youtube\.com|youtu\.be|twitch\.tv|dailymotion\.com)(?:[/:]|$)/i.test(url);
}

export function parseM3u(text: string, source: SourceId): RawEntry[] {
  const out: RawEntry[] = [];
  let info: RawEntry | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      info = {
        source,
        name: titleOf(line),
        url: '',
        tvgId: attr(line, 'tvg-id'),
        logo: attr(line, 'tvg-logo'),
        group: attr(line, 'group-title'),
        userAgent: attr(line, 'http-user-agent'),
        needsReferrer: !!attr(line, 'http-referrer') || undefined,
      };
    } else if (line.startsWith('#EXTVLCOPT:') && info) {
      const opt = line.slice(11);
      if (opt.startsWith('http-user-agent=')) info.userAgent = opt.slice(16);
      else if (opt.startsWith('http-referrer=')) info.needsReferrer = true;
    } else if (!line.startsWith('#') && info) {
      if (info.name && isPlayableUrl(line)) out.push(Object.assign(info, { url: line }));
      info = null;
    }
  }
  return out;
}

export function parseFamelack(text: string): RawEntry[] {
  const out: RawEntry[] = [];
  const list = JSON.parse(text);
  if (!Array.isArray(list)) throw new Error('famelack: unexpected format');
  for (const c of list) {
    const streams = c && c.sources && c.sources.streams;
    if (!c || typeof c.name !== 'string' || !Array.isArray(streams)) continue;
    for (const url of streams) {
      if (typeof url === 'string' && isPlayableUrl(url)) out.push({ source: 'famelack', name: c.name, url });
    }
  }
  return out;
}
