# Leo TV

App xem truyền hình cho tivi Samsung (Tizen 5.0 trở lên). Xem [PLAN.md](PLAN.md) để biết thiết kế.

| Lệnh | Việc |
|---|---|
| `npm install` | Cài công cụ build |
| `npm run dev` | Chạy thử trên máy tính tại http://localhost:5178 (mũi tên, Enter = OK, Esc = Back, phím số, PageUp/PageDown = CH) |
| `npm run build` | Tạo bản cho tivi trong `LeoTvWebApp/` |
| `npm test` / `npm run typecheck` | Kiểm thử / kiểm tra kiểu |
| `npm run snapshot` | Cập nhật danh sách kênh đi kèm app |

Trên máy tính, trình duyệt chặn nhiều luồng (CORS), nên một số kênh báo lỗi dù có thể chạy trên tivi.

- Đổi tên, số kênh, tên gọi khác: `src/catalog/vietnam.ts` (chỉ thêm dòng vào cuối nhóm để số cũ không đổi).
- Thứ tự ưu tiên luồng: `src/player/health.ts`, hàm `rank`.

## Lịch chiếu

Lấy từ API công khai của VNEPG (`epg.io.vn`), tải từng kênh từng ngày khi cần (`src/guide/guide.ts`). Chỉ có kênh Việt Nam; nguồn hỏng thì app vẫn xem bình thường, chỉ không hiện lịch.

## HTV

HTV chủ yếu chạy qua `dethich.pw`. Nguồn này đôi lúc trả link hỏng, nên app hỏi lại vài lần và nhớ link tốt tối đa 12 giờ (`src/player/remember.ts`). Kho `thung65` là dự phòng riêng cho HTV.
Bản thử trên máy tính cần thêm bộ chuyển tiếp ở cổng 5179 (`npm run dev` tự mở) vì trình duyệt chặn CORS; tivi không dùng.
