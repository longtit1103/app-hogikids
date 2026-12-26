import { startOfMonth, subMonths } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import { computeMonthlyTrend } from "@/lib/reports/monthly-trend";
import { calcPnl } from "@/lib/reports/pnl";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import type { DiemChuoiLaiLo, DuLieuTongQuan } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { khoangThangChua, kyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";

/**
 * Loader CHỈ P&L của trang Tài chính (nằm trong `FILE_CAM` của lưới `khong-ro-ri-vao-pnl`): thẻ Lợi nhuận ròng của
 * Tổng quan + chuỗi tháng cho sparkline / biểu đồ 12 tháng. Phần quỹ của Tổng quan ở `doc-quy-tong-quan.ts` — file
 * này KHÔNG BAO GIỜ được import sổ quỹ / dòng tiền / nợ phải trả.
 *
 * Số giữ y hôm nay: kỳ = TRỌN tháng chứa `range.to` (gồm khoản đã ghi trước), so `kySoSanh`; chuỗi = đúng
 * `computeMonthlyTrend` của Báo cáo › Xu hướng (không hàm chuỗi thứ hai). Người gọi chịu cổng quyền `xemLaiLo`.
 */

/**
 * Chuỗi `soThang` tháng gần nhất (kết thúc ở THÁNG HIỆN TẠI), nhánh có quyền giá vốn. Sinh chi phí định kỳ cho
 * đủ các tháng TRƯỚC khi tính — y `bao-cao/page.tsx` (thiếu là lợi nhuận tháng cũ cao ảo).
 */
export async function docChuoiLaiLo(soThang: 6 | 12): Promise<DiemChuoiLaiLo[]> {
  const now = new Date();
  await ensureRecurringExpensesForMonths(Array.from({ length: soThang }, (_, i) => startOfMonth(subMonths(now, i))));
  const trend = await computeMonthlyTrend(soThang, { coQuyenGiaVon: true });
  if (!trend.coQuyenGiaVon) throw new Error("computeMonthlyTrend trả nhánh che giá vốn dù đã xin nhánh đầy đủ");
  return trend.rows;
}

/** Thẻ Lợi nhuận ròng (Tổng quan): hai `calcPnl` (kỳ + kỳ so) + sparkline 6 tháng stream riêng. */
export async function docLaiLoTongQuan(range: DateRange, now: Date): Promise<NonNullable<DuLieuTongQuan["laiLo"]>> {
  const ky = kyLaiLo(khoangThangChua(range), now);
  await ensureRecurringExpensesForMonths([ky.tinh.from, ky.soSanh.from]);
  const chuoi6 = boLoiChoSuspense(docChuoiLaiLo(6), [], "chuỗi Lãi/Lỗ 6 tháng");
  const [b, bSoSanh] = await Promise.all([calcPnl(ky.tinh), calcPnl(ky.soSanh)]);
  return { b, bSoSanh, ky, chuoi6 };
}
