/**
 * Chữ hiển thị của thẻ khoản vay + thẻ tín dụng (tab Vay & nợ). THUẦN: chỉ ghép chuỗi từ số đã tính sẵn ở
 * lib (`listKhoanVay`, `docTheKemTrangThai`) — không tự tính lãi/gốc/dư nợ. Ngày luôn qua `formatNgayVn`
 * (giờ VN), số ngày còn lại đếm theo ngày lịch VN.
 */
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { PhanPhaiTra } from "@/lib/no-phai-tra/ky-sao-ke";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { KyDuKien } from "@/lib/so-quy/lich-tra-no";
import type { KhoaTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

const MOT_NGAY_MS = 86_400_000;

/** Mốc 12:00 UTC của ngày lịch VN — hiệu hai mốc chia 24h ra đúng số ngày lịch, không lệch theo múi giờ máy. */
const mocNgayVn = (d: Date) => Date.parse(`${formatNgayVn(d, "yyyy-MM-dd")}T12:00:00Z`);

/** Số ngày lịch VN từ `homNay` tới `han` (âm = đã quá). */
export function conMayNgay(han: Date, homNay: Date): number {
  return Math.round((mocNgayVn(han) - mocNgayVn(homNay)) / MOT_NGAY_MS);
}

export const NHAN_LOAI_VAY: Record<KhoanVayRow["kind"], string> = {
  TERM: "Kỳ hạn",
  BULLET: "Trả gốc cuối kỳ",
  OVERDRAFT: "Thấu chi",
};

export const KHOA_HOI_LOAI_VAY: Record<KhoanVayRow["kind"], KhoaTuDien> = {
  TERM: "ky-han",
  BULLET: "tra-goc-cuoi-ky",
  OVERDRAFT: "thau-chi",
};

/** "lãi 11%/năm · ngày trả 15 hằng tháng" — khoản BULLET khai lãi CỐ ĐỊNH theo kỳ nên in số tiền, không in %. */
export function dongLaiVaNgayTra(loan: KhoanVayRow): string {
  const thauChi = loan.kind === "OVERDRAFT";
  let lai: string;
  if (loan.kind === "BULLET" && loan.laiCoDinhMoiKy !== null) lai = `lãi cố định ${formatVnd(loan.laiCoDinhMoiKy)}/kỳ`;
  else if (loan.annualRateBp) lai = `lãi ${(loan.annualRateBp / 100).toLocaleString("vi-VN")}%/năm`;
  else lai = "không lãi";
  if (thauChi) lai += " tính theo ngày";

  let ngay: string;
  if (loan.firstDueDate === null) ngay = thauChi ? "lãi thu khi tất toán" : "không có lịch";
  else {
    const dd = formatNgayVn(loan.firstDueDate, "dd");
    ngay = thauChi ? `thu lãi ngày ${dd} hằng tháng` : `ngày trả ${dd} hằng tháng`;
  }
  return `${lai} · ${ngay}`;
}

/** "Kỳ tới: …" từ kỳ dự kiến đầu tiên; null khi không còn kỳ nào (đã tất toán / không có lịch). */
export function dongKyToi(ky: KyDuKien | undefined, thauChi: boolean, homNay: Date): string | null {
  if (ky === undefined) return null;
  const nhan = thauChi ? "Kỳ lãi tới" : "Kỳ tới";
  const ngay = formatNgayVn(ky.denNgay, "dd/MM");
  if (ky.dangChoDuyet) {
    return `${nhan}: ${conMayNgay(ky.denNgay, homNay) === 0 ? "hôm nay" : ngay} (chờ duyệt)`;
  }
  if (ky.quaHan) return `${nhan}: ${ngay} (quá hạn — chưa ghi)`;
  // Tiền thật chuyển = `tongChuyen` của lịch (cùng số cột "Tiền thật chuyển" ở Lịch kỳ vay ngay dưới): đã trừ tiền
  // gửi ngân hàng cấn ở kỳ cuối, đã bỏ lãi nhập gốc. Có thể ÂM — ngân hàng trả ròng về.
  const soTien = ky.tongChuyen;
  if (soTien === 0 && ky.laiVaoGoc > 0) return `${nhan}: ${ngay} (lãi cộng vào dư nợ)`;
  if (soTien < 0) return `${nhan}: ${ngay} (ngân hàng trả về ${formatVnd(-soTien)})`;
  return `${nhan}: ${ngay} (${formatVnd(soTien)})`;
}

export type TrangThaiKyThe = {
  tone: "xanh" | "cam" | "do" | "xam";
  chu: string;
  /** Khi kỳ gồm hai phần (kỳ trước còn thiếu + kỳ mới): mỗi phần một dòng. */
  phanPhu: string[];
};

function nhanHan(p: PhanPhaiTra, homNay: Date): string {
  const dd = formatNgayVn(p.hanTra, "dd/MM");
  if (p.quaHan) return `quá hạn từ ${dd}`;
  if (p.denHanHomNay) return "đến hạn hôm nay";
  return `hạn ${dd} · còn ${conMayNgay(p.hanTra, homNay)} ngày`;
}

/**
 * Trạng thái kỳ sao kê gần nhất của một thẻ. Số phải trả là số NGÂN HÀNG in trên sao kê (`nghiaVuKy`), không
 * phải dư nợ ước tính — hai số lệch nhau khi có bill ghi sổ trễ.
 */
export function trangThaiKyThe(the: Pick<TheKemTrangThai, "phaiTra" | "kyGanNhat">, homNay: Date): TrangThaiKyThe {
  const p = the.phaiTra;
  if (p === null) return { tone: "xam", chu: "Chưa có kỳ sao kê", phanPhu: [] };
  if (p.nghiaVuKy === 0) {
    const ky = the.kyGanNhat === null ? "gần nhất" : formatNgayVn(the.kyGanNhat.ngayChot, "dd/MM");
    return { tone: "xanh", chu: `Đã trả đủ kỳ ${ky}`, phanPhu: [] };
  }
  const phan = [p.phanTruoc, p.phanMoi].filter((x): x is PhanPhaiTra => x !== null);
  const tone = phan.some((x) => x.quaHan) ? "do" : "cam";
  const dau = `Phải trả ${formatVnd(p.nghiaVuKy)}`;
  if (phan.length === 1) return { tone, chu: `${dau} · ${nhanHan(phan[0], homNay)}`, phanPhu: [] };
  return { tone, chu: dau, phanPhu: phan.map((x) => `${formatVnd(x.soTien)} · ${nhanHan(x, homNay)}`) };
}
