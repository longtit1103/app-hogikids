/**
 * Hàm THUẦN của trạng thái URL trang Sản phẩm: ghép thay đổi vào trạng thái cũ (luật loại trừ + về trang 1) và dựng
 * lại đường dẫn từ URL hiện tại. Tách khỏi hook để test không cần React/Next.
 */
import { dungQuery, THAM_SO_TRA_SKU } from "@/lib/san-pham/tham-so-san-pham";
import type { TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Các khoá query do trang này quản lý; mọi khoá khác (kỳ: `tu` `den` `range`…) được giữ nguyên khi ghi URL. */
export const KHOA_URL_SAN_PHAM = ["kenh", "loc", "xep", "dm", "q", "trang", "sp", "dien"] as const;

/** Đổi riêng ngăn kéo / màn điền nhanh thì giữ nguyên trang; đổi bất kỳ bộ lọc, sắp xếp, tìm kiếm nào ⇒ về trang 1. */
const KHOA_KHONG_VE_TRANG_1: readonly (keyof TrangThaiUrlSanPham)[] = ["trang", "sp", "dien"];

/**
 * Trạng thái sau khi áp `chon`. `viec` và `nhan` không bao giờ cùng khác `null` (chọn cái nào thì xoá cái kia — đúng
 * một khoá `loc` trên URL).
 */
export function tinhTrangThaiMoi(cu: TrangThaiUrlSanPham, chon: Partial<TrangThaiUrlSanPham>): TrangThaiUrlSanPham {
  const moi: TrangThaiUrlSanPham = { ...cu, ...chon };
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

/** Bỏ dấu `tra=sku` (do tra SKU sinh) khỏi đường dẫn; không có dấu thì trả nguyên. */
export function boDauTraSku(href: string): string {
  const u = new URL(href, "http://localhost");
  if (!u.searchParams.has(THAM_SO_TRA_SKU)) return href;
  u.searchParams.delete(THAM_SO_TRA_SKU);
  return `${u.pathname}${u.search}${u.hash}`;
}
