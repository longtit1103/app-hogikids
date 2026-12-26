/**
 * Tham số HƯ CẤU của bản xem thử trang Marketing: sản phẩm, danh sách KOC, chiến dịch quảng cáo. Chỉ có hằng số và hai
 * hàm ngày. Mọi dòng script tạo ra có `id` mang `TIEN_TO` để lần chạy sau nhận ra và chỉ xoá đúng dòng của mình.
 */
export const TIEN_TO = "xkoc-";
/** Mã shop TikTok Shop hư cấu — chỉ ghi khi DB chưa khai; đã khai thì dùng đúng mã đang có. */
export const SHOP_HU_CAU: readonly [string, string][] = [
  ["pancakeShopIdKho", "900000001"],
  ["pancakeShopIdShopee", "900000002"],
  ["pancakeShopIdTiktok", "900000003"],
  ["tiktokShopShopId", "900000004"],
];
export const NHA_QUANG_CAO = "7000000000000000001";

const MOT_NGAY = 86_400_000;
/** Ngày giờ VN "YYYY-MM-DD" cách hôm nay `lui` ngày. */
export const ngayLui = (now: Date, lui: number) => new Date(now.getTime() + 7 * 3600_000 - lui * MOT_NGAY).toISOString().slice(0, 10);
export const lucVn = (ngay: string, gio: number, phut = 0) =>
  new Date(`${ngay}T${String(gio).padStart(2, "0")}:${String(phut).padStart(2, "0")}:00+07:00`);

/** `code` = id sản phẩm TikTok (bảng sản phẩm và GMV Max nối tên qua đây). `giaVon: 0` = chưa nhập giá vốn. */
export type SanPham = { ma: string; code: string; ten: string; giaBan: number; giaVon: number };

const sp = (stt: number, ma: string, ten: string, giaBan: number, giaVon: number): SanPham => ({
  ma,
  code: `17999000000000000${String(stt).padStart(2, "0")}`,
  ten,
  giaBan,
  giaVon,
});

export const SAN_PHAM = [
  sp(1, "VAY", "Váy hoa nhí bé gái (xem thử)", 189_000, 72_000),
  sp(2, "ATC", "Áo thun cotton in hình (xem thử)", 119_000, 45_000),
  sp(3, "BNL", "Bộ đồ ngủ lanh (xem thử)", 159_000, 66_000),
  sp(4, "QJG", "Quần jogger nỉ bé trai (xem thử)", 139_000, 60_000),
  sp(5, "AKG", "Áo khoác gió 2 lớp (xem thử)", 249_000, 112_000),
  sp(6, "SAK", "Set áo khoác thanh lý (xem thử)", 99_000, 88_000),
  sp(7, "MLT", "Mũ len tai gấu (xem thử)", 69_000, 0),
  sp(8, "DCC", "Đầm công chúa dự tiệc (xem thử)", 279_000, 120_000),
  sp(9, "CVX", "Chân váy xếp ly (xem thử)", 129_000, 52_000),
  sp(10, "TCC", "Tất cổ cao set 5 đôi (xem thử)", 59_000, 22_000),
] as const;

export const CO = ["90", "110", "130"] as const;

export type KyKoc = { don: number; hoan: number; huy: number };
export type KocXemThu = {
  ten: string;
  /** Kỳ 0 = 30 ngày gần nhất, kỳ 1 = 30 ngày trước đó. */
  ky: [KyKoc, KyKoc];
  /** Mã sản phẩm hay bán; phần tử đầu bán nhiều nhất. */
  sanPham: string[];
  /** `content_type` kèm trọng số. */
  loai: [string, number][];
  tiLeHoaHong: number;
  /** Đơn hoàn dồn vào một sản phẩm: `so` đơn hoàn đầu tiên đều là mã `ma`. */
  hoanDonVao?: { ma: string; so: number };
};

const ky = (don: number, hoan = 0, huy = 0): KyKoc => ({ don, hoan, huy });
const VIDEO: [string, number][] = [["VIDEO", 1]];
const LIVE: [string, number][] = [["LIVE", 1]];
const GIAN_HANG: [string, number][] = [["SHOP", 1]];
const ten = (n: number) => `koc_minhhoa_${String(n).padStart(2, "0")}`;

/** Số đơn của các KOC nhỏ (dưới 5 đơn mỗi kỳ); một vài người chỉ có đơn ở một trong hai kỳ. */
const KOC_NHO: [number, number][] = [
  [4, 3], [4, 2], [3, 0], [3, 2], [3, 1], [2, 2], [2, 0], [2, 1],
  [2, 3], [1, 1], [1, 0], [1, 2], [1, 0], [1, 1], [1, 0], [0, 2],
];

export const KOC: readonly KocXemThu[] = [
  { ten: ten(1), ky: [ky(114, 11, 5), ky(80, 6, 4)], sanPham: ["VAY", "BNL", "ATC", "DCC", "CVX"], loai: [["VIDEO", 7], ["LIVE", 3]], tiLeHoaHong: 0.1 },
  { ten: ten(2), ky: [ky(42, 15, 2), ky(30, 6, 1)], sanPham: ["QJG", "ATC", "AKG"], loai: [["LIVE", 8], ["VIDEO", 2]], tiLeHoaHong: 0.12, hoanDonVao: { ma: "QJG", so: 12 } },
  { ten: ten(3), ky: [ky(28, 6, 1), ky(22, 2, 1)], sanPham: ["AKG", "VAY", "BNL"], loai: VIDEO, tiLeHoaHong: 0.1 },
  { ten: ten(4), ky: [ky(22, 4, 1), ky(18, 2)], sanPham: ["BNL", "CVX", "TCC"], loai: GIAN_HANG, tiLeHoaHong: 0.08 },
  { ten: ten(5), ky: [ky(14, 2), ky(8, 1)], sanPham: ["SAK"], loai: VIDEO, tiLeHoaHong: 0.1 },
  { ten: `${ten(6)} mẹ & bé 100%`, ky: [ky(18, 4, 1), ky(12, 1)], sanPham: ["DCC", "VAY", "CVX"], loai: VIDEO, tiLeHoaHong: 0.15 },
  { ten: ten(7), ky: [ky(15, 1), ky(14, 1)], sanPham: ["MLT", "ATC", "TCC"], loai: VIDEO, tiLeHoaHong: 0.09 },
  { ten: ten(8), ky: [ky(12, 1), ky(10)], sanPham: ["ATC", "CVX"], loai: LIVE, tiLeHoaHong: 0.1 },
  { ten: ten(9), ky: [ky(9, 1), ky(8)], sanPham: ["VAY", "TCC"], loai: [["SHOWCASE", 1]], tiLeHoaHong: 0.08 },
  ...KOC_NHO.map<KocXemThu>(([nay, truoc], i) => ({
    ten: ten(10 + i),
    ky: [ky(nay), ky(truoc)],
    sanPham: [["VAY", "ATC", "BNL", "CVX", "AKG"][i % 5]],
    loai: [VIDEO, VIDEO, LIVE, GIAN_HANG][i % 4],
    tiLeHoaHong: 0.1,
  })),
  // Có qua KOC nhưng TikTok không báo tên.
  { ten: "", ky: [ky(8, 1), ky(5)], sanPham: ["ATC", "VAY"], loai: VIDEO, tiLeHoaHong: 0.1 },
];

/** Tổng số đơn TikTok của mỗi kỳ (gồm cả đơn qua KOC). */
export const TONG_DON: [number, number] = [600, 450];

/** Chi quảng cáo GMV Max mỗi ngày (chưa VAT) và các sản phẩm của chiến dịch. */
export const CHIEN_DICH = [
  { id: "1899900000000001", ten: "GMV Max · Váy đầm (xem thử)", chiNgay: 170_000, sanPham: ["VAY", "DCC", "CVX"] },
  { id: "1899900000000002", ten: "GMV Max · Đồ mặc nhà (xem thử)", chiNgay: 95_000, sanPham: ["BNL", "ATC"] },
  { id: "1899900000000003", ten: "GMV Max · Đồ ấm (xem thử)", chiNgay: 75_000, sanPham: ["AKG", "QJG"] },
] as const;
