/**
 * Hàng số tổng của tab Quảng cáo — cộng từ bảng chiến dịch đã đọc, không truy vấn thêm. Hàm thuần.
 *
 * Đơn và doanh số chỉ TikTok GMV Max mới báo, nên ba số sau cùng chỉ xét chiến dịch có `chiGmvMax`: tử và mẫu
 * cùng một phạm vi. Một chiến dịch trong phạm vi thiếu số ⇒ `null` cho số liên quan (cộng thiếu là sai mà không
 * có dấu hiệu gì). Không có chiến dịch nào trong phạm vi cũng là `null`, không phải 0.
 */
import type { QuangCaoTheoChienDich } from "@/lib/reports/marketing/quang-cao-chien-dich-kieu-du-lieu";

export type TongQuangCao = {
  /** Chi mọi nguồn, lấy từ Sổ chi phí (đã gồm VAT). `null` = chưa ngày nào của kỳ có chi tiêu về sổ. */
  chi: number | null;
  /** Đơn do sàn báo. */
  donSan: number | null;
  chiMoiDon: number | null;
  /** Doanh số sàn báo ÷ tiền thực trả (gồm VAT) — thấp hơn ROI sàn, vốn tính trên chi chưa VAT. */
  doanhSoMoiDong: number | null;
};

/** Cộng dồn; rỗng hoặc có một phần tử thiếu ⇒ `null`. */
function congDu(ds: (number | null)[]): number | null {
  if (ds.length === 0) return null;
  return ds.reduce<number | null>((tong, n) => (tong === null || n === null ? null : tong + n), 0);
}

export function tongQuangCao(d: QuangCaoTheoChienDich): TongQuangCao {
  const gmvMax = d.chienDich.filter((c) => c.chiGmvMax !== null);
  const chiGmvMax = gmvMax.reduce((s, c) => s + (c.chiGmvMax ?? 0), 0);
  const donSan = congDu(gmvMax.map((c) => c.donSan));
  const doanhSo = congDu(gmvMax.map((c) => c.gmvSan));
  return {
    chi: d.tongChiTieu,
    donSan,
    chiMoiDon: donSan === null || donSan === 0 ? null : chiGmvMax / donSan,
    doanhSoMoiDong: doanhSo === null || chiGmvMax === 0 ? null : doanhSo / chiGmvMax,
  };
}
