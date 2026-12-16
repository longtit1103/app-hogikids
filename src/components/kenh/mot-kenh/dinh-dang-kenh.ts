/**
 * Định dạng chữ dùng chung của khối trang một kênh. Tiền LUÔN đi qua `formatVnd` (`@/lib/format`); ở đây chỉ có
 * tỉ lệ %, ngày và tên ngắn của kênh (khoảng ngày ở `src/lib/kenh/khoang-ngay-kenh.ts`). Thuần: không Next/React.
 */

const MINUS = "−";

/** "30,0%" — luôn 1 chữ số lẻ (cột tỉ lệ thẳng hàng như bản mẫu); không hữu hạn/null ⇒ "—". */
export function pt1(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n < 0 ? MINUS : ""}${Math.abs(n).toFixed(1).replace(".", ",")}%`;
}

/** "14,3" — 1 chữ số lẻ, dấu phẩy. */
export function le1(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n < 0 ? MINUS : ""}${Math.abs(n).toFixed(1).replace(".", ",")}`;
}

/** "−6%" / "40%" — làm tròn nguyên (chip "Ở kênh khác"). */
export function pt0(n: number): string {
  const r = Math.round(n);
  return `${r < 0 ? MINUS : ""}${Math.abs(r)}%`;
}

/** Số đếm có dấu chấm nghìn: 1.234. */
export function soDem(n: number): string {
  return n.toLocaleString("vi-VN");
}

const phan = (ngay: string): [string, string, string] => {
  const [y, m, d] = ngay.split("-");
  return [y, m, d];
};

/** "dd/MM" từ `yyyy-MM-dd`. */
export function ngayThang(ngay: string): string {
  const [, m, d] = phan(ngay);
  return `${d}/${m}`;
}

/** Tên ngắn của kênh cho chip: "TikTok Shop" → "TikTok", "Bán trực tiếp" → "Trực tiếp". */
export function tenNganKenh(ten: string): string {
  const bo = ten.replace(/^Bán\s+/i, "").replace(/\s+Shop$/i, "").trim();
  const ra = bo || ten;
  return ra.charAt(0).toUpperCase() + ra.slice(1);
}

/** Bước chia đẹp: nhỏ nhất trong 1 · 1,5 · 2 · 2,5 · 3 · 4 · 5 · 6 · 8 · 10 (×10^k) sao cho `n` bước phủ `max`. */
export function buocDep(max: number, n: number): number {
  if (!(max > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max / n)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p * n >= max) return m * p;
  return 10 * p;
}

/** Nhãn trục tiền rút gọn: 0 · "500 nghìn" · "12,0 tr". */
export function nhanTrucTien(v: number): string {
  if (v === 0) return "0";
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".", ",")} tr`;
  return `${Math.round(v / 1000).toLocaleString("vi-VN")} nghìn`;
}

/** Nhãn trục tiền cho màn hẹp (điện thoại): 0 · "500k" · "1,5tr" — ngắn để trục không chiếm vùng vẽ. */
export function nhanTrucTienGon(v: number): string {
  if (v === 0) return "0";
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".", ",").replace(/,0$/, "")}tr`;
  return `${Math.round(v / 1000).toLocaleString("vi-VN")}k`;
}
