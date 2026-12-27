import type { ExportSheet } from "@/lib/reports/export-excel";
import type { PnlBreakdown } from "@/lib/reports/pnl";
import { buildPnlLineItems, displayValue } from "@/lib/reports/pnl-line-items";
import { pnlPercentBase } from "@/lib/reports/pnl-percent-base";
import type { PlatformFeeComponent } from "@/lib/reports/platform-fee-breakdown";
import type { VoucherBreakdown } from "@/lib/reports/voucher-breakdown";

/**
 * Dòng sheet Excel của file xuất Lãi/Lỗ — module THUẦN, chạy ở route server (`/api/export/bao-cao?tab=pnl`; spec phân
 * quyền §4.3: xuất file 100 % ở server để cổng quyền áp được cho file y như cho màn hình). Chỉ người có
 * `tai-chinh-loi-lo:xem` ∧ giá vốn tới được đây — route kiểm.
 */

/**
 * Bảng P&L → dòng sheet Excel, dùng LẠI `buildPnlLineItems` cho thứ tự + nhãn dòng — không viết lại
 * danh sách khoản mục lần 2 (đúng chỗ dễ lệch số nếu 2 nơi tự khai báo độc lập).
 */
export function buildPnlSheetRows(
  monthPnl: PnlBreakdown,
  prevMonthPnl: PnlBreakdown,
  feeComponents: PlatformFeeComponent[] = [],
  prevFeeComponents: PlatformFeeComponent[] = [],
  voucher?: VoucherBreakdown,
  prevVoucher?: VoucherBreakdown,
  backfilledFee = 0,
  prevBackfilledFee = 0
): ExportSheet[] {
  // Excel xuất ĐẦY ĐỦ dòng con (kể cả dòng đang thu gọn trên màn) — file để đối
  // chiếu ngoài app, không phải ảnh chụp màn hình.
  const items = buildPnlLineItems(monthPnl, feeComponents, voucher, backfilledFee);
  const prevById = new Map(
    buildPnlLineItems(prevMonthPnl, prevFeeComponents, prevVoucher, prevBackfilledFee).map((i) => [i.id, i])
  );

  const pctBase = pnlPercentBase(monthPnl);
  const rows = items.map((item) => {
    const amount = displayValue(item);
    const pct = pctBase ? (amount / pctBase) * 100 : null;
    const prevItem = prevById.get(item.id);
    const prevAmount = prevItem ? displayValue(prevItem) : 0;
    const deltaPct = prevAmount !== 0 ? ((amount - prevAmount) / Math.abs(prevAmount)) * 100 : null;
    return {
      "Khoản mục": `${"  ".repeat(item.depth ?? 0)}${item.label}`,
      "Số tiền (VND)": amount,
      "% Doanh thu": pct === null ? "" : Math.round(pct * 10) / 10,
      "So tháng trước (%)": deltaPct === null ? "" : Math.round(deltaPct * 10) / 10,
      // File đi ra ngoài app: không có tooltip, không có chú thích in thẳng như màn/PDF — mất cột
      // này là mất luôn ngữ nghĩa dòng `aside` ("Voucher sàn hỗ trợ" KHÔNG cộng vào Doanh thu, SUM
      // các dòng con là thừa đúng khoản sàn chịu) và caveat "Đơn bù — phí ước tính".
      "Ghi chú": item.note ?? item.hint ?? "",
    };
  });

  return [{ name: "P&L", rows }];
}
