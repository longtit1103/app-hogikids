/**
 * Dựng ngày giờ VN (+07:00) theo tháng TƯƠNG ĐỐI so với `now` — mọi dòng của bản xem thử đi qua đây để
 * không trộn UTC/naive (bất biến múi giờ của app).
 */
import type { NgayTuongDoi } from "./bo-so-xem-thu";

const hai = (n: number) => String(n).padStart(2, "0");

/** Năm + tháng (1–12) theo lịch VN của `now`. */
function thangVn(now: Date): { nam: number; thang: number } {
  const vn = new Date(now.getTime() + 7 * 3600 * 1000);
  return { nam: vn.getUTCFullYear(), thang: vn.getUTCMonth() + 1 };
}

/** Năm + tháng sau khi lệch `lech` tháng. */
export function thangLech(now: Date, lech: number): { nam: number; thang: number } {
  const { nam, thang } = thangVn(now);
  const tong = nam * 12 + (thang - 1) + lech;
  return { nam: Math.floor(tong / 12), thang: (tong % 12) + 1 };
}

/** Số ngày của tháng (1–12). */
export function soNgayTrongThang(nam: number, thang: number): number {
  return new Date(Date.UTC(nam, thang, 0)).getUTCDate();
}

/** Ngày `ngay` (kẹp về cuối tháng) của tháng lệch `lech`, lúc `gio:phut` giờ VN. */
export function ngayVn(now: Date, d: NgayTuongDoi, gio = 0, phut = 0): Date {
  const { nam, thang } = thangLech(now, d.lech);
  const ngay = Math.min(d.ngay, soNgayTrongThang(nam, thang));
  return new Date(`${nam}-${hai(thang)}-${hai(ngay)}T${hai(gio)}:${hai(phut)}:00+07:00`);
}

/** "yyyy-MM-dd" của ngày tương đối — khoá `Setting`/`refId`. */
export function isoNgay(now: Date, d: NgayTuongDoi): string {
  const { nam, thang } = thangLech(now, d.lech);
  return `${nam}-${hai(thang)}-${hai(Math.min(d.ngay, soNgayTrongThang(nam, thang)))}`;
}

/** "yyyy-MM" của tháng lệch — khoá `recurringMonth`. */
export function khoaThang(now: Date, lech: number): string {
  const { nam, thang } = thangLech(now, lech);
  return `${nam}-${hai(thang)}`;
}

/** "dd/MM" cho câu mô tả. */
export function nhanNgay(now: Date, d: NgayTuongDoi): string {
  const { thang, nam } = thangLech(now, d.lech);
  return `${hai(Math.min(d.ngay, soNgayTrongThang(nam, thang)))}/${hai(thang)}`;
}

/** So hai ngày tương đối (âm ⇒ a trước b). */
export function soSanhNgay(a: NgayTuongDoi, b: NgayTuongDoi): number {
  return a.lech !== b.lech ? a.lech - b.lech : a.ngay - b.ngay;
}

/** Làm tròn về nghìn đồng. */
export const lamTronNghin = (x: number) => Math.round(x / 1000) * 1000;

/**
 * Chia `tong` thành `n` phần theo trọng số tất định (không ngẫu nhiên — chạy lại ra y hệt), mỗi phần tròn
 * nghìn trừ phần cuối nhận số dư để Σ đúng từng đồng.
 */
export function chiaTheoTrongSo(tong: number, n: number, hat = 1): number[] {
  if (n <= 0) return [];
  const w = Array.from({ length: n }, (_, i) => 0.7 + (((i + 1) * 37 * hat) % 61) / 100);
  const sw = w.reduce((s, x) => s + x, 0);
  const phan = w.map((x) => lamTronNghin((tong * x) / sw));
  phan[n - 1] = tong - phan.slice(0, n - 1).reduce((s, x) => s + x, 0);
  return phan;
}
