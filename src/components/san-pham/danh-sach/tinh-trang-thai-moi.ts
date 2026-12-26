/**
 * Hàm THUẦN của trạng thái URL trang Sản phẩm: ghép thay đổi vào trạng thái cũ (luật loại trừ + về trang 1) và dựng
 * lại đường dẫn từ URL hiện tại. Tách khỏi hook để test không cần React/Next.
 */
import { dungQuery, GIA_TRI_KHONG_TRA_SKU, THAM_SO_TRA_SKU } from "@/lib/san-pham/tham-so-san-pham";
import type { TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Các khoá query do trang này quản lý; mọi khoá khác (kỳ: `tu` `den` `range`…) được giữ nguyên khi ghi URL. */
export const KHOA_URL_SAN_PHAM = ["xem", "kenh", "loc", "xep", "dm", "q", "trang", "sp", "dien"] as const;

/** Đổi riêng ngăn kéo / màn điền nhanh thì giữ nguyên trang; đổi bất kỳ bộ lọc, sắp xếp, tìm kiếm nào ⇒ về trang 1. */
const KHOA_KHONG_VE_TRANG_1: readonly (keyof TrangThaiUrlSanPham)[] = ["trang", "sp", "dien"];

/**
 * Đổi cách xem ⇒ bỏ lọc tình trạng của cả hai cách xem (chúng đếm hai thứ khác nhau), giữ ô tìm, danh mục, kênh. Chọn
 * nhóm việc / nhãn sản phẩm ⇒ về cách xem Sản phẩm; chọn tình trạng mã ⇒ sang cách xem từng mã.
 *
 * Trạng thái sau khi áp `chon`. `viec` và `nhan` không bao giờ cùng khác `null` (chọn cái nào thì xoá cái kia — đúng
 * một khoá `loc` trên URL).
 */
export function tinhTrangThaiMoi(cu: TrangThaiUrlSanPham, chon: Partial<TrangThaiUrlSanPham>): TrangThaiUrlSanPham {
  const xem = chon.xem ?? (chon.viec || chon.nhan ? "san-pham" : chon.tinhTrangMa ? "ma" : cu.xem);
  const boLocCu = xem === cu.xem ? {} : { viec: null, nhan: null, tinhTrangMa: null };
  const moi: TrangThaiUrlSanPham = { ...cu, ...boLocCu, ...chon, xem };
  if (chon.viec) moi.nhan = null;
  else if (chon.nhan) moi.viec = null;
  const doiBoLoc = (Object.keys(chon) as (keyof TrangThaiUrlSanPham)[]).some((k) => !KHOA_KHONG_VE_TRANG_1.includes(k));
  if (doiBoLoc && chon.trang === undefined) moi.trang = 1;
  return moi;
}

/** Đường dẫn (`/san-pham?...#...`) sau khi thay các khoá do trang quản lý bằng `tt`, giữ nguyên khoá kỳ và phần còn lại. */
export function urlTuTrangThai(hrefHienTai: string, tt: TrangThaiUrlSanPham): string {
  const u = new URL(hrefHienTai, "http://localhost");
  for (const k of KHOA_URL_SAN_PHAM) u.searchParams.delete(k);
  dungQuery(tt).forEach((v, k) => u.searchParams.set(k, v));
  return `${u.pathname}${u.search}${u.hash}`;
}

/** Gắn dấu "đừng tra SKU" khi URL có ô tìm do người dùng gõ — dùng cho lượt về server để đổi kênh / đổi cách xem. */
export function ganDauKhongTraSku(href: string): string {
  const u = new URL(href, "http://localhost");
  if (!u.searchParams.get("q")?.trim()) return href;
  u.searchParams.set(THAM_SO_TRA_SKU, GIA_TRI_KHONG_TRA_SKU);
  return `${u.pathname}${u.search}${u.hash}`;
}

/** Bỏ dấu tra SKU (`tra=…`) khỏi đường dẫn; không có dấu thì trả nguyên. */
export function boDauTraSku(href: string): string {
  const u = new URL(href, "http://localhost");
  if (!u.searchParams.has(THAM_SO_TRA_SKU)) return href;
  u.searchParams.delete(THAM_SO_TRA_SKU);
  return `${u.pathname}${u.search}${u.hash}`;
}
