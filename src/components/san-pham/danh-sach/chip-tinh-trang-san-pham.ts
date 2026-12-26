/**
 * Nút chip tình trạng của hai cách xem. Chip đếm trên TOÀN BỘ dòng (không theo bộ lọc khác) — đúng bản mẫu. Hàm THUẦN.
 */
import type { DongMaHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { khopTinhTrangMa, TEN_TINH_TRANG_MA } from "@/lib/san-pham/dong-ma-san-pham";
import type { NhanSanPham, TinhTrangMa, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { NHAN_TEN } from "@/lib/san-pham/tinh-nhan-san-pham";

export type NutChip = { khoa: string; ten: string; dem: number; bat: boolean; bam: () => void };

export function nutChipSanPham(ds: readonly { khoa: "tat-ca" | NhanSanPham; dem: number }[], tt: TrangThaiUrlSanPham, dat: DatTrangThaiSanPham): NutChip[] {
  return ds.map(({ khoa, dem }) => ({
    khoa,
    ten: khoa === "tat-ca" ? "Tất cả" : NHAN_TEN[khoa],
    dem,
    bat: khoa === "tat-ca" ? !tt.nhan && !tt.viec : tt.nhan === khoa,
    bam: () => dat({ nhan: khoa === "tat-ca" || tt.nhan === khoa ? null : khoa, ...(khoa === "tat-ca" ? { viec: null } : {}) }),
  }));
}

const CHIP_MA: readonly (TinhTrangMa | null)[] = [null, "duoi-nguong", "het-hang"];

export function nutChipMa(ds: readonly DongMaHienThi[], tt: TrangThaiUrlSanPham, dat: DatTrangThaiSanPham): NutChip[] {
  return CHIP_MA.map((k) => ({
    khoa: k ?? "tat-ca",
    ten: k ? TEN_TINH_TRANG_MA[k] : "Tất cả",
    dem: k ? ds.filter((d) => khopTinhTrangMa(d, k)).length : ds.length,
    bat: tt.tinhTrangMa === k,
    bam: () => dat({ tinhTrangMa: tt.tinhTrangMa === k ? null : k }),
  }));
}
