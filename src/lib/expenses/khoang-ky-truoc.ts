/**
 * Kỳ trước của Sổ chi phí. Thuần. MỘT hàm cho cả con số (`getExpenseSummary`) lẫn nhãn "so dd/MM–dd/MM".
 */
import {
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  isLastDayOfMonth,
  isSameMonth,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";

import { lastMonthToSameDay, type DateRange } from "@/lib/date-range";

/**
 * - Kỳ bắt đầu ngày 01 và nằm trong một tháng: so cùng khoảng ngày tháng trước (chi phí dồn theo ngày trong
 *   tháng), ngày cuối kẹp về cuối tháng trước; trọn cả tháng ⇒ trọn tháng trước.
 * - Kỳ khác: khoảng liền trước cùng số ngày.
 */
export function khoangKyTruoc({ from, to }: DateRange): DateRange {
  if (from.getDate() === 1 && isSameMonth(from, to)) {
    if (!isLastDayOfMonth(to)) return lastMonthToSameDay(to);
    const dauThangTruoc = startOfMonth(subMonths(from, 1));
    return { from: dauThangTruoc, to: endOfMonth(dauThangTruoc) };
  }
  const soNgay = differenceInCalendarDays(to, from) + 1;
  return { from: subDays(from, soNgay), to: subDays(endOfDay(to), soNgay) };
}
