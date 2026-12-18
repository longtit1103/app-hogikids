/**
 * Bốn nhóm "Việc cần làm" (luôn mọi kênh, kỳ này): sắp hết/đã hết · đã bán mà chưa có giá vốn · giá vốn lệch
 * Pancake · tồn đọng. Hàm THUẦN.
 *
 * Bất biến:
 *  - "Đã bán mà chưa có giá vốn" đếm theo MÃ (biến thể) và nhận DANH SÁCH mã do `docMaDaBanThieuGiaVon` trả — cùng
 *    nguồn với số đỏ ở thanh bên; hàm này không tự suy từ dòng gộp.
 *  - Nhóm lệch Pancake + "lãi dư ít nhất" cần số Pancake (nạp trễ) nên tách thành `tinhLechPancake`.
 *  - Bản che chỉ có hai nhóm kho, không có "vốn nằm trong đó".
 */
import {
  TAT_CA_KENH,
  type BoViec,
  type BoViecCheTruong,
  type GiaVonPancake,
  type LechPancake,
  type NhanSanPham,
  type SanPhamDauVao,
  type SanPhamDayDu,
  type ViecDaBanThieuGiaVon,
  type ViecSapHet,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { congMa, giaTriTonSanPham, tocDoBan, type ChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";

/** Một mã đã bán trong kỳ mà giá vốn 0 (kết quả của `docMaDaBanThieuGiaVon`). */
export type MaDaBanThieuGiaVon = { sp: string; variantId: string; sku: string };

/** Nhãn của từng sản phẩm theo id — tính một lần rồi truyền vào. */
export type NhanTheoSanPham = ReadonlyMap<string, readonly NhanSanPham[]>;

const coNhan = (nhan: NhanTheoSanPham, id: string, n: NhanSanPham): boolean => nhan.get(id)?.includes(n) ?? false;
const duNhat = (ids: readonly string[]): string[] => [...new Set(ids)];

/** "Đã bán mà chưa có giá vốn" từ danh sách mã. `laiDuItNhat` chỉ có sau khi nạp số Pancake. */
export function tinhNhomDaBanThieuGiaVon(danhSachMa: readonly MaDaBanThieuGiaVon[], laiDuItNhat: number | null = null): ViecDaBanThieuGiaVon {
  return {
    khoa: "daBanThieuGiaVon",
    soLuong: danhSachMa.length,
    danhSach: duNhat(danhSachMa.map((x) => x.sp)),
    danhSachMa: danhSachMa.map((x) => ({ sp: x.sp, variantId: x.variantId, sku: x.sku })),
    laiDuItNhat,
  };
}

/** Nhóm "Sắp hết hoặc đã hết hàng": sắp hết ∪ đã hết mà 30 ngày qua vẫn có bán; số phụ = doanh thu/ngày đang mất. */
export function tinhViecSapHet(sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan, nhan: NhanTheoSanPham): ViecSapHet {
  const sapHet = sanPham.filter((s) => coNhan(nhan, s.id, "sap-het"));
  const daHet = sanPham.filter((s) => coNhan(nhan, s.id, "het-hang") && tocDoBan(s, chiMuc) > 0);
  const matMoiNgay = daHet.reduce((a, s) => a + s.ma.reduce((x, m) => x + congMa(chiMuc, m.variantId, TAT_CA_KENH, "ngay30").doanhThu, 0) / 30, 0);
  const danhSach = duNhat([...sapHet, ...daHet].map((s) => s.id));
  return { khoa: "sapHet", soLuong: danhSach.length, danhSach, soPhu: Math.round(matMoiNgay), soSapHet: sapHet.length, soDaHet: daHet.length };
}

/** Bản đủ quyền của ba nhóm đồng bộ (lệch Pancake nạp trễ riêng). */
export function tinhViecCanLam(
  sanPham: readonly SanPhamDayDu[],
  chiMuc: ChiMucBan,
  nhan: NhanTheoSanPham,
  maThieuGiaVon: readonly MaDaBanThieuGiaVon[],
): BoViec {
  const tonDong = sanPham.filter((s) => coNhan(nhan, s.id, "ton-dong"));
  return {
    sapHet: tinhViecSapHet(sanPham, chiMuc, nhan),
    daBanThieuGiaVon: tinhNhomDaBanThieuGiaVon(maThieuGiaVon),
    tonDong: { khoa: "tonDong", soLuong: tonDong.length, danhSach: tonDong.map((s) => s.id), vonNam: tonDong.reduce((a, s) => a + giaTriTonSanPham(s), 0) },
  };
}

/** Bản che: hai nhóm kho, không vốn. */
export function tinhViecCanLamChe(sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan, nhan: NhanTheoSanPham): BoViecCheTruong {
  const tonDong = sanPham.filter((s) => coNhan(nhan, s.id, "ton-dong"));
  return {
    sapHet: tinhViecSapHet(sanPham, chiMuc, nhan),
    tonDong: { khoa: "tonDong", soLuong: tonDong.length, danhSach: tonDong.map((s) => s.id) },
  };
}

/**
 * Khối nạp trễ: mã có giá vốn > 0 mà Pancake có số khác = lệch; "lãi dư ít nhất" = Σ (số bán kỳ này × giá Pancake) của
 * các mã đã bán thiếu giá vốn mà Pancake có số (mã không có số Pancake không cộng).
 */
export function tinhLechPancake(
  sanPham: readonly SanPhamDayDu[],
  chiMuc: ChiMucBan,
  giaPancake: GiaVonPancake,
  maThieuGiaVon: readonly MaDaBanThieuGiaVon[],
): LechPancake {
  const danhSachMa: { sp: string; variantId: string; sku: string }[] = [];
  for (const s of sanPham) {
    for (const m of s.ma) {
      const pc = giaPancake.get(m.variantId);
      if (m.giaVon > 0 && pc != null && pc !== m.giaVon) danhSachMa.push({ sp: s.id, variantId: m.variantId, sku: m.sku });
    }
  }
  let laiDuItNhat = 0;
  for (const x of maThieuGiaVon) {
    const pc = giaPancake.get(x.variantId);
    if (pc) laiDuItNhat += congMa(chiMuc, x.variantId, TAT_CA_KENH, "nay").soLuong * pc;
  }
  const giaTheoMa: Record<string, number | null> = {};
  for (const s of sanPham) for (const m of s.ma) giaTheoMa[m.variantId] = giaPancake.get(m.variantId) ?? null;
  return {
    nhom: { khoa: "lechPancake", soLuong: danhSachMa.length, danhSach: duNhat(danhSachMa.map((x) => x.sp)), danhSachMa },
    laiDuItNhat,
    giaPancake: giaTheoMa,
  };
}
