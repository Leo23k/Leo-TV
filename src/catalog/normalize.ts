export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Bỏ nhãn kỹ thuật như "(720p)" và "[Geo-blocked]" khỏi tên hiển thị. */
export function cleanName(name: string): string {
  return name
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(\s*(?:\d{3,4}[pi]|[48]k|u?hd|fhd|sd)\s*\)/gi, ' ')
    .replace(/\s+(?:FHD|UHD|HD|SD)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Khoá so sánh: "Da Nang TV2 (1080p)" và "Đà Nẵng 2" cùng ra "danang2". */
export function nameKey(name: string): string {
  return stripAccents(cleanName(name))
    .toLowerCase()
    .replace(/\+/g, ' plus ')
    .replace(/\b(?:fhd|uhd|hd|sd|4k)\b/g, ' ')
    .replace(/\btv ?(\d*)\b/g, ' $1')
    .replace(/[^a-z0-9\u0080-\uffff]/g, '');
}

export function labelledHeight(name: string): number {
  const m = name.match(/\((\d{3,4})[pi]\)/i);
  if (m) return +m[1];
  if (/\b(?:4k|uhd)\b/i.test(name)) return 2160;
  return 0;
}

/**
 * tvg-id kiểu iptv-org: "VTV3.vn@HD". Phần sau @ là bản phát; HD/SD là cùng nội dung,
 * còn East/West... là kênh khác nhau nên phải giữ lại.
 */
export function stableId(tvgId: string | undefined): string | null {
  const m = (tvgId || '').match(/^([^.@\s]+\.[a-z]{2})(?:@(.+))?$/i);
  if (!m) return null;
  const feed = (m[2] || '').toLowerCase();
  return m[1].toLowerCase() + (!feed || /^(?:u?hd|fhd|sd|4k)$/.test(feed) ? '' : '@' + feed);
}
