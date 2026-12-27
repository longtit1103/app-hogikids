/**
 * Khung thời gian của biểu đồ "Đơn theo ngày/tuần/tháng" ở trang Đơn hàng. Hàm THUẦN, làm việc trên chuỗi ngày lịch
 * `yyyy-MM-dd` giờ VN (không qua `Date` giờ máy) nên chạy giống nhau ở server lẫn trình duyệt.
 */

export type DonViCot = "ngay" | "tuan" | "thang";
export type NhomDon = "hopLe" | "hoan" | "huy";
export type SoDonTheoNhom = Record<NhomDon, number>;

/** Một cột: `tu`–`den` là khoảng ngày THẬT cột phủ (tuần/tháng ở hai đầu kỳ bị cắt theo kỳ và theo hôm nay). */
export type CotDon = SoDonTheoNhom & { tu: string; den: string };
export type BieuDoDonHang = { donVi: DonViCot; cot: CotDon[] };

/** Kỳ đang xem dạng ngày lịch; `null` = tất cả thời gian. */
export type KyNgay = { tu: string; den: string } | null;

const NGAY_MS = 86_400_000;
const NGAY_TOI_DA_COT_NGAY = 31;
const NGAY_TOI_DA_COT_TUAN = 184;

const sangSo = (ngay: string): number => {
  const [y, m, d] = ngay.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / NGAY_MS;
};
const sangChuoi = (so: number): string => new Date(so * NGAY_MS).toISOString().slice(0, 10);
const nhoHon = (a: string, b: string) => (a < b ? a : b);
const lonHon = (a: string, b: string) => (a > b ? a : b);

/** Kỳ ≤ 31 ngày: theo ngày; ≤ 184 ngày: theo tuần; dài hơn hoặc tất cả thời gian: theo tháng. */
export function donViCuaKy(ky: KyNgay): DonViCot {
  if (!ky) return "thang";
  const soNgay = sangSo(ky.den) - sangSo(ky.tu) + 1;
  if (soNgay <= NGAY_TOI_DA_COT_NGAY) return "ngay";
  return soNgay <= NGAY_TOI_DA_COT_TUAN ? "tuan" : "thang";
}

/** Ngày đầu của cột chứa `ngay` — cùng luật `date_trunc('day'|'week'|'month')` của Postgres (tuần bắt đầu thứ Hai). */
export function dauCot(ngay: string, donVi: DonViCot): string {
  if (donVi === "ngay") return ngay;
  if (donVi === "thang") return `${ngay.slice(0, 7)}-01`;
  const so = sangSo(ngay);
  const cachThuHai = (new Date(so * NGAY_MS).getUTCDay() + 6) % 7;
  return sangChuoi(so - cachThuHai);
}

function dauCotKe(dau: string, donVi: DonViCot): string {
  if (donVi === "thang") {
    const [y, m] = dau.split("-").map(Number);
    return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  }
  return sangChuoi(sangSo(dau) + (donVi === "tuan" ? 7 : 1));
}

/**
 * Lấp đủ cột (cột không đơn = 0) cho số đếm đã gộp ở database. `dem` khoá theo ngày đầu cột.
 *
 * Kỳ đang chạy dừng ở `homNay`, trừ khi có đơn mang ngày sau hôm nay (đồng hồ nguồn lệch): khi đó vẽ tới cột cuối có
 * đơn — không cột nào có đơn bị bỏ, nên tổng các cột luôn bằng số đếm ở tab trạng thái.
 */
export function dungCotDon(
  ky: KyNgay,
  donVi: DonViCot,
  dem: ReadonlyMap<string, SoDonTheoNhom>,
  homNay: string,
): CotDon[] {
  const coDon = [...dem.keys()].sort();
  const cuoiCoDon = coDon.at(-1);
  const tu = ky ? ky.tu : coDon[0];
  if (tu === undefined) return [];

  let den = homNay;
  if (cuoiCoDon !== undefined && cuoiCoDon > dauCot(homNay, donVi)) den = sangChuoi(sangSo(dauCotKe(cuoiCoDon, donVi)) - 1);
  if (ky) den = nhoHon(den, ky.den);

  const cot: CotDon[] = [];
  for (let dau = dauCot(tu, donVi); dau <= den; dau = dauCotKe(dau, donVi)) {
    const so = dem.get(dau);
    cot.push({
      tu: lonHon(dau, tu),
      den: nhoHon(sangChuoi(sangSo(dauCotKe(dau, donVi)) - 1), den),
      hopLe: so?.hopLe ?? 0,
      hoan: so?.hoan ?? 0,
      huy: so?.huy ?? 0,
    });
  }
  return cot;
}

export function tongCacCot(cot: readonly SoDonTheoNhom[]): SoDonTheoNhom {
  const tong: SoDonTheoNhom = { hopLe: 0, hoan: 0, huy: 0 };
  for (const c of cot) {
    tong.hopLe += c.hopLe;
    tong.hoan += c.hoan;
    tong.huy += c.huy;
  }
  return tong;
}

const ngayThang = (ngay: string) => `${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;

/** Nhãn dưới trục: "05/12" (ngày, hoặc ngày đầu tuần) · "12/2026" (tháng). */
export function nhanTrucCot(c: Pick<CotDon, "tu">, donVi: DonViCot): string {
  return donVi === "thang" ? `${c.tu.slice(5, 7)}/${c.tu.slice(0, 4)}` : ngayThang(c.tu);
}

/** Tên đầy đủ của cột (ô hiện khi rê chuột/chạm, bảng cho trình đọc màn hình) — cột bị cắt ghi đúng khoảng ngày. */
export function nhanCot(c: Pick<CotDon, "tu" | "den">, donVi: DonViCot): string {
  const nam = c.den.slice(0, 4);
  if (donVi === "ngay") return `${ngayThang(c.tu)}/${nam}`;
  const khoang = c.tu === c.den ? ngayThang(c.tu) : `${ngayThang(c.tu)} – ${ngayThang(c.den)}`;
  if (donVi === "tuan") return `${khoang}/${nam}`;
  const tronThang = c.tu.endsWith("-01") && sangChuoi(sangSo(c.den) + 1).endsWith("-01");
  return tronThang ? `Tháng ${nhanTrucCot(c, donVi)}` : `Tháng ${nhanTrucCot(c, donVi)} (${khoang})`;
}
