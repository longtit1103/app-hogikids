/**
 * Huy hiệu so kỳ trước của trang Tài chính (spec §6): mũi tên theo ĐỘ LỚN khoản, màu theo tốt/xấu.
 * Thuần — dùng chung thẻ số, bảng Lãi/Lỗ, Sổ chi phí.
 */
import { formatPercent } from "@/lib/format";
import { phanTramThayDoi } from "@/lib/trang-chu/so-sanh-ky";

/** `day`: con số đủ ("▲ 4.907%"), CHỈ có khi `chu` đã rút gọn thành "hơn 10 lần" — vẽ bằng `ChuHuyHieuSoKy`. */
export type HuyHieu = { chu: string; day?: string; tone: "tot" | "xau" | "trung" };

/** Từ mức này (%) trở lên con số không còn gợi được độ lớn (kỳ trước quá nhỏ) ⇒ hiện chữ thay số. */
const NGUONG_HON_10_LAN = 1000;

/** Chữ của huy hiệu so kỳ, dùng chung mọi kiểu mũi tên. `phanTram` không âm, đã làm tròn đúng như lúc in. */
export function chuMucDoi(muiTen: string, phanTram: number, chuSo: string): Pick<HuyHieu, "chu" | "day"> {
  const du = `${muiTen} ${chuSo}`;
  return phanTram >= NGUONG_HON_10_LAN ? { chu: `${muiTen} hơn 10 lần`, day: du } : { chu: du };
}

const KHONG_DOI: HuyHieu = { chu: "—", tone: "trung" };

/**
 * `tangLaTot`:
 * - `true` — số càng LỚN càng tốt (doanh thu, lợi nhuận): màu theo hướng đổi của chính con số (lỗ ít đi là tốt);
 * - `false` — khoản chi (thường lưu số âm): khoản PHÌNH RA là xấu, co lại là tốt;
 * - `null` — trung tính (nhóm giảm giá…): luôn màu xám.
 * Mũi tên + % theo độ lớn |khoản| khi hai kỳ cùng dấu; đổi dấu (lỗ ⇄ lãi) thì theo hướng đổi của con số
 * (`phanTramThayDoi`, chia |kỳ trước|). Kỳ trước 0 ⇒ "mới phát sinh" (tránh trùng nhãn "Mới" của tính năng mới).
 * % làm tròn tới đơn vị; làm tròn ra 0 ⇒ "—"; từ 1.000% ⇒ "hơn 10 lần" kèm số đủ ở `day`.
 */
export function huyHieuSoSanh(hienTai: number, kyTruoc: number, tangLaTot: boolean | null): HuyHieu {
  if (hienTai === kyTruoc) return KHONG_DOI;
  if (kyTruoc === 0) return { chu: "mới phát sinh", tone: "trung" };

  const cungDau = Math.sign(hienTai) === Math.sign(kyTruoc);
  const pct = cungDau
    ? ((Math.abs(hienTai) - Math.abs(kyTruoc)) / Math.abs(kyTruoc)) * 100
    : (phanTramThayDoi(hienTai, kyTruoc) ?? 0);
  const lamTron = Math.round(Math.abs(pct));
  if (lamTron === 0) return KHONG_DOI;

  const muiTen = pct > 0 ? "▲" : "▼";
  let tone: HuyHieu["tone"] = "trung";
  if (tangLaTot === true) tone = hienTai > kyTruoc ? "tot" : "xau";
  else if (tangLaTot === false) tone = Math.abs(hienTai) > Math.abs(kyTruoc) ? "xau" : "tot";
  return { ...chuMucDoi(muiTen, lamTron, formatPercent(lamTron)), tone };
}

/** "bằng 44,5% doanh thu"; doanh thu ≤ 0 (không có gốc để chia) ⇒ null. */
export function tiLeDoanhThu(soTien: number, doanhThu: number): string | null {
  if (!(doanhThu > 0)) return null;
  return `bằng ${formatPercent((soTien / doanhThu) * 100)} doanh thu`;
}
