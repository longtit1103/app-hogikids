/**
 * Số tóm tắt ở đầu tab Vay & nợ + hai phép đọc nhỏ của thẻ khoản vay. THUẦN: không DB, không React. Không
 * tự tính lại lãi/gốc — kỳ chờ lấy từ `KhoanVayRow.kyCho`, kỳ dự kiến lấy từ `duKienNKy` (nguồn duy nhất của
 * lịch trả nợ), dư nợ lấy từ số `duNo` server đã tính. "Nợ cần trả" là số của `tinhSauKhiTraHetNo` (không
 * cộng lại), nên không bao giờ lệch ô "Sau khi trả hết nợ" của tab Tiền & quỹ.
 */
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import { duKienNKy, type KyDuKien } from "@/lib/so-quy/lich-tra-no";
import { tienKyChoDuyet } from "@/lib/so-quy/tien-ky-cho-duyet";

import type { DuLieuVayNo } from "./kieu-du-lieu-tai-chinh";

/** Số kỳ trong `<details>` "Lịch 6 kỳ tới" của thẻ khoản vay. */
export const SO_KY_LICH_VAY = 6;

export type TomTatVayNo = {
  /** `noThe + noPhieu + noThauChi`; chưa bật theo dõi nợ (không có `sauTraNo`) ⇒ null ("—"). */
  noCanTra: number | null;
  /** Σ dư nợ (> 0) khoản vay theo lịch (không phải thấu chi) chưa tất toán. */
  vayTheoLich: number;
  soKhoanVayTheoLich: number;
  /** Số tiền đang gửi lấy từ dòng tiền (`tongDangGui.tong`), KHÔNG cộng `principal` khai trên sổ. */
  tietKiemDangGui: number;
  toiHanGanNhat: null | {
    ngay: Date;
    ten: string;
    nganHang: string | null;
    soTien: number;
    quaHanHoacHomNay: boolean;
  };
};

const duong = (n: number) => (n > 0 ? n : 0);
const khoaNgay = (d: Date) => formatNgayVn(d, "yyyy-MM-dd");

/** N kỳ sắp tới của một khoản — bọc `duKienNKy` để mọi nơi gọi cùng một bộ tham số (không dựng bản sao thứ hai). */
export function kyDuKienCuaKhoan(loan: KhoanVayRow, homNay: Date, soKy: number): KyDuKien[] {
  return duKienNKy({
    lich: loan,
    traGoc: loan.traGoc,
    lastDueHandled: loan.lastDueHandled,
    homNay,
    soKy,
    duNoHienTai: loan.duNo,
    tienGuiDangGiu: loan.tienGuiDangGiu,
    closedAt: loan.closedAt,
  });
}

/**
 * Tiền thật phải chuyển của kỳ chờ — CÙNG phép của thẻ duyệt kỳ (`tienKyChoDuyet`: gốc kẹp dư nợ, trừ tiền gửi
 * ngân hàng cấn ở kỳ cuối, lãi nhập gốc không trừ tài khoản). Không tự cộng `lãi + gốc + tiền gửi`.
 */
function tongKyCho(loan: KhoanVayRow & { kyCho: NonNullable<KhoanVayRow["kyCho"]> }): number {
  return tienKyChoDuyet(loan).tongChuyen;
}

/**
 * Khoản tới hạn gần nhất: kỳ CHỜ duyệt sớm nhất; không có kỳ chờ thì kỳ dự kiến kế tiếp sớm nhất của khoản
 * chưa tất toán. Thấu chi bỏ (không có lịch trả gốc; lãi theo ngày chưa chốt nên không phải con số cố định).
 */
function toiHanGanNhat(loans: readonly KhoanVayRow[], homNay: Date): TomTatVayNo["toiHanGanNhat"] {
  const dangMo = loans.filter((l) => l.closedAt === null && l.kind !== "OVERDRAFT");
  const homNayKhoa = khoaNgay(homNay);
  const dung = (l: KhoanVayRow, ngay: Date, soTien: number) => ({
    ngay,
    ten: l.name,
    nganHang: l.lender.trim() === "" ? null : l.lender,
    soTien,
    quaHanHoacHomNay: khoaNgay(ngay) <= homNayKhoa,
  });

  let tot: NonNullable<TomTatVayNo["toiHanGanNhat"]> | null = null;
  for (const l of dangMo) {
    if (l.kyCho === null) continue;
    const ung = dung(l, l.kyCho.denNgay, tongKyCho({ ...l, kyCho: l.kyCho }));
    if (tot === null || ung.ngay < tot.ngay) tot = ung;
  }
  if (tot !== null) return tot;

  for (const l of dangMo) {
    const k = kyDuKienCuaKhoan(l, homNay, 1)[0];
    if (k === undefined) continue;
    const ung = dung(l, k.denNgay, k.tongChuyen);
    if (tot === null || ung.ngay < tot.ngay) tot = ung;
  }
  return tot;
}

export function tomTatVayNo(
  du: Pick<DuLieuVayNo, "loans" | "sauTraNo" | "tongDangGui">,
  homNay: Date,
): TomTatVayNo {
  const theoLich = du.loans.filter((l) => l.closedAt === null && l.kind !== "OVERDRAFT" && l.duNo > 0);
  const s = du.sauTraNo;
  return {
    noCanTra: s === null ? null : duong(s.noThe) + duong(s.noPhieu) + duong(s.noThauChi),
    vayTheoLich: theoLich.reduce((tong, l) => tong + l.duNo, 0),
    soKhoanVayTheoLich: theoLich.length,
    tietKiemDangGui: du.tongDangGui.tong,
    toiHanGanNhat: toiHanGanNhat(du.loans, homNay),
  };
}

/**
 * Tiến độ "đã trả x/y kỳ": x = số kỳ từ `firstDueDate` tới `lastDueHandled` (đếm theo THÁNG lịch VN, gồm cả hai
 * đầu; chưa kỳ nào ⇒ 0), y = `termMonths`. Thấu chi / khoản không có lịch kỳ hạn ⇒ null (ẩn thanh tiến độ).
 * Kỳ "không thu" cũng đóng dấu `lastDueHandled` nên tính là đã xử lý.
 */
export function tienDoKyVay(
  loan: Pick<KhoanVayRow, "firstDueDate" | "lastDueHandled" | "termMonths" | "kind">,
): { daTra: number; tong: number } | null {
  if (loan.kind === "OVERDRAFT" || loan.termMonths === null || loan.firstDueDate === null) return null;
  const tong = loan.termMonths;
  if (loan.lastDueHandled === null) return { daTra: 0, tong };
  const [n1, t1] = formatNgayVn(loan.firstDueDate, "yyyy-MM").split("-").map(Number);
  const [n2, t2] = formatNgayVn(loan.lastDueHandled, "yyyy-MM").split("-").map(Number);
  const soKy = (n2 - n1) * 12 + (t2 - t1) + 1;
  return { daTra: Math.min(tong, Math.max(0, soKy)), tong };
}
