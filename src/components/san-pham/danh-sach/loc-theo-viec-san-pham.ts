/**
 * Tập id sản phẩm của nhóm "việc cần làm" đang lọc. Ba nhóm đầu có sẵn trong dữ liệu trang; riêng "Giá vốn lệch
 * Pancake" chỉ có sau khi khối nạp trễ về ⇒ ba trạng thái (chờ / lỗi / có). Hàm THUẦN.
 */
import { laViecDay, type ViecHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import type { KhoaViec } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Kết quả đọc khối lệch Pancake đã rút gọn về tập id. */
export type LechPancakeDaDoc = { tinh: "cho" } | { tinh: "loi" } | { tinh: "ok"; ids: ReadonlySet<string> };

export type NhomViecDangLoc =
  | { tinh: "khong" }
  | { tinh: "cho" }
  | { tinh: "loi" }
  | { tinh: "ok"; ids: ReadonlySet<string>; soLuong: number };

export function nhomViecDangLoc(viec: ViecHienThi, khoa: KhoaViec | null, lech: LechPancakeDaDoc): NhomViecDangLoc {
  if (!khoa) return { tinh: "khong" };
  if (khoa === "lechPancake") return lech.tinh === "ok" ? { tinh: "ok", ids: lech.ids, soLuong: lech.ids.size } : { tinh: lech.tinh };
  if (khoa === "sapHet" || khoa === "tonDong") {
    const n = viec[khoa];
    return { tinh: "ok", ids: new Set(n.danhSach), soLuong: n.soLuong };
  }
  // `daBanThieuGiaVon`: bản che không có nhóm này (URL đã bị chuẩn hoá bỏ, đây là lưới đỡ) ⇒ không khớp dòng nào.
  return laViecDay(viec)
    ? { tinh: "ok", ids: new Set(viec.daBanThieuGiaVon.danhSach), soLuong: viec.daBanThieuGiaVon.soLuong }
    : { tinh: "ok", ids: new Set<string>(), soLuong: 0 };
}
