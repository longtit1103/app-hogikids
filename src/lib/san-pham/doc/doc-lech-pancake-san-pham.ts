/**
 * Khối nạp trễ của trang Sản phẩm: mã lệch giá vốn so với Pancake, cột "Pancake: x" và "lãi dư ít nhất nếu giá vốn =
 * Pancake". Nguồn là CHÍNH `docDeXuatGiaVon("theo-pancake")` của màn đồng bộ giá vốn (đọc Bronze, nặng) — không có
 * truy vấn thứ hai nào để lệch nhau.
 *
 * Chỉ gọi khi người xem có quyền giá vốn (đầu vào là `SanPhamDayDu`). Lỗi ⇒ `{ ok: false }`, không ném, để khối
 * này hỏng không làm sập thẻ/bảng.
 */
import { docDeXuatGiaVon } from "@/lib/gia-von/doc-de-xuat-gia-von";
import { boKhoi } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import type { GiaVonPancake, KetQuaKhoi, LechPancake, SanPhamDayDu } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { ChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";
import { tinhLechPancake, type MaDaBanThieuGiaVon } from "@/lib/san-pham/viec-can-lam-san-pham";

/** Giá Pancake theo `variantId`: chỉ mã có đề xuất (giá app khác Pancake, hoặc app đang trống mà Pancake có số). */
export function giaPancakeTuDeXuat(deXuat: readonly { variantId: string; giaDeXuat: number }[]): GiaVonPancake {
  return new Map(deXuat.map((d) => [d.variantId, d.giaDeXuat]));
}

export function docLechPancakeSanPham(
  sanPham: readonly SanPhamDayDu[],
  chiMuc: ChiMucBan,
  maThieuGiaVon: readonly MaDaBanThieuGiaVon[],
): Promise<KetQuaKhoi<LechPancake>> {
  return boKhoi(
    docDeXuatGiaVon("theo-pancake").then(({ deXuat }) => tinhLechPancake(sanPham, chiMuc, giaPancakeTuDeXuat(deXuat), maThieuGiaVon)),
    "lệch giá vốn Pancake của sản phẩm",
  );
}
