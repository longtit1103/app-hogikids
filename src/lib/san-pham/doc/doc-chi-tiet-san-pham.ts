/**
 * Dữ liệu ngăn kéo chi tiết MỘT sản phẩm: từng mã (tồn, ngưỡng, đã bán kỳ, tốc độ, còn bán được, gợi ý lượng hàng,
 * giá vốn/lãi nếu đủ quyền) + chuỗi 60 ngày × kênh. Một câu gộp lọc theo sản phẩm + một câu chuỗi; hàm thuần dựng nốt.
 *
 * Nhánh thiếu quyền KHÔNG đọc `costPrice`, trả kiểu che. Sản phẩm không tồn tại ⇒ `null`. Thuần ĐỌC.
 */
import type { DateRange } from "@/lib/date-range";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { getDefaultThreshold } from "@/lib/queries/variants";
import { docSanPhamChe, docSanPhamDayDu } from "@/lib/san-pham/doc/doc-san-pham-dau-vao";
import { dungChiTietChe, dungChiTietSanPham } from "@/lib/san-pham/dung-chi-tiet-san-pham";
import type { ChiTietSanPhamTheoQuyen, NguCanhTinh } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { docChuoi60NgaySanPham, docGopBanSanPham, dungCuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

export type ThamSoDocChiTietSanPham = {
  productId: string;
  /** `TAT_CA_KENH` hoặc `Channel.id` — số "đã bán" của từng mã theo kênh này. */
  kenh: string;
  kyTinh: DateRange;
  kySoSanh: DateRange;
  quyen: QuyenGiaVon;
  now: Date;
};

export async function docChiTietSanPham(p: ThamSoDocChiTietSanPham): Promise<ChiTietSanPhamTheoQuyen | null> {
  const cuaSo = dungCuaSoDoc(p.kyTinh, p.kySoSanh, p.now);
  const dayDu = p.quyen.coQuyenGiaVon;
  const [gop, chuoiNgay, nguongMacDinh, spDayDu, spChe] = await Promise.all([
    docGopBanSanPham(cuaSo, p.productId),
    docChuoi60NgaySanPham(p.productId, cuaSo, p.now),
    getDefaultThreshold(),
    dayDu ? docSanPhamDayDu({ productId: p.productId }) : Promise.resolve([]),
    dayDu ? Promise.resolve([]) : docSanPhamChe({ productId: p.productId }),
  ]);
  const ctx: NguCanhTinh = { homNay: formatNgayVn(p.now, "yyyy-MM-dd"), nguongMacDinh };
  if (dayDu) return spDayDu[0] ? dungChiTietSanPham(spDayDu[0], gop.dongGop, ctx, p.kenh, chuoiNgay) : null;
  return spChe[0] ? dungChiTietChe(spChe[0], gop.dongGop, ctx, p.kenh, chuoiNgay) : null;
}
