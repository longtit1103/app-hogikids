/**
 * Sắp xếp, lọc, tìm, phân trang bảng sản phẩm — chạy ở client trên các dòng gọn server trả về, và dùng lại nguyên
 * hàm này cho xuất Excel (file = đúng tập đang xem). Hàm THUẦN.
 *
 * Luật sắp xếp (3 nhóm, cả hai chiều): nhóm 0 = có số đủ → nhóm 1 = lãi/biên "chưa đủ giá vốn" → nhóm 2 = "—".
 * Nhóm luôn đi theo thứ tự 0, 1, 2 dù tăng hay giảm; chỉ TRONG một nhóm mới xếp theo giá trị, hoà ⇒ theo tên.
 * Cột "Còn bán được": còn tồn mà không bán = lâu nhất (+∞); hết hàng mà còn bán = 0 ngày; hết tồn ∧ không bán = "—".
 */
import type {
  ChieuXep,
  DongSanPhamChung,
  KhoaViec,
  KhoaXep,
  NhanSanPham,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Số sản phẩm mỗi trang. */
export const SO_SAN_PHAM_MOI_TRANG = 20;

export const XEP_NHAN: Readonly<Record<KhoaXep, string>> = Object.freeze({
  ten: "Tên A–Z",
  daBan: "Đã bán nhiều nhất",
  doanhThu: "Doanh thu cao nhất",
  lai: "Lãi trước phí sàn và voucher cao nhất",
  bien: "Biên lãi cao nhất",
  ton: "Tồn nhiều nhất",
  con: "Còn bán được ít ngày nhất",
});

export const KHOA_XEP: readonly KhoaXep[] = ["ten", "daBan", "doanhThu", "lai", "bien", "ton", "con"];
export const KHOA_XEP_MAC_DINH: KhoaXep = "doanhThu";
export const CHIEU_XEP_MAC_DINH: ChieuXep = "giam";

/** Khoá xếp chỉ chủ shop dùng: thứ tự theo lãi / biên cũng lộ lãi, nên bản che không có hai khoá này ở MỌI lối vào. */
const KHOA_XEP_CHI_CHU_SHOP: readonly KhoaXep[] = ["lai", "bien"];
export const khoaXepChoPhep = (khoa: KhoaXep, coQuyenGiaVon: boolean): boolean => coQuyenGiaVon || !KHOA_XEP_CHI_CHU_SHOP.includes(khoa);

/** Chiều khi bấm sang một khoá mới: tên và "còn bán được" tăng dần, còn lại giảm dần. */
export const chieuMacDinhCuaKhoa = (khoa: KhoaXep): ChieuXep => (khoa === "ten" || khoa === "con" ? "tang" : "giam");

export const TEN_VIEC: Readonly<Record<KhoaViec, string>> = Object.freeze({
  sapHet: "Sắp hết hoặc đã hết hàng",
  daBanThieuGiaVon: "Đã bán mà chưa có giá vốn",
  lechPancake: "Giá vốn lệch Pancake",
  tonDong: "Tồn đọng",
});

/** Dòng nào cũng sắp được; `lai`/`bien`/`laiChuaDu` chỉ có ở dòng đủ quyền. */
export type DongXep = DongSanPhamChung & { lai?: number; bien?: number | null; laiChuaDu?: boolean };

export type GiaTriXep = { nhom: 0 | 1 | 2; v?: number | string };

export function giaTriXep(d: DongXep, khoa: KhoaXep): GiaTriXep {
  switch (khoa) {
    case "ten":
      return { nhom: 0, v: d.ten };
    case "daBan":
      return { nhom: 0, v: d.daBan };
    case "doanhThu":
      return { nhom: 0, v: d.doanhThu };
    case "lai":
      if (d.lai === undefined || d.daBan === 0) return { nhom: 2 };
      return { nhom: d.laiChuaDu ? 1 : 0, v: d.lai };
    case "bien":
      if (d.bien === undefined || d.bien === null || d.daBan === 0) return { nhom: 2 };
      return { nhom: d.laiChuaDu ? 1 : 0, v: d.bien };
    case "ton":
      return { nhom: 0, v: d.ton };
    case "con":
      if (d.ton <= 0) return d.conBanDuoc === null ? { nhom: 2 } : { nhom: 0, v: 0 };
      return { nhom: 0, v: d.conBanDuoc === null ? Infinity : d.conBanDuoc };
  }
}

const soSanh = (x: number | string, y: number | string): number =>
  typeof x === "string" ? x.localeCompare(y as string, "vi") : x < (y as number) ? -1 : x > (y as number) ? 1 : 0;

/** Sắp ổn định, không đổi mảng đầu vào. */
export function xepSanPham<T extends DongXep>(ds: readonly T[], khoa: KhoaXep, chieu: ChieuXep): T[] {
  return ds
    .map((d) => ({ d, g: giaTriXep(d, khoa) }))
    .sort((a, b) => {
      if (a.g.nhom !== b.g.nhom) return a.g.nhom - b.g.nhom;
      const c = a.g.nhom === 2 ? 0 : soSanh(a.g.v as number | string, b.g.v as number | string);
      return (chieu === "tang" ? c : -c) || a.d.ten.localeCompare(b.d.ten, "vi");
    })
    .map((x) => x.d);
}

/** Bỏ dấu tiếng Việt + chữ thường — dùng cả khi dựng `tuKhoaTim` lẫn khi so với ô tìm. */
export const khongDau = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();

export type BoLocSanPham = {
  /** Tập id sản phẩm của nhóm việc đang chọn; `null` = không lọc theo việc. */
  idTrongViec: ReadonlySet<string> | null;
  nhan: NhanSanPham | null;
  /** Tên danh mục; `null` = tất cả. */
  dm: string | null;
  q: string;
};

/** Lọc theo nhóm việc / nhãn / danh mục / ô tìm (tên, SKU, nhãn biến thể — không phân biệt dấu). */
export function locSanPham<T extends DongXep & { nhan: readonly NhanSanPham[] }>(ds: readonly T[], bo: BoLocSanPham): T[] {
  const k = khongDau(bo.q.trim());
  return ds.filter((d) => {
    if (bo.idTrongViec && !bo.idTrongViec.has(d.id)) return false;
    if (bo.nhan && !d.nhan.includes(bo.nhan)) return false;
    if (bo.dm !== null && d.danhMuc !== bo.dm) return false;
    if (k && !d.tuKhoaTim.includes(k)) return false;
    return true;
  });
}

export type KetQuaPhanTrang<T> = { dong: T[]; trang: number; tongTrang: number; tong: number };

/** Cắt 20 dòng/trang; số trang quá lớn kẹp về trang cuối, nhỏ hơn 1 kẹp về 1. */
export function phanTrang<T>(ds: readonly T[], trang: number, moiTrang: number = SO_SAN_PHAM_MOI_TRANG): KetQuaPhanTrang<T> {
  const tongTrang = Math.max(1, Math.ceil(ds.length / moiTrang));
  const t = Math.min(Math.max(1, Math.trunc(trang) || 1), tongTrang);
  return { dong: ds.slice((t - 1) * moiTrang, t * moiTrang), trang: t, tongTrang, tong: ds.length };
}
