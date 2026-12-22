import type { Catalog, Channel } from '../types.ts';
import type { NumberBook } from '../catalog/merge.ts';
import type { HealthData } from '../player/health.ts';
import type { GuideIds } from '../guide/guide.ts';
import type { Places } from '../player/remember.ts';

export interface Settings { bigText: boolean }

const P = 'leotv.';

function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(P + key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch (e) { return fallback; }
}

function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(P + key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

export const store = {
  country: () => read<string>('country', 'vn'),
  setCountry: (c: string) => write('country', c),

  /** Lưu cả luồng của kênh, để lần sau phát được ngay khi chưa có danh sách. */
  lastChannel: (country: string) => read<Channel | null>('last.' + country, null),
  setLastChannel: (country: string, c: Channel) => write('last.' + country, c),

  favourites: (country: string) => read<string[]>('fav.' + country, []),
  setFavourites: (country: string, ids: string[]) => write('fav.' + country, ids),

  /** Mã các kênh đã xem, mới nhất đứng đầu. */
  recent: (country: string) => read<string[]>('recent.' + country, []),
  addRecent(country: string, id: string): void {
    const rest = store.recent(country).filter((x) => x !== id);
    write('recent.' + country, [id].concat(rest).slice(0, 20));
  },

  catalog: (country: string) => read<Catalog | null>('catalog.' + country, null),
  setCatalog(c: Catalog): void {
    if (write('catalog.' + c.country, c)) return;
    // Hết chỗ: bỏ danh sách của các nước khác (Việt Nam giữ lại) rồi thử lần nữa.
    for (const k of Object.keys(localStorage)) {
      if (k.indexOf(P + 'catalog.') === 0 && k !== P + 'catalog.vn') localStorage.removeItem(k);
    }
    write('catalog.' + c.country, c);
  },

  numbers: (country: string) => read<NumberBook>('numbers.' + country, {}),
  setNumbers: (country: string, b: NumberBook) => write('numbers.' + country, b),

  health: () => read<HealthData>('health', {}),
  setHealth: (d: HealthData) => write('health', d),

  places: () => read<Places>('places', {}),
  setPlaces: (p: Places) => { write('places', p); },

  guideIds: () => read<GuideIds>('guide', {}),
  setGuideIds: (g: GuideIds) => { write('guide', g); },

  settings: () => read<Settings>('settings', { bigText: false }),
  setSettings: (s: Settings) => write('settings', s),
};
