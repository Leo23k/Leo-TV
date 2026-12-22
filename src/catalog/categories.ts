export interface Category { id: string; name: string }

export const CATEGORIES: Category[] = [
  { id: 'vtv', name: 'VTV' },
  { id: 'htv', name: 'HTV' },
  { id: 'local', name: 'Địa phương' },
  { id: 'sctv', name: 'SCTV' },
  { id: 'news', name: 'Tin tức' },
  { id: 'movies', name: 'Phim' },
  { id: 'sports', name: 'Thể thao' },
  { id: 'kids', name: 'Thiếu nhi' },
  { id: 'music', name: 'Ca nhạc' },
  { id: 'fun', name: 'Giải trí' },
  { id: 'know', name: 'Khám phá' },
  { id: 'faith', name: 'Tôn giáo' },
  { id: 'general', name: 'Tổng hợp' },
  { id: 'other', name: 'Kênh khác' },
];

/** Kênh thuộc nhóm này không đưa vào danh sách. */
export const HIDDEN_CATEGORY = 'shop';

const FROM_GROUP: { [g: string]: string } = {
  news: 'news', business: 'news', weather: 'news', legislative: 'news',
  movies: 'movies', series: 'movies', classic: 'movies',
  sports: 'sports', auto: 'sports',
  kids: 'kids', animation: 'kids',
  music: 'music',
  entertainment: 'fun', comedy: 'fun', family: 'fun', lifestyle: 'fun', relax: 'fun', interactive: 'fun',
  documentary: 'know', education: 'know', science: 'know', culture: 'know', travel: 'know', outdoor: 'know', cooking: 'know',
  religious: 'faith', shop: 'shop',
  general: 'general', public: 'general',
};

export function categoryFromGroup(group: string | undefined): string {
  let general = false;
  for (const g of (group || '').toLowerCase().split(/[;,]/)) {
    const c = FROM_GROUP[g.trim()];
    if (c === 'general') general = true;
    else if (c) return c;
  }
  return general ? 'general' : 'other';
}
