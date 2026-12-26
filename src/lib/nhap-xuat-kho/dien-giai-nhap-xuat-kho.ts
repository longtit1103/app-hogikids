/** Chữ dựng từ số của trang Nhập – xuất kho: số có dấu, tên ngày, dòng phụ của ba thẻ, gom dòng theo ngày. Hàm THUẦN. */
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatSoDem } from "@/lib/format";

import type { DongNhapXuatKho, TongTheoLoai } from "./doc-nhap-xuat-kho";
import { TEN_LOAI_BIEN_DONG_KHO } from "./loai-bien-dong-kho";

/** Câu của hai dấu "?" (thẻ Chênh lệch và cột tồn). */
export const CAU_CON_BAN_DUOC =
  "Số cái còn bán được: có đơn là trừ ngay, đơn huỷ hoặc hoàn về kho thì cộng lại. Vì vậy có thể khác số đếm trên kệ khi hàng của đơn chưa rời kho.";
export const CAU_CHENH_LECH = `Hàng vào trừ hàng ra của những lần đang xem.\n${CAU_CON_BAN_DUOC}`;

/** "+5" / "−4" (dấu trừ U+2212, cùng kiểu với tiền) / "0". */
export function soCoDau(n: number): string {
  return n > 0 ? `+${formatSoDem(n)}` : n < 0 ? `−${formatSoDem(-n)}` : "0";
}

/** Tồn: số dương để trơn, số âm (bán quá tồn) dùng cùng dấu trừ với cột Vào / ra. */
export function soTon(n: number): string {
  return n < 0 ? soCoDau(n) : formatSoDem(n);
}

const THU = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"] as const;

/** `ngay` = "yyyy-MM-dd" theo giờ VN. "Hôm nay 26/12", "Thứ Ba 22/12"; khác năm hiện tại thì kèm năm. */
export function tenNgay(ngay: string, now: Date): string {
  const [nam, thang, d] = ngay.split("-");
  const ngayThang = nam === formatNgayVn(now, "yyyy-MM-dd").slice(0, 4) ? `${d}/${thang}` : `${d}/${thang}/${nam}`;
  const goc = Date.parse(`${ngay}T00:00:00Z`);
  const cach = Math.round((Date.parse(`${formatNgayVn(now, "yyyy-MM-dd")}T00:00:00Z`) - goc) / 86_400_000);
  const ten = cach === 0 ? "Hôm nay" : cach === 1 ? "Hôm qua" : THU[new Date(goc).getUTCDay()];
  return `${ten} ${ngayThang}`;
}

/** Dòng phụ của thẻ Hàng vào / Hàng ra: phần lớn do việc gì. */
export function lyDoChinh(theoLoai: readonly TongTheoLoai[], chieu: "vao" | "ra"): string {
  const co = theoLoai.filter((t) => t[chieu] > 0).sort((a, b) => b[chieu] - a[chieu]);
  if (co.length === 0) return chieu === "vao" ? "không có lần nào vào" : "không có lần nào ra";
  const ten = TEN_LOAI_BIEN_DONG_KHO[co[0].loai];
  if (co.length === 1) return `đều do ${ten}`;
  const tong = co.reduce((s, t) => s + t[chieu], 0);
  // Không quá nửa thì không được nói "phần lớn".
  return `${co[0][chieu] * 2 > tong ? "phần lớn do" : "nhiều nhất do"} ${ten}`;
}

export type NhomNgay = { ngay: string; vao: number; ra: number; dong: DongNhapXuatKho[] };

/** Gom các dòng LIỀN NHAU cùng ngày. Tổng lấy từ server (cả ngày), không cộng từ các dòng của trang đang xem. */
export function gomTheoNgay(dong: readonly DongNhapXuatKho[]): NhomNgay[] {
  const ra: NhomNgay[] = [];
  for (const d of dong) {
    const cuoi = ra.at(-1);
    if (cuoi?.ngay === d.ngay) cuoi.dong.push(d);
    else ra.push({ ngay: d.ngay, vao: d.ngayVao, ra: d.ngayRa, dong: [d] });
  }
  return ra;
}
