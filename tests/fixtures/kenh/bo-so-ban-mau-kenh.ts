/**
 * Bộ số bản mẫu trang Kênh — CHÉP NGUYÊN `DL.KENH`, `DL.SHOP`, `DL.SAN_PHAM` của
 * `docs/design-spec/kenh-redesign-261216/du-lieu-ban-mau-kenh.js` (chủ shop duyệt 16/12). Test golden
 * (`tests/unit/kenh/chi-so-kenh.test.ts`) khẳng định bản chép này trùng từng số với tệp bản mẫu, rồi so kết quả
 * hàm TS với hàm của chính bản mẫu — nên số ở đây là ĐẦU VÀO, không phải số mong đợi gõ tay.
 * Không đọc `docs/` lúc chạy: fixture dùng được ở bản public (giao diện test, trang xem thử).
 */
import type { DongKenh } from "@/lib/kenh/kieu-du-lieu-kenh";

/** Số một kênh một kỳ đúng tên trường bản mẫu. */
export type SoKyBanMau = {
  doanhThu: number; voucher: number; voucherSan: number; soDon: number; phiSan: number; giaVon: number;
  quangCao: number; quangCaoSanBao: number; tinDungTang: number; chiPhiKhac: number; phiDonHoan: number;
  donHoan: number; donHuy: number; tienHoan: number; tienHuy: number;
};

export type KenhBanMau = {
  id: string; ten: string; mau: string; dangBat: boolean; coPhiSan: boolean;
  nay: SoKyBanMau; truoc: SoKyBanMau;
  phiSanChiTiet: { ten: string; nay: number; truoc: number }[];
  chiPhiKhacChiTiet: { ten: string; nay: number }[];
};

export const KENH_BAN_MAU: readonly KenhBanMau[] = [
  {
    id: "shopee", ten: "Shopee", mau: "#cc785c", dangBat: true, coPhiSan: true,
    nay: {doanhThu: 98400000, voucher: 5180000, voucherSan: 3940000, soDon: 412, phiSan: 15252000, giaVon: 44280000, quangCao: 6888000, quangCaoSanBao: 6888000, tinDungTang: 0, chiPhiKhac: 1968000, phiDonHoan: 492000, donHoan: 14, donHuy: 19, tienHoan: 3340000, tienHuy: 4210000},
    truoc: {doanhThu: 91000000, voucher: 4550000, voucherSan: 3210000, soDon: 389, phiSan: 13195000, giaVon: 41860000, quangCao: 6370000, quangCaoSanBao: 6370000, tinDungTang: 0, chiPhiKhac: 1820000, phiDonHoan: 364000, donHoan: 12, donHuy: 17, tienHoan: 2790000, tienHuy: 3650000},
    phiSanChiTiet: [{ten: "Hoa hồng sàn", nay: 7872000, truoc: 7280000}, {ten: "Phí thanh toán", nay: 4822000, truoc: 4459000}, {ten: "Phí dịch vụ (freeship, voucher)", nay: 1968000, truoc: 1092000}, {ten: "Phí khác", nay: 590000, truoc: 364000}],
    chiPhiKhacChiTiet: [{ten: "Đóng gói", nay: 1230000}, {ten: "Vận chuyển", nay: 738000}],
  },
  {
    id: "tiktok", ten: "TikTok Shop", mau: "#141413", dangBat: true, coPhiSan: true,
    nay: {doanhThu: 76500000, voucher: 9450000, voucherSan: 6120000, soDon: 468, phiSan: 9945000, giaVon: 42075000, quangCao: 13770000, quangCaoSanBao: 15070000, tinDungTang: 1300000, chiPhiKhac: 1530000, phiDonHoan: 765000, donHoan: 22, donHuy: 31, tienHoan: 4580000, tienHuy: 6150000},
    truoc: {doanhThu: 64800000, voucher: 5832000, voucherSan: 4540000, soDon: 398, phiSan: 8424000, giaVon: 34344000, quangCao: 9072000, quangCaoSanBao: 9072000, tinDungTang: 0, chiPhiKhac: 1296000, phiDonHoan: 518000, donHoan: 15, donHuy: 24, tienHoan: 3120000, tienHuy: 4760000},
    phiSanChiTiet: [{ten: "Hoa hồng sàn", nay: 3825000, truoc: 3240000}, {ten: "Phí giao dịch", nay: 2295000, truoc: 1944000}, {ten: "Hoa hồng tiếp thị liên kết", nay: 3060000, truoc: 2592000}, {ten: "Phí khác", nay: 765000, truoc: 648000}],
    chiPhiKhacChiTiet: [{ten: "Đóng gói", nay: 995000}, {ten: "Vận chuyển", nay: 535000}],
  },
  {
    id: "direct", ten: "Bán trực tiếp", mau: "#6a8fd8", dangBat: true, coPhiSan: false,
    nay: {doanhThu: 12600000, voucher: 250000, voucherSan: 0, soDon: 38, phiSan: 0, giaVon: 5796000, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, chiPhiKhac: 126000, phiDonHoan: 0, donHoan: 0, donHuy: 1, tienHoan: 0, tienHuy: 320000},
    truoc: {doanhThu: 9800000, voucher: 196000, voucherSan: 0, soDon: 31, phiSan: 0, giaVon: 4508000, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, chiPhiKhac: 98000, phiDonHoan: 0, donHoan: 0, donHuy: 0, tienHoan: 0, tienHuy: 0},
    phiSanChiTiet: [],
    chiPhiKhacChiTiet: [{ten: "Đóng gói", nay: 126000}],
  },
  {
    id: "website", ten: "Website/Khác", mau: "#e8a55a", dangBat: true, coPhiSan: false,
    nay: {doanhThu: 0, voucher: 0, voucherSan: 0, soDon: 0, phiSan: 0, giaVon: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, chiPhiKhac: 0, phiDonHoan: 0, donHoan: 0, donHuy: 0, tienHoan: 0, tienHuy: 0},
    truoc: {doanhThu: 0, voucher: 0, voucherSan: 0, soDon: 0, phiSan: 0, giaVon: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, chiPhiKhac: 0, phiDonHoan: 0, donHoan: 0, donHuy: 0, tienHoan: 0, tienHuy: 0},
    phiSanChiTiet: [],
    chiPhiKhacChiTiet: [],
  },
];

export const SHOP_BAN_MAU = {chiPhiChung: [{ten: "Mặt bằng - cố định", nay: 12000000, truoc: 12000000}, {ten: "Lãi vay", nay: 1085000, truoc: 1120000}, {ten: "Chi phí không gắn kênh nào", nay: 3400000, truoc: 2350000}], thuNhapTaiChinh: {nay: 650000, truoc: 0}};

export type SanPhamBanMau = {
  sku: string;
  ten: string;
  theoKenh: Record<string, { sl: number; doanhThu: number; lai: number }>;
};

export const SAN_PHAM_BAN_MAU: readonly SanPhamBanMau[] = [
  {sku: "BCT-01", ten: "Bộ cotton dài tay bé trai", theoKenh: {shopee: {sl: 142, doanhThu: 21300000, lai: 8946000}, tiktok: {sl: 96, doanhThu: 13920000, lai: 5568000}, direct: {sl: 12, doanhThu: 1920000, lai: 1075000}}},
  {sku: "VCC-02", ten: "Váy công chúa tay bồng", theoKenh: {shopee: {sl: 88, doanhThu: 17160000, lai: 7722000}, tiktok: {sl: 121, doanhThu: 22385000, lai: 9625000}, direct: {sl: 9, doanhThu: 1890000, lai: 983000}}},
  {sku: "AKG-03", ten: "Áo khoác gió 2 lớp", theoKenh: {shopee: {sl: 64, doanhThu: 15360000, lai: 6144000}, tiktok: {sl: 38, doanhThu: 8740000, lai: 3409000}, direct: {sl: 6, doanhThu: 1500000, lai: 765000}}},
  {sku: "ATK-04", ten: "Áo thun in hình khủng long", theoKenh: {shopee: {sl: 156, doanhThu: 10920000, lai: 2730000}, tiktok: {sl: 174, doanhThu: 11310000, lai: 679000}, direct: {sl: 14, doanhThu: 1050000, lai: 588000}}},
  {sku: "SQC-05", ten: "Set 3 quần chục bé gái", theoKenh: {shopee: {sl: 118, doanhThu: 7080000, lai: 2124000}, tiktok: {sl: 92, doanhThu: 5060000, lai: -304000}, direct: {sl: 0, doanhThu: 0, lai: 0}}},
  {sku: "BPL-06", ten: "Bộ pijama lụa", theoKenh: {shopee: {sl: 52, doanhThu: 9880000, lai: 4644000}, tiktok: {sl: 41, doanhThu: 7380000, lai: 3173000}, direct: {sl: 5, doanhThu: 1000000, lai: 520000}}},
  {sku: "QJL-07", ten: "Quần jean lưng thun", theoKenh: {shopee: {sl: 47, doanhThu: 7990000, lai: 3196000}, tiktok: {sl: 29, doanhThu: 4640000, lai: 1763000}, direct: {sl: 8, doanhThu: 1440000, lai: 792000}}},
  {sku: "BNB-08", ten: "Bộ nỉ bông thu đông", theoKenh: {shopee: {sl: 36, doanhThu: 7200000, lai: 2808000}, tiktok: {sl: 12, doanhThu: 2280000, lai: 342000}, direct: {sl: 7, doanhThu: 1470000, lai: 779000}}},
  {sku: "YBG-09", ten: "Yếm bò bé gái", theoKenh: {shopee: {sl: 9, doanhThu: 1510000, lai: 554000}, tiktok: {sl: 4, doanhThu: 785000, lai: 225000}, direct: {sl: 11, doanhThu: 2330000, lai: 1302000}}},
];

export type KyBanMau = "nay" | "truoc";

/** Bản mẫu `coSoLieu`: kênh có doanh thu, đơn hoặc quảng cáo trong kỳ. */
export const coSoLieuBanMau = (k: KenhBanMau, ky: KyBanMau): boolean =>
  k[ky].doanhThu > 0 || k[ky].soDon > 0 || k[ky].quangCao > 0;

/** Một kênh bản mẫu ⇒ `DongKenh` (lợi nhuận theo đúng công thức `tinh()` bản mẫu; thứ tự = vị trí trong `KENH`). */
export function dongKenhBanMau(k: KenhBanMau, ky: KyBanMau, thuTu = KENH_BAN_MAU.indexOf(k) + 1): DongKenh {
  const d = k[ky];
  return {
    id: k.id,
    ten: k.ten,
    mau: k.mau,
    daTat: !k.dangBat,
    thuTu,
    doanhThu: d.doanhThu,
    voucher: d.voucher,
    voucherSan: d.voucherSan,
    phiSan: d.phiSan,
    quangCao: d.quangCao,
    quangCaoSanBao: d.quangCaoSanBao,
    tinDungTang: d.tinDungTang,
    soDon: d.soDon,
    soDonHoanHuy: d.donHoan + d.donHuy,
    giaVon: d.giaVon,
    chiPhiKhac: d.chiPhiKhac,
    phiDonHoan: d.phiDonHoan,
    loiNhuan: d.doanhThu - d.phiSan - d.giaVon - d.quangCao - d.chiPhiKhac - d.phiDonHoan,
    chiPhiKhacChiTiet: ky === "nay" ? k.chiPhiKhacChiTiet.map((c) => ({ nhan: c.ten, soTien: c.nay })) : [],
  };
}

/** Kênh có phát sinh của một kỳ (website toàn 0 ⇒ không có, sang "chưa phát sinh"). */
export function dsKenhBanMau(ky: KyBanMau): DongKenh[] {
  return KENH_BAN_MAU.filter((k) => coSoLieuBanMau(k, ky)).map((k) => dongKenhBanMau(k, ky));
}

export const kenhBanMau = (id: string): KenhBanMau => {
  const k = KENH_BAN_MAU.find((x) => x.id === id);
  if (!k) throw new Error(`Bản mẫu không có kênh ${id}`);
  return k;
};
