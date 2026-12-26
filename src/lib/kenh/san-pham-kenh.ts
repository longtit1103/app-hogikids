/**
 * Luật khối "Sản phẩm trên kênh này" (B5) — chép `spDong`/`chipKhac`/`rB5` của `ban-mau-kenh-chi-tiet.html`:
 * ba chip lọc/sắp, màu chip "Ở kênh khác", câu đầu khối. Dùng ở CẢ loader (chọn hợp top N mỗi chip trước khi gửi
 * xuống) lẫn giao diện (lọc/sắp ở client) để hai bên không lệch nhau.
 *
 * Lệch bản mẫu có chủ ý (bản mẫu không có ca này): sản phẩm `chuaCoGiaVon` có lãi không tin được ⇒ không vào chip
 * "Lãi nhiều nhất", "Lỗ hoặc lãi mỏng" và câu đầu khối; vẫn có ở "Bán chạy".
 * Thuần: không Prisma/Next.
 */
import type { ChipSanPham, DongSanPhamKenh, DongSanPhamKenhCheTruong, SanPhamOKenhKhac } from "@/lib/kenh/kieu-du-lieu-kenh";
import { GIOI_HAN_SAN_PHAM_KENH, NGUONG_LAI_MONG, NGUONG_LAI_TOT_KENH_KHAC } from "@/lib/kenh/nguong-kenh";

/** Lãi trước quảng cáo / doanh thu × 100 của sản phẩm trên kênh; doanh thu ≤ 0 ⇒ 0 (bản mẫu `pct`). */
export function tiLeLaiSanPham(r: Pick<DongSanPhamKenh, "lai" | "doanhThu">): number {
  return r.doanhThu > 0 ? (r.lai / r.doanhThu) * 100 : 0;
}

const laMong = (r: DongSanPhamKenh): boolean => !r.chuaCoGiaVon && tiLeLaiSanPham(r) < NGUONG_LAI_MONG;

/** Màu chip "Ở kênh khác": lỗ đỏ · mỏng cam · tốt xanh · không bán xám. */
export function loaiChipKenhKhac(tiLeLai: number | null): "lo" | "mong" | "tot" | "xam" {
  if (tiLeLai == null) return "xam";
  return tiLeLai < 0 ? "lo" : tiLeLai < NGUONG_LAI_MONG ? "mong" : "tot";
}

/**
 * Chip "Ở kênh khác" chỉ vẽ kênh THẬT SỰ có bán sản phẩm này (số lượng > 0); kênh không bán bỏ hẳn để hàng khỏi cao
 * bất thường. Kênh có bán mà chưa tính được tỉ lệ (thiếu giá vốn) vẫn giữ — chip xám "—".
 */
export function chipKenhKhacCoBan<K extends { id: string }>(
  kenhKhac: readonly K[],
  oKenhKhac: readonly SanPhamOKenhKhac[],
): { kenh: K; o: SanPhamOKenhKhac }[] {
  const ra: { kenh: K; o: SanPhamOKenhKhac }[] = [];
  kenhKhac.forEach((kenh, i) => {
    const o = oKenhKhac[i];
    if (o && o.soLuong > 0) ra.push({ kenh, o });
  });
  return ra;
}

/**
 * Danh sách theo chip, đã sắp và cắt `GIOI_HAN_SAN_PHAM_KENH`:
 * - `lai`: sắp lãi giảm dần (bỏ sản phẩm chưa có giá vốn);
 * - `mong`: lãi < NGUONG_LAI_MONG% doanh thu, sắp tỉ lệ tăng dần (lỗ nặng nhất lên đầu);
 * - `chay`: sắp số lượng giảm dần.
 * Hoà giữ thứ tự đầu vào. Trả mảng MỚI.
 */
export function sanPhamTheoChip<T extends DongSanPhamKenhCheTruong>(ds: readonly T[], chip: "chay"): T[];
export function sanPhamTheoChip(ds: readonly DongSanPhamKenh[], chip: ChipSanPham): DongSanPhamKenh[];
export function sanPhamTheoChip(ds: readonly DongSanPhamKenhCheTruong[], chip: ChipSanPham): DongSanPhamKenhCheTruong[] {
  let ra: DongSanPhamKenhCheTruong[];
  if (chip === "chay") ra = [...ds].sort((x, y) => y.soLuong - x.soLuong);
  else {
    const day = ds as readonly DongSanPhamKenh[];
    ra =
      chip === "lai"
        ? day.filter((r) => !r.chuaCoGiaVon).sort((x, y) => y.lai - x.lai)
        : day.filter(laMong).sort((x, y) => tiLeLaiSanPham(x) - tiLeLaiSanPham(y));
  }
  return ra.slice(0, GIOI_HAN_SAN_PHAM_KENH);
}

/** Số sản phẩm mỗi chip trên TOÀN BỘ danh sách (trước khi cắt). */
export function demChipSanPham(ds: readonly DongSanPhamKenh[]): Record<ChipSanPham, number> {
  return { lai: ds.filter((r) => !r.chuaCoGiaVon).length, mong: ds.filter(laMong).length, chay: ds.length };
}

/** Hợp top N của cả ba chip — loader gửi đúng tập này xuống (chip nào cũng đủ N dòng mà không gửi cả kho). */
export function hopTopCacChip(ds: readonly DongSanPhamKenh[]): DongSanPhamKenh[] {
  const giu = new Set<DongSanPhamKenh>();
  for (const chip of ["lai", "mong", "chay"] as const) for (const r of sanPhamTheoChip(ds, chip)) giu.add(r);
  return ds.filter((r) => giu.has(r));
}

/**
 * Câu đầu khối: sản phẩm lỗ/lãi mỏng trên kênh đang xem mà lãi ≥ NGUONG_LAI_TOT_KENH_KHAC% ở một kênh khác.
 * Không có ⇒ `null` (không hiện câu). Chỉ bản chủ shop.
 */
export function cauSanPhamLaiTotKenhKhac(ds: readonly DongSanPhamKenh[], tenKenh: string): string | null {
  const lech = ds
    .filter((r) => laMong(r) && r.oKenhKhac.some((c) => c.tiLeLai != null && c.tiLeLai >= NGUONG_LAI_TOT_KENH_KHAC))
    .sort((x, y) => tiLeLaiSanPham(x) - tiLeLaiSanPham(y));
  if (!lech.length) return null;
  return `${lech.length} sản phẩm lỗ hoặc lãi mỏng trên ${tenKenh} nhưng lãi tốt ở kênh khác: ${lech.map((r) => r.ten).join(", ")}.`;
}
