/**
 * Dòng "Tổng N sản phẩm đang lọc": cộng trên TOÀN BỘ tập đã lọc (không chỉ trang đang xem). Hàm THUẦN; lãi chỉ cộng
 * khi dòng là bản đủ quyền — bản che không bao giờ có field này.
 */
import { laDongDay, type DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";

export type TongLoc = {
  soSanPham: number;
  daBan: number;
  doanhThu: number;
  ton: number;
  /** `null` ở bản che. */
  lai: number | null;
  laiChuaDu: boolean;
};

export function tinhTongLoc(ds: readonly DongHienThi[]): TongLoc {
  const t: TongLoc = { soSanPham: ds.length, daBan: 0, doanhThu: 0, ton: 0, lai: null, laiChuaDu: false };
  for (const d of ds) {
    t.daBan += d.daBan;
    t.doanhThu += d.doanhThu;
    t.ton += d.ton;
    if (laDongDay(d)) {
      t.lai = (t.lai ?? 0) + d.lai;
      if (d.laiChuaDu) t.laiChuaDu = true;
    }
  }
  // Bản đủ quyền mà tập rỗng vẫn là 0, không phải "che".
  if (ds.length === 0) t.lai = null;
  return t;
}
