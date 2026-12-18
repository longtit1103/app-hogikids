/**
 * "Lãi kỳ này sẽ đổi từ A thành B" của thanh chưa lưu — tính ở trình duyệt bằng CHÍNH `layLaiDoiKhiLuuGiaVon` của lớp
 * thuần (không viết công thức thứ hai). Dữ liệu ngăn kéo chỉ có số bán theo mã nên dựng lại đúng đầu vào hàm đó: mỗi mã
 * một dòng gộp mang số cái đã bán (theo kênh trang đang xem) và doanh thu suy ra từ `lai + đãBán × giáVốn`.
 * Không gọi server, không ghi gì.
 */
import {
  TAT_CA_KENH,
  type ChiTietSanPham,
  type DongMaGop,
  type MaSanPhamDayDu,
  type SanPhamDayDu,
  type SoBan,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { lapChiMucBan, layLaiDoiKhiLuuGiaVon, type LaiDoiKhiLuu } from "@/lib/san-pham/tinh-chi-so-san-pham";

const KHONG: SoBan = { soLuong: 0, doanhThu: 0 };

export function layLaiDoiTuChiTiet(ct: ChiTietSanPham, ghiDe: Record<string, number>): LaiDoiKhiLuu {
  const ma: MaSanPhamDayDu[] = ct.ma.map((m) => ({
    variantId: m.variantId,
    sku: m.sku,
    nhan: m.nhan,
    giaBan: m.giaBan,
    ton: m.ton,
    nguong: m.nguong,
    giaVon: m.giaVon,
  }));
  const sp: SanPhamDayDu = { id: ct.id, ten: ct.ten, danhMuc: ct.danhMuc, ma };
  const dongGop: DongMaGop[] = ct.ma.map((m) => ({
    variantId: m.variantId,
    kenhId: TAT_CA_KENH,
    nay: { soLuong: m.daBan, doanhThu: m.lai + m.daBan * m.giaVon },
    truoc: KHONG,
    ngay30: KHONG,
    ngay60: KHONG,
    ngayBanDau: null,
  }));
  return layLaiDoiKhiLuuGiaVon(sp, lapChiMucBan(dongGop), TAT_CA_KENH, ghiDe);
}
