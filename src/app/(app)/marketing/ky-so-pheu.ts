/**
 * Kỳ dùng để so số phễu TikTok. Hàm thuần.
 *
 * Lượt truy cập, lượt xem là số CỘNG theo ngày, mà TikTok chưa có số của vài ngày cuối (ít nhất là hôm nay). So tổng thiếu
 * ngày với một kỳ trước đủ ngày thì lúc nào cũng "giảm" ⇒ kỳ trước chỉ lấy đúng số ngày đầu mà kỳ này đã có số.
 */
import { addDays, differenceInCalendarDays, endOfDay } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { kySoSanh } from "@/lib/trang-chu/so-sanh-ky";

/** `soNgayRutGon` = số ngày được so khi kỳ trước bị cắt bớt; `null` = so trọn kỳ trước. Không ngày nào có số ⇒ `null`. */
export function kySoPheu(
  rangeGoc: DateRange,
  range: DateRange,
  now: Date,
  soNgayChuaSanSang: number,
): { ky: DateRange; soNgayRutGon: number | null } | null {
  const soNgay = differenceInCalendarDays(range.to, range.from) + 1;
  const coSo = soNgay - soNgayChuaSanSang;
  if (coSo <= 0) return null;
  const truoc = kySoSanh(rangeGoc, now);
  // Kỳ trước có thể ngắn hơn (tháng 2): lấy hết nó thì là so trọn kỳ, không được ghi số ngày nó không có.
  const soNgayTruoc = differenceInCalendarDays(truoc.to, truoc.from) + 1;
  if (coSo === soNgay || coSo >= soNgayTruoc) return { ky: truoc, soNgayRutGon: null };
  return { ky: { from: truoc.from, to: endOfDay(addDays(truoc.from, coSo - 1)) }, soNgayRutGon: coSo };
}
