/**
 * Dữ liệu mẫu dùng chung cho test giao diện Tổng quan + Lãi/Lỗ: tái hiện ĐÚNG từng đồng bộ số của bản mẫu đã
 * duyệt (Lãi/Lỗ tháng 12/2026 tạm tính tới 15/12, so cùng kỳ 1–15/11; chuỗi 12 tháng; quỹ + nợ). Không phải
 * fixture ghi DB — chỉ dựng object kiểu dữ liệu của trang.
 */
import { endOfMonth, startOfMonth } from "date-fns";

import type { PnlBreakdown } from "@/lib/reports/pnl";
import { buildPnlLineItems } from "@/lib/reports/pnl-line-items";
import type { PlatformFeeComponent } from "@/lib/reports/platform-fee-breakdown";
import type { VoucherBreakdown } from "@/lib/reports/voucher-breakdown";
import type {
  DiemChuoiLaiLo,
  DuLieuLaiLo,
  DuLieuTongQuan,
  ViecCanLam,
} from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { DiemBieuDo12 } from "@/components/tai-chinh/lai-lo/bieu-do-12-thang";
import { kyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";

/** 15/12/2026 15:00 giờ VN. */
export const HOM_NAY = new Date("2026-12-15T15:00:00+07:00");

const GOC: PnlBreakdown = {
  revenue: 0,
  platformFee: 0,
  returnedOrderFee: 0,
  voucher: 0,
  netRevenue: 0,
  cogs: 0,
  grossProfit: 0,
  ads: 0,
  adsBySource: {},
  adsTinDungTang: 0,
  shipping: 0,
  packaging: 0,
  returnBom: 0,
  fixed: 0,
  interest: 0,
  financialIncome: 0,
  other: 0,
  otherCategoryIds: [],
  netProfit: 0,
  orderCount: 0,
  returnBomOrderCount: 0,
  skuMissingCount: 0,
  skuUnknownLineCount: 0,
};

/** Tháng 12/2026 tạm tính: Doanh thu 166.250.000 · LN gộp 73.920.000 · Chi phí vận hành 54.730.000 · LN ròng 19.190.000. */
export const B_T12: PnlBreakdown = {
  ...GOC,
  revenue: 169_800_000, // niêm yết 182.400.000 − giảm giá SP 12.600.000
  voucher: 3_550_000, // doanh thu = 169.800.000 − 3.550.000 = 166.250.000
  platformFee: 27_430_000,
  netRevenue: 138_820_000,
  cogs: 64_900_000,
  grossProfit: 73_920_000,
  ads: 31_400_000, // đã trừ tín dụng 1.300.000
  adsBySource: { META: 12_900_000, TIKTOK_ADS: 18_500_000 },
  adsTinDungTang: 1_300_000,
  shipping: 4_200_000,
  packaging: 2_650_000,
  returnBom: 1_180_000,
  returnedOrderFee: 850_000,
  fixed: 12_000_000,
  interest: 650_000,
  other: 1_800_000,
  netProfit: 19_190_000,
  orderCount: 410,
};

/** Cùng kỳ 1–15/11: Doanh thu 159.800.000 · LN gộp 69.700.000 · Chi phí vận hành 52.100.000 · LN ròng 17.600.000. */
export const B_CUNG_KY_T11: PnlBreakdown = {
  ...GOC,
  revenue: 163_200_000,
  voucher: 3_400_000,
  platformFee: 26_000_000,
  netRevenue: 133_800_000,
  cogs: 64_100_000,
  grossProfit: 69_700_000,
  ads: 28_130_000,
  adsBySource: { META: 12_300_000, TIKTOK_ADS: 15_830_000 },
  shipping: 4_330_000,
  packaging: 2_600_000,
  returnBom: 1_340_000,
  returnedOrderFee: 820_000,
  fixed: 12_000_000,
  interest: 1_080_000,
  other: 1_800_000,
  netProfit: 17_600_000,
  orderCount: 380,
};

export const VOUCHER_T12: VoucherBreakdown = { shopLineLevel: 12_600_000, marketplaceFunded: 2_180_000 };
export const VOUCHER_CUNG_KY: VoucherBreakdown = { shopLineLevel: 12_000_000, marketplaceFunded: 2_000_000 };

/** Ba thành phần phí sàn (tổng 27.430.000) — bảng có dòng con "Phí sàn" gập mặc định. */
export const PHI_SAN_T12: PlatformFeeComponent[] = [
  { key: "co-dinh", label: "Phí cố định", amount: 12_000_000 },
  { key: "giao-dich", label: "Phí giao dịch", amount: 9_430_000 },
  { key: "dich-vu", label: "Phí dịch vụ", amount: 6_000_000 },
];

export const ITEMS_T12 = buildPnlLineItems(B_T12, PHI_SAN_T12, VOUCHER_T12);
export const ITEMS_CUNG_KY_T11 = buildPnlLineItems(B_CUNG_KY_T11, [], VOUCHER_CUNG_KY);

/** Chuỗi 12 tháng 2026 (triệu ₫: doanh thu / chi phí vận hành / LN ròng) — T12 tạm tính. */
const SO_12_THANG: ReadonlyArray<readonly [number, number, number]> = [
  [198.4, 48.2, 14.2],
  [176.9, 45.1, 9.8],
  [231.5, 52.9, 22.6],
  [248.3, 55.4, 27.1],
  [239.7, 57.0, 21.4],
  [266.2, 60.3, 30.5],
  [284.9, 64.8, 35.8],
  [279.6, 66.1, 33.2],
  [271.3, 70.2, 26.9],
  [296.8, 78.9, 41.3],
  [318.6, 91.9, 49.598],
  [166.25, 54.73, 19.19],
];

const tr = (x: number) => Math.round(x * 1_000_000);

export function chuoi12Mau(): DiemBieuDo12[] {
  return SO_12_THANG.map(([dt, cp, ln], i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    revenue: tr(dt),
    netRevenue: tr(dt),
    orderCount: 300,
    returnBomRatePct: 0,
    netProfit: tr(ln),
    financialIncome: 0,
    marginPct: (ln / dt) * 100,
    doanhThu: tr(dt),
    chiPhiVanHanh: tr(cp),
  }));
}

/** Kỳ tháng 12/2026 xem ở 15/12 (tạm tính, so cùng kỳ 1–15/11). */
export const KY_T12 = kyLaiLo({ from: startOfMonth(new Date(2026, 11, 1)), to: endOfMonth(new Date(2026, 11, 1)) }, HOM_NAY);
/** Kỳ tháng 11/2026 xem ở 15/12 (đủ tháng, so tháng 10). */
export const KY_T11 = kyLaiLo({ from: startOfMonth(new Date(2026, 10, 1)), to: endOfMonth(new Date(2026, 10, 1)) }, HOM_NAY);

export function duLieuLaiLoMau(rieng: Partial<DuLieuLaiLo> = {}): DuLieuLaiLo {
  return {
    ky: KY_T12,
    b: B_T12,
    bSoSanh: B_CUNG_KY_T11,
    items: ITEMS_T12,
    itemsSoSanh: ITEMS_CUNG_KY_T11,
    gmv: 175_300_000,
    canhBaoTinDung: null,
    hoanMotPhan: null,
    phiHoanGhiNham: null,
    hrefXuat: "/api/export/bao-cao?tab=pnl&ky=2026-12",
    dongBo: false,
    chuoi12: Promise.resolve(chuoi12Mau() as DiemChuoiLaiLo[]),
    ...rieng,
  };
}

export const VIEC_MAU: ViecCanLam[] = [
  {
    khoa: "the",
    muc: "cam",
    cauChinh: "Thẻ MB ···5678 đến hạn 20/12",
    dongPhu: "Phải trả 24.000.000 ₫ theo sao kê 05/12",
    hanhDong: { kieu: "form", nhan: "Trả thẻ", yeuCau: { loai: "tien", chieu: "RA", kind: "CARD_PAY", soTien: 24_000_000 } },
  },
  {
    khoa: "ky-vay",
    muc: "do",
    cauChinh: "Kỳ trả nợ VPBank tới hạn hôm nay",
    dongPhu: "Lãi 1.084.932 · gốc 5.000.000 · tổng 6.084.932 ₫",
    hanhDong: { kieu: "link", nhan: "Duyệt", href: "/tai-chinh?tab=vay-no" },
  },
  {
    khoa: "chot",
    muc: "cam",
    cauChinh: "Chốt số dư cuối tháng 11",
    dongPhu: null,
    hanhDong: { kieu: "form", nhan: "Chốt", yeuCau: { loai: "chot-so-du" } },
  },
  {
    khoa: "phieu",
    muc: "cam",
    cauChinh: "2 phiếu nhập Pancake chờ ghi sổ nợ",
    dongPhu: "Tổng 11.600.000 ₫",
    hanhDong: { kieu: "link", nhan: "Xem", href: "/tai-chinh/chi-phi-nhap-hang" },
  },
];

export function duLieuTongQuanMau(rieng: Partial<DuLieuTongQuan> = {}): DuLieuTongQuan {
  return {
    khoiLoi: [],
    laiLo: { b: B_T12, bSoSanh: B_CUNG_KY_T11, ky: KY_T12, chuoi6: Promise.resolve(chuoi12Mau().slice(6)) },
    quy: {
      soQuy: {
        d0: new Date(2026, 0, 1),
        dauKy: 162_300_000,
        thu: 90_000_000,
        chi: 66_700_000,
        thuToiHomNay: 90_000_000,
        chiToiHomNay: 66_700_000,
        cuoiKy: 185_600_000,
        quyHomNay: 185_600_000,
        truocMoSo: false,
      },
      sauTraNo: {
        quyHomNay: 185_600_000,
        noThe: 46_995_000,
        noPhieu: 24_800_000,
        noThauChi: 0,
        vayKyHan: 200_000_000,
        conLai: 113_805_000,
      },
      lich: Promise.resolve({ trangThai: "CHUA_MO_SO" }),
    },
    viec: Promise.resolve(VIEC_MAU),
    ...rieng,
  };
}
