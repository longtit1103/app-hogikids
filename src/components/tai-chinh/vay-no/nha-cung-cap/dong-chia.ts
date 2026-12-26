/**
 * Trạng thái các dòng "nợ ai, bao nhiêu" của form Ghi nợ và form Sửa phần chia. Thuần — việc khớp/lệch do
 * `kiemChiaPhieu` quyết, tên trùng so bằng `chuanHoaTen` (cùng hàm server dùng).
 */
import type { GoiYDongTach } from "@/lib/no-phai-tra/tach-no/doc-ghi-chu-tach-no";
import type { DongChiaGui } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import { chuanHoaTen, type NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

export type DongNhap = {
  khoa: number;
  /** "" = chưa chọn (chỉ khi không gõ tên mới). */
  noiId: string;
  /** Khác null ⇒ dòng đang gõ tên nơi mới. */
  tenMoi: string | null;
  moTa: string;
  soTien: number;
  /**
   * Khác null ⇒ nơi này đã có dòng tiền trong phiếu (số = đã trả trừ đã hoàn, có thể 0): không đổi nơi, không bỏ dòng, nhưng
   * nhận phần 0đ.
   */
  daTraRong: number | null;
};

const khoaTiep = (dong: readonly DongNhap[]) => dong.reduce((m, d) => Math.max(m, d.khoa), 0) + 1;

/** Dòng mới: danh bạ còn rỗng thì gõ tên luôn, không bắt mở ô chọn chỉ có một lựa chọn. */
export function themDong(dong: readonly DongNhap[], coDanhBa: boolean, soTien: number): DongNhap[] {
  return [
    ...dong,
    { khoa: khoaTiep(dong), noiId: "", tenMoi: coDanhBa ? null : "", moTa: "", soTien, daTraRong: null },
  ];
}

export function dongTuGoiY(goiY: readonly GoiYDongTach[], coDanhBa: boolean): DongNhap[] {
  if (goiY.length === 0) return themDong([], coDanhBa, 0);
  return goiY.map((g, i) => ({
    khoa: i + 1,
    noiId: g.nhaCungCapId ?? "",
    tenMoi: g.nhaCungCapId === null ? g.ten : null,
    moTa: g.moTa,
    soTien: g.soTien,
    daTraRong: null,
  }));
}

export function tenDong(d: DongNhap, noi: readonly NhaCungCapGon[]): string {
  if (d.tenMoi !== null) return d.tenMoi.trim();
  return noi.find((n) => n.id === d.noiId)?.ten ?? "";
}

export const thieuTenHoacTien = (dong: readonly DongNhap[], noi: readonly NhaCungCapGon[]) =>
  dong.some((d) => tenDong(d, noi) === "" || (d.soTien <= 0 && d.daTraRong === null));

export function trungNoi(dong: readonly DongNhap[], noi: readonly NhaCungCapGon[]): boolean {
  const ten = dong.map((d) => chuanHoaTen(tenDong(d, noi))).filter((t) => t !== "");
  return new Set(ten).size < ten.length;
}

export function dongGui(dong: readonly DongNhap[], noi: readonly NhaCungCapGon[]): DongChiaGui[] {
  return dong.map((d) =>
    d.tenMoi === null
      ? { nhaCungCapId: d.noiId, soTien: d.soTien }
      : { tenMoi: tenDong(d, noi), ...(d.moTa ? { moTa: d.moTa } : {}), soTien: d.soTien },
  );
}
