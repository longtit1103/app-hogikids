/**
 * BỘ SỐ HƯ CẤU cho bản xem thử trang Tài chính — chép từ bản mẫu đã duyệt
 * (`plans/261215-1101-tai-chinh-moi/de-bai-ban-mau-tai-chinh.md` §11). KHÔNG phải số thật của shop.
 *
 * Ngày viết theo `lech` tháng so với tháng của `now` (0 = "tháng 12" của bản mẫu, −1 = "tháng 11"…) và
 * ngày trong tháng — seed chạy tháng nào cũng ra cùng hình dạng, đúng từng đồng ở tháng hiện tại.
 */

/** Một ngày tương đối: tháng lệch so với tháng hiện tại + ngày trong tháng (kẹp về cuối tháng). */
export type NgayTuongDoi = { lech: number; ngay: number };

/** Chuỗi 12 tháng (§11.3) cho các tháng −11…−2: doanh thu · chi phí vận hành · lãi ròng (đồng). */
export const CHUOI_THANG_CU: readonly { lech: number; doanhThu: number; chiPhiVanHanh: number; laiRong: number }[] = [
  { lech: -11, doanhThu: 198_400_000, chiPhiVanHanh: 48_200_000, laiRong: 14_200_000 },
  { lech: -10, doanhThu: 176_900_000, chiPhiVanHanh: 45_100_000, laiRong: 9_800_000 },
  { lech: -9, doanhThu: 231_500_000, chiPhiVanHanh: 52_900_000, laiRong: 22_600_000 },
  { lech: -8, doanhThu: 248_300_000, chiPhiVanHanh: 55_400_000, laiRong: 27_100_000 },
  { lech: -7, doanhThu: 239_700_000, chiPhiVanHanh: 57_000_000, laiRong: 21_400_000 },
  { lech: -6, doanhThu: 266_200_000, chiPhiVanHanh: 60_300_000, laiRong: 30_500_000 },
  { lech: -5, doanhThu: 284_900_000, chiPhiVanHanh: 64_800_000, laiRong: 35_800_000 },
  { lech: -4, doanhThu: 279_600_000, chiPhiVanHanh: 66_100_000, laiRong: 33_200_000 },
  { lech: -3, doanhThu: 271_300_000, chiPhiVanHanh: 70_200_000, laiRong: 26_900_000 },
  { lech: -2, doanhThu: 296_800_000, chiPhiVanHanh: 78_900_000, laiRong: 41_300_000 },
];

/** Tỉ lệ dùng để dựng các dòng con của những tháng chỉ có tổng (§11.3). */
export const TI_LE = {
  voucher: 0.021,
  giamGiaSp: 0.076,
  sanTroGia: 0.013,
  phiSan: 0.165,
  vanChuyen: 0.026,
  dongGoi: 0.016,
  hoanBom: 0.007,
  phiHoanHuy: 0.005,
  metaTrongAds: 0.4,
} as const;

/** Ngày mở sổ quỹ (D0) và mốc bật Nợ phải trả (M) — tương đối. */
export const NGAY_MO_SO: NgayTuongDoi = { lech: -8, ngay: 1 };
export const MOC_M: NgayTuongDoi = { lech: -2, ngay: 15 };

/** Tháng 11 (§11.2) tách hai nửa để thẻ số tháng 12 so được "cùng kỳ 1–15/11" (§11.1 dòng cuối). */
export const THANG_11 = {
  giaNiemYet: 352_900_000,
  giamGiaSp: 26_800_000,
  voucher: 7_500_000,
  sanTroGia: 4_050_000,
  phiSan: 52_900_000,
  giaVon: 124_300_000,
  doanhThu: 318_600_000,
  nua1: { doanhThu: 159_800_000, laiGop: 69_700_000, chiPhiVanHanh: 52_100_000 },
  nua2: { doanhThu: 158_800_000, laiGop: 71_700_000, chiPhiVanHanh: 39_800_000 },
  // Phần chi phí không phải quảng cáo, kỳ vay, định kỳ — mỗi nửa.
  nua1ChiPhi: { vanChuyen: 4_300_000, dongGoi: 2_700_000, hoanBom: 1_200_000, phiHoanHuy: 820_000, tinDung: 1_200_000 },
  nua2ChiPhi: { vanChuyen: 3_800_000, dongGoi: 2_500_000, hoanBom: 1_150_000, phiHoanHuy: 830_000, tinDung: 900_000 },
  // Meta tháng 11 — 1–5 · 6–15 · 16–30: sao kê thẻ MB ngày 05/12 = 19.495.000 (06–30/11) + 4.505.000 (01–05/12).
  meta: { dau5Ngay: 3_905_000, ngay6Den15: 9_595_000, nua2: 9_900_000 },
  laiTietKiem: 98_000,
} as const;

/** Tháng 12 (§11.1) — đúng từng đồng. */
export const THANG_12 = {
  itemsTotal: 169_800_000, // = doanh thu 166.250.000 + voucher 3.550.000
  giamGiaSp: 12_600_000,
  voucher: 3_550_000,
  sanTroGia: 2_180_000,
  phiSan: 27_430_000,
  giaVon: 64_900_000,
  phiHoanHuy: 850_000,
  tinDung: 1_300_000,
  /** Hai đơn bán tại shop (§11.4 dòng 10, 18). */
  banTaiShop: [
    { ma: "DT0138", ngay: 7, tien: 850_000 },
    { ma: "DT0142", ngay: 14, tien: 1_250_000 },
  ],
  /** Ads theo ngày 01→14 (nghìn đồng) — §11.11. */
  tiktokNghin: [1380, 1420, 1350, 1460, 1390, 1510, 1640, 1470, 1330, 1410, 1380, 1410, 1290, 1360],
  metaNghin: [880, 905, 940, 870, 910, 960, 1130, 1115, 885, 905, 930, 860, 790, 820],
} as const;

/** Chi phí thường tháng 12 (§11.11, trừ ads + kỳ vay + định kỳ — ba loại đó sinh ở chỗ riêng). */
export const CHI_PHI_THUONG_T12: readonly {
  ngay: number;
  danhMuc: string;
  moTa: string;
  tien: number;
  kenh?: string;
}[] = [
  { ngay: 14, danhMuc: "shipping", moTa: "Ship GHN tuần 2/12", tien: 1_050_000 },
  { ngay: 13, danhMuc: "packaging", moTa: "Túi zip, thùng carton", tien: 1_320_000 },
  { ngay: 7, danhMuc: "return_bom", moTa: "Phí hoàn 6 đơn bom tuần 1", tien: 1_180_000, kenh: "tiktok" },
  { ngay: 6, danhMuc: "packaging", moTa: "Băng keo, tem nhãn", tien: 1_330_000 },
  { ngay: 4, danhMuc: "shipping", moTa: "Ship GHN tuần 1/12", tien: 3_150_000 },
  { ngay: 2, danhMuc: "other", moTa: "Văn phòng phẩm", tien: 600_000 },
];

/** Khoản chi định kỳ (§11.12). `tuLech` = tháng bắt đầu; `denLech` = tháng cuối còn sinh (mẫu đã dừng). */
export const DINH_KY = [
  { ma: "mat-bang", danhMuc: "fixed", moTa: "Mặt bằng cửa hàng", tien: 12_000_000, ngay: 25, tuLech: -11, denLech: 0, active: true },
  { ma: "internet", danhMuc: "other", moTa: "Internet + phần mềm bán hàng", tien: 1_200_000, ngay: 10, tuLech: -9, denLech: 0, active: true },
  { ma: "nhap-hang", danhMuc: "purchase", moTa: "Nhập hàng định kỳ NCC Minh Anh", tien: 15_000_000, ngay: 1, tuLech: -10, denLech: -2, active: false },
] as const;

/** Tiền sàn tháng 12 (§11.4): TikTok về bank 01, 08, 15 · Shopee rút ví 12. */
export const TIEN_SAN_T12 = {
  tiktok: [
    { ngay: 1, tien: 19_600_000, moTa: "Thanh toán TikTok Shop 24–30/11" },
    { ngay: 8, tien: 22_400_000, moTa: "Thanh toán TikTok Shop 01–07/12" },
    { ngay: 15, tien: 18_900_000, moTa: "Thanh toán TikTok Shop 08–14/12" },
  ],
  shopee: [{ ngay: 12, tien: 12_000_000 }],
} as const;

/** Số đích để khoá bộ số: lãi ròng tháng hiện tại và quỹ cuối ngày 15 (§11.1, §11.4). */
export const DICH = {
  laiRongThang12: 19_190_000,
  quyDauThang12: 162_300_000,
  quyNgay15: 185_600_000,
  dieuChinhMoSo: 15_000_000,
} as const;
