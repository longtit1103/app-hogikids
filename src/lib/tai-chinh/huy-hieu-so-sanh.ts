/**
 * Huy hiệu so kỳ trước của trang Tài chính (spec §6): mũi tên theo ĐỘ LỚN khoản, màu theo tốt/xấu.
 * Thuần — dùng chung thẻ số, bảng Lãi/Lỗ, Sổ chi phí.
 */
import { formatPercent } from "@/lib/format";
import { phanTramThayDoi } from "@/lib/trang-chu/so-sanh-ky";

export type HuyHieu = { chu: string; tone: "tot" | "xau" | "trung" };

const KHONG_DOI: HuyHieu = { chu: "—", tone: "trung" };

/**
 * `tangLaTot`:
 * - `true` — số càng LỚN càng tốt (doanh thu, lợi nhuận): màu theo hướng đổi của chính con số (lỗ ít đi là tốt);
 * - `false` — khoản chi (thường lưu số âm): khoản PHÌNH RA là xấu, co lại là tốt;
 * - `null` — trung tính (nhóm giảm giá…): luôn màu xám.
 * Mũi tên + % theo độ lớn |khoản| khi hai kỳ cùng dấu; đổi dấu (lỗ ⇄ lãi) thì theo hướng đổi của con số
 * (`phanTramThayDoi`, chia |kỳ trước|). Kỳ trước 0 ⇒ "mới phát sinh" (tránh trùng nhãn "Mới" của tính năng mới).
 * % làm tròn tới đơn vị; làm tròn ra 0 ⇒ "—".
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
  return { chu: `${muiTen} ${lamTron}%`, tone };
}

/** "bằng 44,5% doanh thu"; doanh thu ≤ 0 (không có gốc để chia) ⇒ null. */
export function tiLeDoanhThu(soTien: number, doanhThu: number): string | null {
  if (!(doanhThu > 0)) return null;
  return `bằng ${formatPercent((soTien / doanhThu) * 100)} doanh thu`;
}
