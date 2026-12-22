import type { RawEntry, SourceId } from '../types.ts';
import { parseFamelack, parseM3u } from './parse.ts';

const RAW = 'https://raw.githubusercontent.com';

interface SourceDef {
  id: SourceId;
  /** Các địa chỉ thử lần lượt; null = kho không có quốc gia này. */
  urls(country: string): string[];
  parse(text: string): RawEntry[];
}

export const SOURCES: SourceDef[] = [
  {
    id: 'iptvorg',
    urls: (c) => [`https://iptv-org.github.io/iptv/countries/${c}.m3u`],
    parse: (t) => parseM3u(t, 'iptvorg'),
  },
  {
    id: 'khanh71',
    urls: (c) => (c === 'vn' ? [`${RAW}/khanh71/All-In-One-IPTV/main/http-iptv.m3u`] : []),
    parse: (t) => parseM3u(t, 'khanh71'),
  },
  {
    id: 'streamline',
    urls: (c) => [
      `${RAW}/streamline-iptv/iptv-playlists/dist/countries/${c}.m3u`,
      `https://cdn.jsdelivr.net/gh/streamline-iptv/iptv-playlists@dist/countries/${c}.m3u`,
    ],
    parse: (t) => parseM3u(t, 'streamline'),
  },
  {
    id: 'famelack',
    urls: (c) => [`${RAW}/famelack/famelack-data/main/tv/countries/${c}.json`],
    parse: parseFamelack,
  },
  // Dự phòng riêng cho HTV: ba danh sách còn được cập nhật của kho này, mỗi danh sách một máy chủ khác nhau.
  ...['tvvn', 'tv360', 'Iptv-vietnam'].map((file): SourceDef => ({
    id: 'thung65',
    urls: (c) => (c === 'vn' ? [`${RAW}/thung65/Iptv-vietnam/main/${file}`] : []),
    parse: (t) => parseM3u(t, 'thung65').filter((e) => /^HTV/i.test(e.name)).map((e) => Object.assign(e, { tvgId: undefined })),
  })),
];

export type GetText = (url: string) => Promise<string>;

export interface FetchResult {
  entries: RawEntry[];
  failed: SourceId[];
}

export async function fetchSources(country: string, getText: GetText): Promise<FetchResult> {
  const failed: SourceId[] = [];
  const parts = await Promise.all(
    SOURCES.map(async (s) => {
      const urls = s.urls(country);
      for (const url of urls) {
        try {
          const entries = s.parse(await getText(url));
          if (entries.length) return entries;
        } catch (e) {
          /* thử địa chỉ kế tiếp */
        }
      }
      if (urls.length) failed.push(s.id);
      return [];
    }),
  );
  return { entries: ([] as RawEntry[]).concat(...parts), failed };
}
