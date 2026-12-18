/**
 * Bản nháp ô nhập của ngăn kéo — hàm THUẦN (không React, không gọi server).
 *
 * Quy ước chủ shop chốt cho ô giá vốn: để TRỐNG rồi Lưu = GIỮ SỐ CŨ (không gửi `costPrice`); muốn xoá giá vốn thì gõ 0.
 * Ô ngưỡng thì ngược lại có chủ ý: để trống = về ngưỡng mặc định (gửi `null`). Chữ chưa sửa (`undefined`) = không gửi.
 * Bản che không có `giaVon` ở mã ⇒ mọi hàm ở đây bỏ qua giá vốn, không thể sinh `costPrice`.
 */
import type { DauVaoLuuNganKeo, DongLuuNganKeo } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { demMaSeThanhChuaCoGiaVon } from "@/lib/san-pham/tinh-chi-so-san-pham";
import type { MaSanPhamDayDu } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export const GIA_VON_TOI_DA = 1_000_000_000;
export const NGUONG_TOI_DA = 1_000_000;

/** Mã như bản nháp cần: `giaVon` vắng ở bản che. */
export type MaNhap = { variantId: string; nguong: number | null; giaVon?: number };
/** Chữ người dùng đang gõ, theo mã; `undefined` = chưa sửa ô đó. */
export type BanNhap = Record<string, { von?: string; nguong?: string }>;

export type DocSo = { loai: "rong" } | { loai: "loi" } | { loai: "so"; v: number };

/**
 * Nhận "85000", "85.000", "85,000", "85 000 đ"; từ chối chữ, số âm, số thập phân, vượt trần.
 *
 * Dấu chấm/phẩy/cách CHỈ được là dấu phân nhóm nghìn ĐÚNG chỗ: nhóm đầu 1–3 chữ số, các nhóm sau đúng 3, cùng một loại
 * dấu. Chuỗi nhóm sai ("76.0005000" — số mới gõ dính vào số cũ còn dấu chấm) KHÔNG được đoán lại thành số lớn mà báo
 * lỗi, vì giá vốn là giá vốn HIỆN HÀNH: một số sai âm thầm làm hỏng giá vốn hàng bán của mọi kỳ.
 */
export function docSoNhap(chu: string, toiDa: number): DocSo {
  if (chu.trim() === "") return { loai: "rong" };
  const t = chu.replace(/[₫đ]/gi, "").trim();
  if (t === "") return { loai: "loi" };
  const nhomDung = /^\d{1,3}(?:\.\d{3})+$/.test(t) || /^\d{1,3}(?:,\d{3})+$/.test(t) || /^\d{1,3}(?:\s\d{3})+$/.test(t);
  if (!/^\d+$/.test(t) && !nhomDung) return { loai: "loi" };
  const v = Number.parseInt(t.replace(/\D/g, ""), 10);
  return v > toiDa ? { loai: "loi" } : { loai: "so", v };
}

/** Kết quả đọc một ô: `gui` = có đi vào lời gọi lưu hay không; `doi` = khác số đang có thật. */
export type TrangThaiO = { daSua: boolean; loi: boolean; gui: boolean; doi: boolean; giaTri: number | null; xoaTrang: boolean };
const CHUA_SUA: TrangThaiO = { daSua: false, loi: false, gui: false, doi: false, giaTri: null, xoaTrang: false };

export function trangThaiGiaVon(m: MaNhap, chu: string | undefined): TrangThaiO {
  if (chu === undefined || m.giaVon === undefined) return CHUA_SUA;
  const d = docSoNhap(chu, GIA_VON_TOI_DA);
  if (d.loai === "loi") return { ...CHUA_SUA, daSua: true, loi: true };
  // Trống = giữ số cũ: KHÔNG gửi (không bao giờ thành 0).
  if (d.loai === "rong") return { ...CHUA_SUA, daSua: true, xoaTrang: m.giaVon > 0 };
  return { daSua: true, loi: false, gui: d.v !== m.giaVon, doi: d.v !== m.giaVon, giaTri: d.v, xoaTrang: false };
}

export function trangThaiNguong(m: MaNhap, chu: string | undefined): TrangThaiO {
  if (chu === undefined) return CHUA_SUA;
  const d = docSoNhap(chu, NGUONG_TOI_DA);
  if (d.loai === "loi") return { ...CHUA_SUA, daSua: true, loi: true };
  const giaTri = d.loai === "rong" ? null : d.v;
  const doi = giaTri !== m.nguong;
  return { daSua: true, loi: false, gui: doi, doi, giaTri, xoaTrang: false };
}

export type TomTatNhap = {
  soDoi: number;
  coLoi: boolean;
  /** Giá vốn mới của các mã ĐỔI THẬT (để tính "lãi sẽ đổi"); ô trống không vào đây. */
  ghiDe: Record<string, number>;
  /** Số mã đang có giá vốn mà ô đã gõ 0. */
  soSeThanhChuaCo: number;
};

export function tomTatBanNhap(ma: readonly MaNhap[], nhap: BanNhap): TomTatNhap {
  let soDoi = 0;
  let coLoi = false;
  const ghiDe: Record<string, number> = {};
  for (const m of ma) {
    const von = trangThaiGiaVon(m, nhap[m.variantId]?.von);
    const ng = trangThaiNguong(m, nhap[m.variantId]?.nguong);
    if (von.loi || ng.loi) coLoi = true;
    if (von.doi && von.giaTri !== null) {
      soDoi++;
      ghiDe[m.variantId] = von.giaTri;
    }
    if (ng.doi) soDoi++;
  }
  const maDay = ma.filter((m): m is MaNhap & { giaVon: number } => m.giaVon !== undefined).map((m) => ({ variantId: m.variantId, giaVon: m.giaVon }) as MaSanPhamDayDu);
  return { soDoi, coLoi, ghiDe, soSeThanhChuaCo: demMaSeThanhChuaCoGiaVon(ghiDe, maDay) };
}

/** Lời gọi lưu: chỉ mã có ô đổi thật, mỗi trường sửa kèm giá trị gốc lúc mở ngăn kéo. */
export function dauVaoLuuTuNhap(productId: string, ma: readonly MaNhap[], nhap: BanNhap): DauVaoLuuNganKeo {
  const dong: DongLuuNganKeo[] = [];
  for (const m of ma) {
    const von = trangThaiGiaVon(m, nhap[m.variantId]?.von);
    const ng = trangThaiNguong(m, nhap[m.variantId]?.nguong);
    if (!von.gui && !ng.gui) continue;
    const d: DongLuuNganKeo = { variantId: m.variantId };
    if (von.gui && von.giaTri !== null && m.giaVon !== undefined) {
      d.costPrice = von.giaTri;
      d.costPriceGoc = m.giaVon;
    }
    if (ng.gui) {
      d.lowStockThreshold = ng.giaTri;
      d.lowStockThresholdGoc = m.nguong;
    }
    dong.push(d);
  }
  return { productId, dong };
}
