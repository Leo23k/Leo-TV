# Cầu nối web và Android

Giao diện web (`src/`, chung với bản Tizen) chạy trong WebView trong suốt, nằm trên lớp hình của ExoPlayer.
Trang: `https://appassets.androidplatform.net/assets/www/index.html`.

## Web gọi Android: `window.LeoNative` (addJavascriptInterface)
| Hàm | Việc |
|---|---|
| `open(token: int, url: string, userAgent: string, gentle: boolean)` | Đóng luồng cũ, mở luồng mới. `userAgent` rỗng = mặc định. `gentle` = bắt đầu ở mức nét vừa phải; ngược lại xin mức cao nhất |
| `close()` | Dừng và bỏ luồng đang phát |
| `isOnline(): boolean` | Có mạng hay không |
| `httpGet(id: int, url: string, timeoutMs: int)` | Tải văn bản, không vướng CORS; trả lời qua `onHttp` |
| `exit()` | Thoát app |

## Android gọi web: `window.leoHost` (evaluateJavascript, chuỗi mã hoá JSON)
| Hàm | Khi nào |
|---|---|
| `onPlaying(token, height)` | Có khung hình đầu tiên, và mỗi lần đổi độ cao hình |
| `onBuffering(token, active)` | Đứng hình / chạy lại, chỉ sau khung hình đầu tiên |
| `onError(token, reason)` | Lỗi, hoặc luồng kết thúc (`"ended"`) |
| `onHttp(id, status, finalUrl, body)` | `status` 0 = không tới được máy chủ. `finalUrl` là địa chỉ sau chuyển hướng |
| `onKey(code, down, repeat)` | Phím điều khiển, `code` theo bảng mã trong `src/ui/keys.ts` |

Sự kiện mang `token` cũ phải bị bỏ qua. Ra nền / quay lại: WebView `onPause`/`onResume` tạo `visibilitychange`, web tự đóng và mở lại luồng.
