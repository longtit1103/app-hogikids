import { hrefSanPham, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

/**
 * Đích của địa chỉ cũ `/ton-kho`: cách xem "Từng cỡ/màu" ở trang Sản phẩm. Chỉ mang theo ô tìm và bộ lọc sắp hết
 * (`loc=sap_het` = dưới ngưỡng); phân trang, sắp xếp cũ không còn nghĩa ở trang mới nên bỏ.
 */
export function dichTuTrangTonKho(sp: { q?: string; loc?: string }): string {
  return hrefSanPham({
    ...TRANG_THAI_MAC_DINH,
    xem: "ma",
    q: sp.q ?? "",
    tinhTrangMa: sp.loc === "sap_het" ? "duoi-nguong" : null,
  });
}
