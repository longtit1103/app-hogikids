/**
 * Hằng + luật khoá xếp của cách xem "Từng cỡ/màu". Tách khỏi `dong-ma-san-pham.ts` để phần đọc URL
 * (`tham-so-san-pham.ts`) dùng được mà không kéo theo hàm dựng dòng (tránh import vòng).
 */
import type { ChieuXep, KhoaXepMa, TinhTrangMa } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export const KHOA_XEP_MA: readonly KhoaXepMa[] = ["con", "ton", "daBan", "ten", "nguong", "von", "gt"];
export const KHOA_XEP_MA_MAC_DINH: KhoaXepMa = "con";
export const CHIEU_XEP_MA_MAC_DINH: ChieuXep = "tang";

export const XEP_MA_NHAN: Readonly<Record<KhoaXepMa, string>> = Object.freeze({
  con: "Sắp hết trước",
  ton: "Tồn nhiều nhất",
  daBan: "Đã bán nhiều nhất",
  ten: "Tên A–Z",
  nguong: "Ngưỡng cao nhất",
  von: "Giá vốn cao nhất",
  gt: "Giá trị tồn cao nhất",
});

export const TEN_TINH_TRANG_MA: Readonly<Record<TinhTrangMa, string>> = Object.freeze({
  "duoi-nguong": "Dưới ngưỡng",
  "het-hang": "Hết hàng",
});

/** Thứ tự theo giá vốn / giá trị tồn cũng lộ giá vốn ⇒ người thiếu quyền không có hai khoá này ở MỌI lối vào. */
export const khoaXepMaChoPhep = (khoa: KhoaXepMa, coQuyenGiaVon: boolean): boolean => coQuyenGiaVon || (khoa !== "von" && khoa !== "gt");

/** Chiều khi bấm sang một khoá mới: tên và "còn bán được" tăng dần, còn lại giảm dần. */
export const chieuMacDinhMa = (khoa: KhoaXepMa): ChieuXep => (khoa === "ten" || khoa === "con" ? "tang" : "giam");
