import { startOfMonth, subMonths } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";
import {
  CAU_NO_THE_TIN_DUNG,
  CAU_TRUC_RONG,
  cauChenhLech,
  tinhChenhLechChot,
  type BanChot,
  type CauChenhLech,
  type KhoanCauTruc,
} from "@/lib/so-quy/chenh-lech-chot";
import type { SoQuyThang } from "@/lib/so-quy/cong-thuc-so-quy";
import {
  CAU_VI_ADS_TRA_TRUOC,
  NGU_CANH_CHOT_CU,
  type NguCanhChot,
} from "@/lib/so-quy/ngu-canh-chot-no-phai-tra";

export { CAU_VI_ADS_TRA_TRUOC, NGU_CANH_CHOT_CU, type NguCanhChot };
export {
  CAU_NO_THE_TIN_DUNG,
  CAU_TRUC_RONG,
  cauChenhLech,
  tinhChenhLechChot,
  type BanChot,
  type CauChenhLech,
  type KhoanCauTruc,
};

/**
 * Đối chiếu số dư THẬT cuối tháng (chủ shop chốt tay) với số CUỐI KỲ của sổ quỹ.
 *
 * Sổ quỹ là tổng luỹ kế của 6 nguồn, KHÔNG có phép so nào với tiền thật — một dòng ghi sai từ tháng 5
 * làm quỹ lệch mãi tới tháng 12 mà không thứ gì đỏ. Bản chốt là hàng rào DUY NHẤT bắt lớp lỗi đó.
 *
 * Trục dòng tiền thuần: KHÔNG chạm Lãi/Lỗ (lưới `khong-ro-ri-vao-pnl.test.ts`), KHÔNG sửa công thức
 * sổ quỹ (`cong-thuc-so-quy.ts`) — module này chỉ ĐỌC `cuoiKy` đã tính rồi trừ.
 *
 * THẤU CHI KHÔNG phải khoản lệch: thấu chi của shop là khoản vay GIẢI NGÂN vào tài khoản thanh toán —
 * tiền thật trên tài khoản đã gồm tiền vay, quỹ cũng đã gồm `LOAN_IN` của nó ⇒ so thẳng `bank + tiền
 * mặt` với `cuoiKy`. Dư nợ thấu chi theo dõi ở khoản vay; cộng nó vào chênh lệch là thừa đúng bằng dư nợ.
 * Cùng hợp đồng với bước đối chiếu lúc bật nợ phải trả (`tinh-chenh-lech-tai-m.ts`).
 *
 * KHOẢN CẤU TRÚC làm tiền thật lệch sổ mà KHÔNG phải sai sổ — bỏ qua là hàng rào tự sinh chênh lệch
 * giả rồi chỉ chủ shop sửa sổ ngược chiều:
 *  - TIỀN ĐANG GỬI (sổ tiết kiệm sinh lãi `SAVINGS_OUT` + tiền gửi bắt buộc `DEPOSIT_OUT`): đã TRỪ khỏi
 *    quỹ nhưng vẫn hiện trong app ngân hàng. Không biết chủ shop có cộng nhầm hay không ⇒ chỉ dặn
 *    trước ở form, và khi chênh lệch ĐÚNG BẰNG số đang gửi thì nói thẳng "bạn cộng nhầm rồi".
 *  - DƯ NỢ THẤU CHI: ngược chiều — trừ nhầm nó khỏi số dư ngân hàng làm chênh rơi đúng −dư nợ (±1.000đ) ⇒ nhắc
 *    gõ số dư THẬT (`canh-bao-tru-nham-thau-chi.ts`).
 */

/** Dòng đã đọc từ DB (hoặc null) — chỉ các trường thẻ cần, để hàm ghép không phụ thuộc kiểu Prisma. */
export type DongChot = BanChot & { thang: Date; note: string; updatedAt: Date };

/** Từ danh sách khoản vay + Σ sổ tiết kiệm đang gửi — cùng phép lọc với footnote của thẻ Quỹ. */
export function tinhKhoanCauTruc(
  loans: { kind: string; closedAt: Date | null; duNo: number; tienGuiDangGiu: number }[],
  tietKiemDangGui: number
): KhoanCauTruc {
  const conHieuLuc = loans.filter((l) => l.closedAt === null);
  return {
    duNoThauChi: conHieuLuc.filter((l) => l.kind === "OVERDRAFT").reduce((s, l) => s + l.duNo, 0),
    tienDangGui: conHieuLuc.reduce((s, l) => s + l.tienGuiDangGiu, 0) + tietKiemDangGui,
  };
}

/** Khoá của bản chốt: ngày ĐẦU tháng 00:00 giờ VN. Mọi ngày trong tháng về cùng một mốc. */
export function thangChot(d: Date): Date {
  return startOfMonth(d);
}

/** Vì sao thẻ không có gì để so — nói rõ thay vì im. */
export type KhaDungChot = "ok" | "chua_mo_so" | "truoc_mo_so";

export type DoiChieuSoDuChot = {
  thang: Date;
  khaDung: KhaDungChot;
  /** Bản chốt của tháng đang xem; null = chưa chốt (hoặc không khả dụng). */
  chot: DongChot | null;
  /** Số cuối kỳ sổ quỹ của tháng — lấy NGUYÊN từ `tinhSoQuyThang`, không tính lại. */
  cuoiKy: number;
  /** Quỹ tới hôm nay — để thẻ nói "cuối kỳ là số dự kiến" CHỈ khi hai số thật sự khác nhau. */
  quyHomNay: number;
  cauTruc: KhoanCauTruc;
  soChot: number | null;
  chenhLech: number | null;
  /** Tháng liền trước đã tới lúc chốt mà chưa có bản chốt — null nếu đã chốt hoặc chưa tới lúc. */
  thangTruocChuaChot: Date | null;
};

export async function docSoDuChot(thang: Date): Promise<DongChot | null> {
  return prisma.soDuChotThang.findUnique({ where: { thang: thangChot(thang) } });
}

/**
 * Ghép bản chốt (đã đọc, hoặc null) với `soQuy` đã tính cho CÙNG tháng — THUẦN, không chạm DB.
 * Tách riêng để `tai-chinh/page.tsx` đọc `docSoDuChot` trong CÙNG `Promise.all` với các nguồn khác
 * rồi ghép sau. `range` của tab Dòng tiền luôn là một tháng dương lịch trọn nên tháng = `thangChot(range.from)`.
 *
 * Caller tự fetch nên hợp đồng "dòng đúng tháng" được KIỂM chứ không chỉ ghi ở comment: ghép nhầm
 * dòng của tháng khác là thẻ in chênh lệch của một thế giới khác mà trông vẫn hợp lý.
 */
export function ghepDoiChieuSoDuChot(
  range: DateRange,
  soQuy: SoQuyThang,
  dong: { thangNay: DongChot | null; thangTruoc: DongChot | null },
  cauTruc: KhoanCauTruc = CAU_TRUC_RONG
): DoiChieuSoDuChot {
  const thang = thangChot(range.from);
  const thangTruoc = subMonths(thang, 1);
  for (const [ten, row, mong] of [
    ["thangNay", dong.thangNay, thang],
    ["thangTruoc", dong.thangTruoc, thangTruoc],
  ] as const) {
    if (row !== null && row.thang.getTime() !== mong.getTime()) {
      throw new Error(`ghepDoiChieuSoDuChot: dòng ${ten} thuộc tháng khác tháng đang ghép`);
    }
  }

  const khong = {
    thang,
    chot: null,
    cuoiKy: soQuy.cuoiKy,
    quyHomNay: soQuy.quyHomNay,
    cauTruc,
    soChot: null,
    chenhLech: null,
    thangTruocChuaChot: null,
  } as const;
  if (soQuy.d0 === null) return { ...khong, khaDung: "chua_mo_so" };
  if (soQuy.truocMoSo) return { ...khong, khaDung: "truoc_mo_so" };

  // Tháng trước "tới lúc chốt" khi nó không nằm trước tháng mở sổ. (Không kiểm "chưa hết tháng": đã
  // là tháng liền trước tháng đang xem thì chắc chắn đã qua ít nhất một ngày cuối tháng.)
  const thangTruocChuaChot =
    dong.thangTruoc === null && thangTruoc.getTime() >= thangChot(soQuy.d0).getTime() ? thangTruoc : null;

  if (dong.thangNay === null) return { ...khong, khaDung: "ok", thangTruocChuaChot };
  const { soChot, chenhLech } = tinhChenhLechChot(dong.thangNay, soQuy.cuoiKy);
  return {
    ...khong,
    khaDung: "ok",
    chot: dong.thangNay,
    soChot,
    chenhLech,
    thangTruocChuaChot,
  };
}

/** Đọc + ghép trong một lời gọi — cho nơi không có sẵn `Promise.all` để gom (test, script). */
export async function doiChieuSoDuChot(
  range: DateRange,
  soQuy: SoQuyThang,
  cauTruc: KhoanCauTruc = CAU_TRUC_RONG
): Promise<DoiChieuSoDuChot> {
  const thang = thangChot(range.from);
  const [thangNay, thangTruoc] = await Promise.all([docSoDuChot(thang), docSoDuChot(subMonths(thang, 1))]);
  return ghepDoiChieuSoDuChot(range, soQuy, { thangNay, thangTruoc }, cauTruc);
}
