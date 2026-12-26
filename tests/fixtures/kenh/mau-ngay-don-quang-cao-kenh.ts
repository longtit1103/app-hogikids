/**
 * Mảnh dữ liệu mẫu cho trang Kênh: chuỗi 16 ngày (chép luật `chia()` của `du-lieu-ban-mau-kenh.js` — tất định,
 * Σ các ngày = đúng tổng kỳ), 10 đơn mỗi kênh (chép `DON_MAU` của `ban-mau-kenh-chi-tiet.html`), dòng chi phí quảng
 * cáo. Dữ liệu HƯ CẤU, chỉ để test giao diện + trang xem thử.
 */
import type { OrderStatus } from "@/generated/prisma/client";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";
import type { DemTrangThaiDon, DiemNgayKenh, DongDonKenh, DongKenh } from "@/lib/kenh/kieu-du-lieu-kenh";

const TRONG_SO = [5.2, 5.6, 5.0, 5.4, 6.6, 7.4, 6.0, 5.3, 5.5, 5.1, 5.8, 10.5, 7.9, 6.2, 5.9, 6.6];
const PHA: Record<string, number> = { shopee: 0.4, tiktok: 2.1, direct: 4.0, website: 0 };

/** Chia `tong` cho 16 ngày theo trọng số, tròn `buoc`, dồn phần lẻ vào ngày cuối ⇒ Σ = tong. */
function chia(tong: number, id: string, lech: number, buoc: number): number[] {
  const w = TRONG_SO.map((x, i) => x * (1 + 0.14 * Math.sin(i * 1.7 + (PHA[id] ?? 1) + lech)));
  const sw = w.reduce((a, b) => a + b, 0);
  const ra = w.map((x) => Math.round((tong * x) / sw / buoc) * buoc);
  ra[ra.length - 1] += tong - ra.reduce((a, b) => a + b, 0);
  return ra;
}

/** 16 ngày 01–16/12/2026 của một kênh — Σ mọi trường = số cả kỳ của dòng. */
export function chuoiNgayMau(d: DongKenh): DiemNgayKenh[] {
  const dt = chia(d.doanhThu, d.id, 0, 1000);
  const ln = chia(d.loiNhuan, d.id, 0.3, 1000);
  const qc = chia(d.quangCao, d.id, 1.1, 1000);
  const td = chia(d.tinDungTang, d.id, 1.1, 1000);
  const don = chia(d.soDon, d.id, 0.1, 1);
  return TRONG_SO.map((_, i) => ({
    ngay: `2026-12-${String(i + 1).padStart(2, "0")}`,
    doanhThu: dt[i],
    loiNhuan: ln[i],
    quangCao: qc[i],
    tinDungTang: td[i],
    soDon: don[i],
  }));
}

type TrangThaiMau = "ht" | "dg" | "hoan" | "huy";
const TRANG_THAI: Record<TrangThaiMau, OrderStatus> = { ht: "COMPLETED", dg: "SHIPPING", hoan: "RETURNED", huy: "CANCELLED" };

/** [mã đơn, ngày (tháng 12), trạng thái, tiền hàng, phí sàn giữ (đơn hoàn/huỷ), khách (chỉ bán trực tiếp)]. */
type DonMau = [string, number, TrangThaiMau, number, number?, string?];

const DON_MAU: Record<string, DonMau[]> = {
  shopee: [
    ["261216MAU00021", 16, "dg", 289000], ["261216MAU00022", 16, "dg", 176000], ["261215MAU00023", 15, "dg", 342000],
    ["261215MAU00024", 15, "ht", 198000], ["261214MAU00025", 14, "huy", 265000, 8000], ["261214MAU00026", 14, "ht", 421000],
    ["261213MAU00027", 13, "hoan", 237000, 12000], ["261212MAU00028", 12, "ht", 159000], ["261212MAU00029", 12, "ht", 518000],
    ["261211MAU00030", 11, "ht", 233000],
  ],
  tiktok: [
    ["5800000000000000201", 16, "dg", 245000], ["5800000000000000202", 16, "dg", 312000], ["5800000000000000203", 15, "dg", 189000],
    ["5800000000000000204", 15, "ht", 276000], ["5800000000000000205", 14, "hoan", 331000, 23000], ["5800000000000000206", 13, "ht", 154000],
    ["5800000000000000207", 12, "ht", 428000], ["5800000000000000208", 12, "huy", 197000, 9000], ["5800000000000000209", 11, "ht", 262000],
    ["5800000000000000210", 10, "ht", 139000],
  ],
  direct: [
    ["BH1612-04", 16, "ht", 420000, 0, "Chị Hương (Quận 7)"], ["BH1612-03", 16, "ht", 255000, 0, "Anh Tuấn"],
    ["BH1512-06", 15, "ht", 610000, 0, "Chị Mai Anh"], ["BH1512-05", 15, "huy", 190000, 0, "Chị Lan"],
    ["BH1412-03", 14, "ht", 335000, 0, "Cô Thủy"], ["BH1312-04", 13, "ht", 280000, 0, "Anh Đạt"],
    ["BH1212-08", 12, "ht", 475000, 0, "Chị Ngọc"], ["BH1212-07", 12, "ht", 220000, 0, "Chị Hà (Bình Thạnh)"],
    ["BH1112-02", 11, "ht", 390000, 0, "Anh Phong"], ["BH1012-05", 10, "ht", 310000, 0, "Chị Thanh Vy"],
  ],
};

const lamTronNghin = (v: number): number => Math.round(v / 1000) * 1000;

/**
 * 10 đơn mẫu của kênh. "Lãi trước quảng cáo" theo luật bản mẫu `donDaTinh`: đơn hợp lệ = tiền hàng − phí sàn −
 * giá vốn (theo tỉ lệ giá vốn/phí của kênh); đơn hoàn/huỷ = − phí sàn vẫn giữ.
 */
export function donMau(d: DongKenh): DongDonKenh[] {
  const tlGiaVon = d.doanhThu > 0 ? d.giaVon / d.doanhThu : 0;
  const tlPhi = d.doanhThu > 0 ? d.phiSan / d.doanhThu : 0;
  return (DON_MAU[d.id] ?? []).map(([ma, ngay, tt, tien, phiGiu = 0, khach], i) => {
    const hopLe = tt === "ht" || tt === "dg";
    const phi = hopLe ? lamTronNghin(tien * tlPhi) : phiGiu;
    const luc = new Date(`2026-12-${String(ngay).padStart(2, "0")}T1${i % 10}:15:00+07:00`);
    return {
      id: `don-${d.id}-${i + 1}`,
      code: ma,
      maSan: d.id === "direct" ? null : ma,
      orderedAt: luc,
      statusChangedAt: luc,
      channelId: d.id,
      channelName: d.ten,
      channelColor: d.mau,
      customerName: d.id === "direct" ? (khach ?? null) : null,
      itemCount: 1 + (i % 3),
      itemsTotal: tien,
      platformFeeEst: hopLe ? phi : 0,
      returnedFee: hopLe ? 0 : phi,
      discount: 0,
      status: TRANG_THAI[tt],
      hoanMotPhan: false,
      laiTruocQuangCao: hopLe ? tien - phi - lamTronNghin(tien * tlGiaVon) : -phi,
    };
  });
}

/** Đếm trạng thái khớp số của dòng kênh: hợp lệ = soDon (chờ xử lý ~1,5% · đang giao ~6% · còn lại hoàn thành). */
export function demTrangThaiMau(d: DongKenh, donHoan: number, donHuy: number, khongRo = 0): DemTrangThaiDon {
  const cho = Math.round(d.soDon * 0.015);
  const dang = Math.round(d.soDon * 0.06);
  const theoTrangThai: Record<OrderStatus, number> = {
    PENDING: cho,
    SHIPPING: dang,
    COMPLETED: d.soDon - cho - dang,
    RETURNED: donHoan,
    CANCELLED: donHuy + khongRo,
  };
  return { tatCa: d.soDon + donHoan + donHuy + khongRo, theoTrangThai };
}

const MO_TA_QC: Record<string, string[]> = {
  shopee: ["Quảng cáo Shopee — tìm kiếm sản phẩm", "Quảng cáo Shopee — khám phá", "Quảng cáo Shopee — trang shop"],
  tiktok: ["Chiến dịch tự động — toàn shop", "Phiên livestream — đẩy lượt xem", "Video quảng cáo — bộ cotton"],
};

/** Dòng Sổ chi phí quảng cáo của kênh: mỗi ngày một dòng (số SÀN BÁO), mới nhất trước; TikTok là nguồn máy `ADS_API`. */
export function chiPhiQuangCaoMau(d: DongKenh, chuoi: DiemNgayKenh[]): ExpenseRow[] {
  if (d.quangCao <= 0) return [];
  const moTa = MO_TA_QC[d.id] ?? ["Quảng cáo"];
  return chuoi
    .map((p, i): ExpenseRow => ({
      id: `qc-${d.id}-${i + 1}`,
      date: new Date(`${p.ngay}T00:00:00+07:00`),
      categoryId: "ads",
      categoryName: "Quảng cáo",
      categoryIsHidden: false,
      adsSource: d.id === "tiktok" ? "TIKTOK_ADS" : "SHOPEE_ADS",
      description: moTa[i % moTa.length],
      channelId: d.id,
      channelName: d.ten,
      channelColor: d.mau,
      amount: p.quangCao + p.tinDungTang,
      source: d.id === "tiktok" ? "ADS_API" : "IMPORT",
      recurringId: null,
      refId: null,
      cardId: null,
      tenThe: null,
    }))
    .reverse();
}
