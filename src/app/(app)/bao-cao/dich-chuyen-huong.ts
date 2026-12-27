import { hrefChuyenTabGiuKhoangNgay } from "@/lib/href-chuyen-tab-giu-khoang-ngay";
import { giuKyTuThamSo, hrefSanPham, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";
import { TAT_CA_KENH } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export type ThamSoBaoCaoCu = { tab?: string; tu?: string; den?: string; range?: string; kenh?: string; sp?: string };

/**
 * Đích của địa chỉ cũ `/bao-cao`:
 *  - `tab=pnl` ⇒ tab Lãi/Lỗ, KHÔNG mang kỳ (hành vi có từ khi tab này dời đi);
 *  - `tab=xu-huong` ⇒ tab Lãi/Lỗ (biểu đồ 12 tháng nằm ở đó), giữ kỳ;
 *  - còn lại ⇒ trang Sản phẩm, giữ kỳ, kênh và sản phẩm đang mở. Kênh lạ do trang Sản phẩm tự đưa về "tất cả kênh".
 */
export function dichTuTrangBaoCao(sp: ThamSoBaoCaoCu): string {
  if (sp.tab === "pnl") return "/tai-chinh?tab=loi-lo";
  if (sp.tab === "xu-huong") {
    // Tab mặc định của `/tai-chinh` khác nhau theo quyền người xem ⇒ luôn ghi rõ `tab=loi-lo`.
    return hrefChuyenTabGiuKhoangNgay<string>({ duongDan: "/tai-chinh", tabDich: "loi-lo", tabMacDinh: "", khoang: sp });
  }
  return hrefSanPham({ ...TRANG_THAI_MAC_DINH, kenh: sp.kenh || TAT_CA_KENH, sp: sp.sp || null }, giuKyTuThamSo(sp));
}
