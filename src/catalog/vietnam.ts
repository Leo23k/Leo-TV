/**
 * Bảng chuẩn kênh Việt Nam: tên hiển thị, danh mục, số kênh cố định và các tên gọi khác.
 * Mỗi dòng: "khoá | Tên hiển thị | tên gọi khác, ...".
 * Số kênh = số bắt đầu của nhóm + vị trí, nên CHỈ THÊM dòng vào cuối nhóm, không chèn giữa.
 */
interface Group { category: string; start: number; rows: string }

const GROUPS: Group[] = [
  { category: 'vtv', start: 1, rows: `
vtv1|VTV1
vtv2|VTV2
vtv3|VTV3
vtv4|VTV4
vtv5|VTV5
vtv6|VTV6
vtv7|VTV7
vtv8|VTV8
vtv9|VTV9
vtv10|VTV10
vtv5taynambo|VTV5 Tây Nam Bộ|vtv5tnb
vtv5taynguyen|VTV5 Tây Nguyên|vtv5tn
vietnamtoday|Vietnam Today` },
  { category: 'news', start: 15, rows: `
qpvn|Quốc Phòng Việt Nam|quocphongvietnam,quocphong
antv|Truyền hình Công An (ANTV)|anninh` },
  { category: 'htv', start: 21, rows: `
htv1|HTV1
htv2|HTV2
htv3|HTV3
htv4|HTV4
htv5|HTV5
htv7|HTV7
htv9|HTV9
htvthethao|HTV Thể Thao|htvsports,htvcthethao
htvcphim|HTVC Phim|htvcmovies
htvcgiadinh|HTVC Gia Đình|htvcfamily
htvcphunu|HTVC Phụ Nữ|htvcwomen
htvcthuanviet|HTVC Thuần Việt|htvcpurevietnamese
htvcdulich|HTVC Du Lịch|htvctravelandlife
htvcplus|HTVC+` },
  { category: 'local', start: 51, rows: `
hanoi1|Hà Nội 1|hanoitv1,hanoi
hanoi2|Hà Nội 2|hanoitv2
haiphong|Hải Phòng|haiphong1
haiphong3|Hải Phòng 3
quangninh1|Quảng Ninh 1|quangninh
quangninh3|Quảng Ninh 3
bacninh|Bắc Ninh
hungyen|Hưng Yên
ninhbinh|Ninh Bình
phutho|Phú Thọ
thainguyen|Thái Nguyên
tuyenquang|Tuyên Quang
hagiang|Hà Giang
caobang|Cao Bằng
langson|Lạng Sơn
laocai|Lào Cai
sonla|Sơn La
dienbien|Điện Biên
laichau|Lai Châu
thanhhoa|Thanh Hóa
nghean|Nghệ An
hatinh|Hà Tĩnh
quangtri|Quảng Trị
hue|Huế|thuathienhue
danang1|Đà Nẵng 1|danang
danang2|Đà Nẵng 2
quangnam|Quảng Nam
quangngai1|Quảng Ngãi 1|quangngai
quangngai2|Quảng Ngãi 2
gialai|Gia Lai
daklak|Đắk Lắk
khanhhoa|Khánh Hòa
khanhhoa1|Khánh Hòa 1
lamdong1|Lâm Đồng 1|lamdong
lamdong2|Lâm Đồng 2
binhthuan|Bình Thuận
dongnai1|Đồng Nai 1|dongnai
dongnai2|Đồng Nai 2
dongnai3|Đồng Nai 3
tayninh|Tây Ninh|tayninh1
dongthap1|Đồng Tháp 1|dongthap
dongthap2|Đồng Tháp 2|tiengiang
vinhlong1|Vĩnh Long 1|vinhlong,thvl1
vinhlong2|Vĩnh Long 2|thvl2
vinhlong3|Vĩnh Long 3|thvl3
vinhlong4|Vĩnh Long 4|thvl4
vinhlong5|Vĩnh Long 5|thvl5
angiang1|An Giang 1|angiang
angiang2|An Giang 2
angiang3|An Giang 3
cantho1|Cần Thơ 1|cantho
cantho2|Cần Thơ 2
cantho3|Cần Thơ 3
camau|Cà Mau` },
  { category: 'sctv', start: 121, rows: `
sctv1|SCTV1
sctv2|SCTV2
sctv3|SCTV3
sctv4|SCTV4
sctv5|SCTV5
sctv6|SCTV6
sctv7|SCTV7
sctv8|SCTV8
sctv9|SCTV9
sctv10|SCTV10
sctv11|SCTV11
sctv12|SCTV12
sctv13|SCTV13
sctv14|SCTV14
sctv15|SCTV15
sctv16|SCTV16
sctv17|SCTV17
sctv18|SCTV18
sctv19|SCTV19
sctv20|SCTV20
sctv21|SCTV21
sctv22|SCTV22` },
  { category: 'movies', start: 151, rows: `
onmovies|ON Movies
onphimviet|ON Phim Việt
oncine|ON Cine
onviedramas|ON Vie Dramas
boxhits|Box Hits` },
  { category: 'sports', start: 171, rows: `
onsports|ON Sports
onsportsplus|ON Sports+
ongolf|ON Golf` },
  { category: 'kids', start: 181, rows: `
onkids|ON Kids
onbibi|ON BiBi` },
  { category: 'fun', start: 191, rows: `
onviegiaitri|ON Vie Giải Trí
onvfamily|ON VFamily
onechannel|ON E Channel
onmusic|ON Music
onlife|ON Life
onstyle|ON Style
ono2tv|ON O2TV
oninfo|ON Info TV
ontrending|ON Trending` },
];

export interface KnownChannel { key: string; name: string; category: string; number: number }

/** Mọi tên gọi (đã chuẩn hoá) -> kênh chuẩn. */
export const VIETNAM: { [key: string]: KnownChannel } = Object.create(null);

for (const g of GROUPS) {
  g.rows.trim().split('\n').forEach((row, i) => {
    const [key, name, aliases] = row.split('|');
    const known: KnownChannel = { key, name, category: g.category, number: g.start + i };
    for (const k of [key].concat(aliases ? aliases.split(',') : [])) {
      if (VIETNAM[k]) throw new Error('Tên gọi trùng: ' + k);
      VIETNAM[k] = known;
    }
  });
}

/** Kênh Việt Nam ngoài bảng chuẩn được đánh số từ đây. */
export const VIETNAM_FREE_START = 301;
