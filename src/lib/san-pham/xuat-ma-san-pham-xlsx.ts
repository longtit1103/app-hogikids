/**
 * Sheet `Tung ma` (mỗi cỡ/màu một dòng) của file Excel trang Sản phẩm. Hàm THUẦN; tập dòng và thứ tự do `locMa` + `xepMa`
 * của màn hình quyết định, ở đây chỉ đổi dòng thành ô.
 *
 * Bất biến:
 *  - Bản đủ quyền và bản che là HAI hàm dựng riêng. Cột chung được chọn từng trường một nên dòng lỡ mang giá vốn cũng
 *    không đưa được số đó ra file.
 *  - Ô không có nghĩa thì TRỐNG HẲN (không khoá trong dòng). Mã chưa có giá vốn để trống cả Giá vốn lẫn Giá trị tồn: ghi 0
 *    sẽ bị hiểu là hàng không tốn vốn.
 *  - Tồn âm ghi số thật, tính là hết hàng.
 */
import { locMa, TEN_TINH_TRANG_MA, xepMa } from "@/lib/san-pham/dong-ma-san-pham";
import type { DongMa, DongMaChe, DongMaChung, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export type GiaTriO = string | number;
export type DongXlsx = Record<string, GiaTriO>;

/** Cùng hình dạng với `SheetXuat` của route xuất (không import vì lớp tính không được kéo Prisma). */
export type SheetXuatSanPham = { name: string; header: string[]; rows: DongXlsx[] };

export const TEN_SHEET_MA = "Tung ma";

export const HEADER_XUAT_MA_CHUNG: readonly string[] = [
  "SKU",
  "Sản phẩm",
  "Cỡ/màu",
  "Danh mục",
  "Tồn",
  "Ngưỡng",
  "Đã bán",
  "Tốc độ bán mỗi ngày",
  "Còn bán được (ngày)",
  "Không bán",
  "Tình trạng",
];

/** Cột chỉ người có quyền giá vốn thấy — nối SAU cột chung. */
export const HEADER_XUAT_MA_GIA_VON: readonly string[] = ["Giá vốn", "Giá trị tồn"];

/** Chữ trơn, tránh bảng tính hiểu là công thức. Chỉ áp cho ô chữ; ô số giữ nguyên là số. */
export function anToanO(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

/** Làm tròn 2 số lẻ (tốc độ bán). */
export const lam2 = (x: number): number => Math.round(x * 100) / 100;

export const khongBanChu = (khongBan: 30 | 60 | null): string => (khongBan === null ? "" : `Không bán ${khongBan} ngày`);

/** "" = không có gì cần để ý. Hết hàng xét trước: mã đã hết cũng nằm dưới ngưỡng. */
function tinhTrangChu(d: DongMaChung): string {
  if (d.ton <= 0) return d.conBanDuoc === null ? `${TEN_TINH_TRANG_MA["het-hang"]}, không bán 30 ngày` : TEN_TINH_TRANG_MA["het-hang"];
  return d.duoiNguong ? TEN_TINH_TRANG_MA["duoi-nguong"] : "";
}

function cotChung(d: DongMaChung): DongXlsx {
  const dong: DongXlsx = {
    SKU: anToanO(d.sku),
    "Sản phẩm": anToanO(d.ten),
    "Cỡ/màu": anToanO(d.nhan),
    "Danh mục": anToanO(d.danhMuc),
    Tồn: d.ton,
    Ngưỡng: d.nguongHieuLuc,
    "Đã bán": d.daBan,
    "Tốc độ bán mỗi ngày": lam2(d.tocDo),
  };
  if (d.conBanDuoc !== null) dong["Còn bán được (ngày)"] = d.conBanDuoc;
  if (d.khongBan !== null) dong["Không bán"] = khongBanChu(d.khongBan);
  const tinhTrang = tinhTrangChu(d);
  if (tinhTrang) dong["Tình trạng"] = tinhTrang;
  return dong;
}

const cotGiaVon = (d: DongMa): DongXlsx => (d.giaVon === 0 ? {} : { "Giá vốn": d.giaVon, "Giá trị tồn": d.giaTriTon });

/** Bản đủ quyền: cột chung + giá vốn, giá trị tồn. */
export const sheetMaDayDu = (ma: readonly DongMa[]): SheetXuatSanPham => ({
  name: TEN_SHEET_MA,
  header: [...HEADER_XUAT_MA_CHUNG, ...HEADER_XUAT_MA_GIA_VON],
  rows: ma.map((d) => ({ ...cotChung(d), ...cotGiaVon(d) })),
});

/** Bản che: chỉ cột chung. */
export const sheetMaChe = (ma: readonly DongMaChe[]): SheetXuatSanPham => ({
  name: TEN_SHEET_MA,
  header: [...HEADER_XUAT_MA_CHUNG],
  rows: ma.map(cotChung),
});

/** Lượt đọc quên xin dòng từng mã ⇒ ném, không lặng lẽ ra file thiếu dòng. */
function batBuocCo<T>(dongMa: readonly T[] | null): readonly T[] {
  if (dongMa === null) throw new Error("Dữ liệu xuất Excel thiếu dòng từng mã (cần đọc với canDongMa)");
  return dongMa;
}

/** Tập + thứ tự mã của cách xem "Từng cỡ/màu": cùng hai hàm với màn hình, mọi trang. */
export function locVaXepMa<T extends DongMaChung>(
  dongMa: readonly T[] | null,
  t: Pick<TrangThaiUrlSanPham, "tinhTrangMa" | "dm" | "q" | "xepMa" | "chieuMa">,
): T[] {
  return xepMa(locMa(batBuocCo(dongMa), { tinhTrang: t.tinhTrangMa, dm: t.dm, q: t.q }), t.xepMa, t.chieuMa);
}

/** Mọi mã của các sản phẩm trong file, đi theo thứ tự sản phẩm. */
export function maTheoSanPham<T extends DongMaChung>(sanPham: readonly { id: string }[], dongMa: readonly T[] | null): T[] {
  const theoSp = new Map<string, T[]>();
  for (const d of batBuocCo(dongMa)) {
    const nhom = theoSp.get(d.spId);
    if (nhom) nhom.push(d);
    else theoSp.set(d.spId, [d]);
  }
  return sanPham.flatMap((sp) => theoSp.get(sp.id) ?? []);
}
