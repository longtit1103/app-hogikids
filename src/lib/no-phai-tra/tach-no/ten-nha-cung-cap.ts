/** Tên nơi nợ: chuẩn hoá để so trùng và để dò tên trong ghi chú phiếu. Thuần, dùng chung client + server. */

export const TEN_NOI_TOI_DA = 60;

/** Bỏ dấu, chữ thường, gọn khoảng trắng — khoá duy nhất `NhaCungCap.tenChuan`. */
export function chuanHoaTen(ten: string): string {
  return ten
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type NhaCungCapGon = { id: string; ten: string; moTa: string };
