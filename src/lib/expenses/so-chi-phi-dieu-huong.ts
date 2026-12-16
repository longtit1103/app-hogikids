/**
 * Href + nhãn kỳ của tab Sổ chi phí. Thuần.
 */
import { differenceInCalendarDays, endOfDay, subDays } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { hrefTaiChinh, type SearchParamsTho } from "@/lib/tai-chinh/tham-so-tai-chinh";

/**
 * Href của tab Sổ chi phí: GIỮ mọi tham số đang có (kỳ + bộ lọc + sắp xếp), ghi `tab=chi-phi` (đọc lại vẫn
 * nhận bí danh `so-chi-phi`), áp `thayDoi` (`undefined` = bỏ khoá) và LUÔN bỏ `trang` trừ khi `thayDoi` đặt lại
 * — đổi bộ lọc mà ở lại trang 5 là ra bảng rỗng.
 *
 * Ép `tab` vào `sp` trước khi gọi `hrefTaiChinh`: thiếu `tab` trên URL (tab mặc định của người chỉ có quyền chi
 * phí) làm nó hiểu là "đổi sang tab khác" và vứt hết bộ lọc.
 */
export function hrefSoChiPhi(sp: SearchParamsTho, thayDoi: Record<string, string | undefined> = {}): string {
  return hrefTaiChinh({ ...sp, tab: "chi-phi", trang: undefined, ...thayDoi }, { tab: "chi-phi" });
}

/**
 * Khoảng kỳ liền trước, cùng độ dài — ĐÚNG phép của `getExpenseSummary` (lùi `số ngày của kỳ` ngày), để nhãn
 * huy hiệu "so …" ghi khoảng mà con số thật sự được so.
 */
export function khoangKyTruoc(range: DateRange): DateRange {
  const soNgay = differenceInCalendarDays(range.to, range.from) + 1;
  return { from: subDays(range.from, soNgay), to: subDays(endOfDay(range.to), soNgay) };
}

/** "so 30/10–30/11". */
export function nhanKySoSanh(range: DateRange): string {
  const truoc = khoangKyTruoc(range);
  return `so ${formatNgayVn(truoc.from, "dd/MM")}–${formatNgayVn(truoc.to, "dd/MM")}`;
}

/** Ngày của dòng đứng SAU hôm nay (theo ngày dương lịch giờ VN) — khoản ghi trước, chưa tới ngày. */
export function laChuaToiNgay(ngay: Date, homNay: Date): boolean {
  return formatNgayVn(ngay, "yyyy-MM-dd") > formatNgayVn(homNay, "yyyy-MM-dd");
}

/** "14/12" cùng năm với hôm nay, "14/12/2025" khác năm (kỳ Tùy chọn có thể vắt qua năm). */
export function nhanNgayChi(ngay: Date, homNay: Date): string {
  const cungNam = formatNgayVn(ngay, "yyyy-MM-dd").slice(0, 4) === formatNgayVn(homNay, "yyyy-MM-dd").slice(0, 4);
  return formatNgayVn(ngay, cungNam ? "dd/MM" : "dd/MM/yyyy");
}
