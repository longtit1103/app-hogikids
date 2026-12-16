/**
 * Chữ khoảng ngày của dòng kỳ + biểu đồ trang Kênh (cả `/kenh` lẫn `/kenh/:id` — MỘT cách viết). Đầu vào là chuỗi
 * `yyyy-MM-dd` giờ VN (`serializeDateRange`) — cắt chuỗi, không qua `Date`/múi giờ. Thuần.
 */

const phan = (iso: string) => ({ n: iso.slice(8, 10), t: iso.slice(5, 7), nam: iso.slice(0, 4) });

/** "01/12 – 16/12/2026" · "16/12/2026" (một ngày) · "20/12/2025 – 05/01/2026" (khác năm) — máy tính. */
export function khoangNgayDai(tu: string, den: string): string {
  const a = phan(tu);
  const b = phan(den);
  if (tu === den) return `${b.n}/${b.t}/${b.nam}`;
  return `${a.n}/${a.t}${a.nam === b.nam ? "" : `/${a.nam}`} – ${b.n}/${b.t}/${b.nam}`;
}

/** "1–16/12" · "30/11–16/12" · "16/12" — điện thoại và câu "?" so cùng kỳ. */
export function khoangNgayGon(tu: string, den: string): string {
  const a = phan(tu);
  const b = phan(den);
  if (tu === den) return `${+b.n}/${+b.t}`;
  if (a.t === b.t && a.nam === b.nam) return `${+a.n}–${+b.n}/${+b.t}`;
  return `${+a.n}/${+a.t}–${+b.n}/${+b.t}`;
}
