/**
 * Khối "Sản phẩm trên kênh này" (B5) từ `laiSanPhamTheoKenh`: MỘT lượt đọc cho kênh đang xem + mọi kênh khác đang
 * bật (cột "Ở kênh khác"), rồi cắt hợp top `GIOI_HAN_SAN_PHAM_KENH` của ba chip (`hopTopCacChip`) trước khi gửi
 * xuống — chip nào cũng đủ dòng mà không gửi cả kho.
 */
import type { DateRange } from "@/lib/date-range";
import type { BangSanPhamKenh, DongSanPhamKenh, DongSanPhamKenhCheTruong, SanPhamOKenhKhac, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { demChipSanPham, hopTopCacChip } from "@/lib/kenh/san-pham-kenh";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { laiSanPhamTheoKenh, type DongLaiSanPham } from "@/lib/reports/lai-san-pham-theo-kenh";

/** Tỉ lệ lãi trên kênh khác; `null` khi không bán, doanh thu ≤ 0 hoặc chưa có giá vốn (lãi không tin được). */
function oKenhKhac(dong: DongLaiSanPham | undefined, kenhId: string): SanPhamOKenhKhac {
  if (!dong) return { kenhId, soLuong: 0, tiLeLai: null };
  const tinDuoc = dong.doanhThu > 0 && !dong.chuaCoGiaVon;
  return { kenhId, soLuong: dong.soLuong, tiLeLai: tinDuoc ? (dong.lai / dong.doanhThu) * 100 : null };
}

export async function bangSanPhamKenh(
  range: DateRange,
  kenhId: string,
  kenhKhac: readonly ThongTinKenh[],
  hrefXemTatCa: string | null,
  quyen: QuyenGiaVon & { coQuyenGiaVon: true }
): Promise<BangSanPhamKenh> {
  const kq = await laiSanPhamTheoKenh(range, [kenhId, ...kenhKhac.map((k) => k.id)], quyen);
  if (!kq.coQuyenGiaVon) throw new Error("bangSanPhamKenh: thiếu quyền giá vốn");
  const theoSanPhamKhac = new Map(
    kenhKhac.map((k) => [k.id, new Map((kq.theoKenh.get(k.id) ?? []).map((d) => [d.productId, d]))])
  );
  const tatCa: DongSanPhamKenh[] = (kq.theoKenh.get(kenhId) ?? []).map((d) => ({
    productId: d.productId,
    ten: d.ten,
    sku: d.sku,
    soLuong: d.soLuong,
    doanhThu: d.doanhThu,
    lai: d.lai,
    chuaCoGiaVon: d.chuaCoGiaVon,
    oKenhKhac: kenhKhac.map((k) => oKenhKhac(theoSanPhamKhac.get(k.id)?.get(d.productId), k.id)),
  }));
  return {
    dong: hopTopCacChip(tatCa),
    demChip: demChipSanPham(tatCa),
    kenhKhac: kenhKhac.map((k) => ({ id: k.id, ten: k.ten, mau: k.mau })),
    hrefXemTatCa,
  };
}

/** Bản che: chỉ kênh đang xem, không select giá vốn; bản che tự sắp/cắt chip "Bán chạy". */
export async function bangSanPhamKenhChe(
  range: DateRange,
  kenhId: string,
  hrefXemTatCa: string | null
): Promise<{ dong: DongSanPhamKenhCheTruong[]; demChip: { chay: number }; hrefXemTatCa: string | null }> {
  const kq = await laiSanPhamTheoKenh(range, [kenhId], { coQuyenGiaVon: false });
  const dong = (kq.theoKenh.get(kenhId) ?? []).map((d) => ({
    productId: d.productId,
    ten: d.ten,
    sku: d.sku,
    soLuong: d.soLuong,
    doanhThu: d.doanhThu,
  }));
  return { dong, demChip: { chay: dong.length }, hrefXemTatCa };
}
