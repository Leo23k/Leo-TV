/** Độ cao hình lớn nhất ghi trong danh sách phát HLS; 0 nếu không ghi, null nếu không phải HLS. */
export function manifestHeight(text: string): number | null {
  if (text.indexOf('#EXTM3U') < 0) return null;
  let max = 0;
  const re = /RESOLUTION=\d+x(\d+)/gi;
  for (let m = re.exec(text); m; m = re.exec(text)) max = Math.max(max, +m[1]);
  return max;
}

/**
 * Link trung gian hay trả lời chập chờn (404 rồi lại được). Chỉ mở khi người xem chọn kênh,
 * không hỏi thăm hàng loạt.
 */
export function isTouchyHost(url: string): boolean {
  return /^https?:\/\/dethich\.pw\//.test(url);
}
