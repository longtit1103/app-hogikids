/**
 * Kiểu + hàm nhỏ giúp một bộ component phục vụ CẢ bản đủ quyền lẫn bản che (người thiếu quyền giá vốn).
 * Bản che do SERVER dựng, không có field lãi / biên / giá vốn / giá trị tồn — nên `"lai" in x` là phép phân biệt
 * đủ, không cần cờ phụ chảy xuống từng ô (cùng khuôn `src/components/kenh/so-kenh/kieu-xem.ts`). Component KHÔNG
 * bao giờ đọc một field giá vốn mà không qua các hàm phân biệt này.
 */
import type {
  BoViec,
  BoViecChe,
  DongMa,
  DongMaChe,
  DongSanPham,
  DongSanPhamChe,
  NhanXet,
  NhanXetDayDu,
  TheSoSanPham,
  TheSoSanPhamChe,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";

export type DongHienThi = DongSanPham | DongSanPhamChe;
export type TheSoHienThi = TheSoSanPham | TheSoSanPhamChe;
export type DongMaHienThi = DongMa | DongMaChe;
export type ViecHienThi = BoViec | BoViecChe;
/** Cỡ/màu cần cuộn tới khi ngăn kéo của sản phẩm `sp` tải xong chi tiết (mở từ một dòng của cách xem từng mã). */
export type MaDich = { sp: string; variantId: string };
export type NhanXetHienThi = NhanXetDayDu | NhanXet;

export const laDongDay = (d: DongHienThi): d is DongSanPham => "lai" in d;
export const laMaDay = (d: DongMaHienThi): d is DongMa => "giaVon" in d;
export const laTheSoDay = (t: TheSoHienThi): t is TheSoSanPham => "lai" in t;
export const laViecDay = (v: ViecHienThi): v is BoViec => "daBanThieuGiaVon" in v;
