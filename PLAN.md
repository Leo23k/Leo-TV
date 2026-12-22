# Leo TV: kế hoạch (đã duyệt 22/12/2026, ưu tiên luồng 1080p)

App xem truyền hình cho tivi Samsung (Tizen). Mở lên là xem ngay kênh lần trước, người lớn tuổi dùng được chỉ với phím mũi tên, OK, Back và CH +/-.

## 1. Kết quả khảo sát (22/12/2026)

Đo một lần từ máy tính này. Chỉ kiểm tra danh sách phát của luồng có phản hồi, chưa giải mã hình và chưa thử trên tivi.

| Nguồn (Việt Nam) | Số luồng | Phản hồi tốt |
|---|---|---|
| iptv-org | 114 | 75 |
| famelack | 71 | 37 |
| khanh71 `http-iptv.m3u` | 76 | 49 |
| streamline (nhánh `dist`) | 15 | 15 |

- Gộp sơ bộ được 149 kênh, **102 kênh có ít nhất một luồng phản hồi**. Quy tắc tạm còn sót trùng (ví dụ `An Giang 1` và `An Giang TV1`), nên số kênh thật thấp hơn.
- **Chỉ 24 kênh có từ 2 luồng tốt, 2 kênh có từ 3.** Các kho thường chép cùng một địa chỉ, nên đổi kho không đồng nghĩa với có luồng dự phòng.
- HTV1-5 và HTV7 đều trỏ về `freem3u.xyz`, máy chủ này trả lỗi 502 khi thử. Hiện 4 nguồn không có luồng thay thế cho các kênh này.
- VTV2-VTV9: luồng của VTV (`vtvdigital.vn`) cao nhất 720p. Luồng ghi 1080p đến từ `dethich.pw`, không phải tên miền của đài.
- `iptv.m3u8` của khanh71 dùng `udp://` multicast, chỉ chạy trong mạng của nhà mạng tương ứng: **không dùng**.
- SDK ở `D:\tizen-sdk` đã có gói TV Samsung. **Chưa có hồ sơ chứng chỉ ký app** và chưa có tivi nào kết nối.

## 2. Trải nghiệm

### Điều khiển

| Phím | Khi đang xem | Khi mở danh sách |
|---|---|---|
| OK | Mở danh sách kênh | Xem kênh đang chọn |
| Lên / Xuống, CH +/- | Đổi kênh | Di chuyển (CH: nhảy trang) |
| Trái / Phải | Trái: danh sách. Phải: thông tin kênh | Chuyển danh mục / kênh |
| Giữ OK | Thêm hoặc bỏ yêu thích | Như bên trái |
| Phím số (nếu có) | Nhập số kênh | Nhập số kênh |
| Back | Hỏi trước khi thoát | Đóng danh sách |

Không chức năng nào *chỉ* dùng được bằng phím màu hay phím số, vì nhiều điều khiển Samsung đời mới không có.

### Màn hình
1. **Đang xem:** video toàn màn hình. Khi đổi kênh, thanh dưới hiện logo, số, tên kênh rồi tự ẩn.
2. **Danh sách kênh:** phủ lên trái màn hình, video vẫn chạy. Cột danh mục và cột kênh.
3. **Quốc gia:** mục cuối cột danh mục. Việt Nam mặc định, luôn đứng đầu.
4. **Cài đặt:** cỡ chữ, chất lượng, làm mới danh sách, khôi phục kênh ẩn.

### Quy tắc cho người lớn tuổi
- Chữ tối thiểu 32px, tên kênh khoảng 44px (khung 1920x1080), tương phản từ 7:1.
- Ô đang chọn nổi bật bằng cả màu, viền và kích thước.
- Mỗi màn hình một việc, tiếng Việt thường ngày, không hiện mã lỗi.
- Số kênh cố định, không nhảy khi nguồn cập nhật.
- Nền tối, một màu nhấn ấm, chuyển động ngắn và nhẹ.

## 3. Kiến trúc

**TypeScript + esbuild, không framework**, đóng gói `.wgt`. Không cần máy chủ: file Việt Nam của mỗi nguồn nhỏ (iptv-org khoảng 24 KB), tivi tự tải và gộp.

```
src/
  sources/    đọc M3U và JSON của 4 kho
  catalog/    chuẩn hoá, gộp, danh mục, số kênh, bảng tên gọi khác
  player/     AVPlay (tivi), hls.js (thử trên máy tính), tự đổi luồng
  ui/         màn hình, điều hướng bằng điều khiển
  storage/    kênh cuối, yêu thích, sức khoẻ luồng, bộ nhớ đệm
LeoTvWebApp/    dự án Tizen: config.xml, biểu tượng, bản build
```

**Khởi động:** đọc kênh cuối cùng và luồng tốt gần nhất, phát ngay, rồi mới cập nhật danh sách ngầm. Gói app có sẵn một bản danh sách để lần đầu hoặc khi các kho lỗi vẫn dùng được.

### Chuẩn hoá và chống xung đột
1. Bỏ dấu, `HD/FHD/4K`, `(720p)`, `[Geo-blocked]`; giữ số kênh và vùng.
2. Khớp theo thứ tự: `tvg-id`, bảng tên gọi khác, rồi tên đã chuẩn hoá. Không ghép mờ, để `VTV5` không lẫn với `VTV5 Tây Nam Bộ`.
3. Mỗi kênh có một mục với nhiều luồng; địa chỉ trùng chỉ giữ một.
4. Tên, logo, danh mục lấy từ bảng đi kèm app, thiếu mới lấy từ nguồn.
5. Danh mục: Yêu thích, VTV, HTV, Địa phương, Tin tức, Phim, Thể thao, Thiếu nhi, Giải trí, Khác. Quốc gia khác dùng thể loại iptv-org.

### Tự đổi luồng
- Đổi theo **địa chỉ khác nhau của kênh**, không theo tên kho.
- Chuyển khi báo lỗi, không có hình sau khoảng 8 giây, hoặc đứng hình khoảng 10 giây. Các ngưỡng sẽ chỉnh trên tivi thật.
- Ghi nhớ luồng lỗi và thử lại sau. Trong lúc đổi hiện "Đang tìm đường truyền khác...".
- Hết luồng: "Kênh này tạm thời chưa xem được", gợi ý kênh kế tiếp, không tự nhảy.

### Chất lượng hình
- Dùng AVPlay, trình phát gốc của tivi; yêu cầu mức cao nhất ngay từ đầu.
- Xếp luồng: đang tốt trước, rồi độ phân giải cao nhất, rồi luồng của chính đài.
- Nếu mạng yếu gây giật liên tục, tạm hạ một mức rồi thử lên lại.
- Giới hạn: luồng gốc 720p không thể thành 1080p thật; tivi chỉ phóng to.

## 4. Các bước

| Bước | Nội dung | Xong khi |
|---|---|---|
| 1 | Khung dự án, bộ gộp kênh, kiểm thử với dữ liệu thật | Không trùng hoặc gộp nhầm trong danh sách Việt Nam |
| 2 | **Thử sớm trên tivi:** chứng chỉ, cài app phát một kênh | Có hình và tiếng trên tivi thật |
| 3 | Trình phát, tự đổi luồng, nhớ kênh cuối | Chặn luồng chính thì tự sang luồng phụ |
| 4 | Giao diện và điều khiển | Dùng trọn vẹn chỉ bằng mũi tên, OK, Back |
| 5 | Quốc gia, yêu thích, cài đặt | Đổi quốc gia và quay lại không mất dữ liệu |
| 6 | Hoàn thiện, chạy liên tục nhiều giờ, đóng gói `.wgt` | Chạy ổn định, người lớn tuổi dùng thử được |

**Để sau:** lịch phát sóng "đang chiếu / sắp chiếu" (đã thấy `epg.io.vn` phản hồi, cần đo dung lượng trên tivi), tìm kiếm, phát lại.

## 5. Rủi ro

- **Luồng miễn phí có thể chết bất cứ lúc nào.** App giảm gián đoạn nhưng không bảo đảm mọi kênh luôn xem được.
- **Bản quyền:** một số luồng (kênh phim trả tiền, máy chủ trung gian) có thể không được cấp phép. Phù hợp dùng trong nhà; đưa lên Samsung Store cần lọc còn nguồn được phép.
- **Chứng chỉ:** cần tài khoản Samsung và mã DUID của tivi. Bạn tự đăng nhập, tôi hướng dẫn. Chứng chỉ có hạn nên sau này phải ký và cài lại.
- **Tivi đời cũ:** trình duyệt bên trong cũ hơn, cần biết model để chọn mức hỗ trợ.

## 6. Cần bạn cho biết

1. **Model hoặc năm sản xuất tivi?** Mặc định nếu chưa rõ: hỗ trợ từ Tizen 5.0 (khoảng 2019).
2. Đã chốt: ưu tiên luồng 1080p kể cả không chính thức; luồng của đài làm dự phòng.
