import { format, startOfMonth, subMonths, endOfMonth } from "date-fns";

import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { congRoute } from "@/lib/quyen/cong-route";
import { buildPnlSheetRows } from "@/lib/reports/bao-cao-sheet-rows";
import { calcPnl } from "@/lib/reports/pnl";
import { computeBackfilledPlatformFee, computePlatformFeeComponents } from "@/lib/reports/platform-fee-breakdown";
import { computeVoucherBreakdown } from "@/lib/reports/voucher-breakdown";
import {
  docKyThang,
  dungXlsxBuffer,
  ghiNhatKyXuat,
  phanHoiTaiFile,
  tuChoiNeuThieuQuyen,
} from "@/lib/reports/xuat-xlsx-server";

/** Quyền PHẢI CÓ ĐỦ (spec phân quyền §4.3): Lãi/Lỗ bản chất là lợi nhuận ⇒ đòi thêm giá vốn, rồi quyền xuất. */
const QUYEN_CAN_DU: Quyen[] = ["tai-chinh-loi-lo:xem", "gia-von-loi-nhuan:xem", "xuat-du-lieu"];

const loi400 = (error: string) => Response.json({ error }, { status: 400 });

/**
 * GET /api/export/bao-cao?tab=pnl&ky=yyyy-MM — file Excel bảng Lãi/Lỗ của tab `/tai-chinh?tab=loi-lo`.
 *
 * Địa chỉ + tên file giữ từ hồi còn trang Báo cáo; hai tab xuất kia (sản phẩm, xu hướng) đã bỏ cùng trang ⇒ 400.
 * File dựng ở SERVER bằng đúng các hàm tính của màn hình (`calcPnl`…) — không công thức tiền mới.
 */
export async function GET(req: Request): Promise<Response> {
  const c = await congRoute("tai-chinh-loi-lo:xem");
  if (!c.ok) return c.response;
  const nd = c.nguoiDung;

  const url = new URL(req.url);
  if (url.searchParams.get("tab") !== "pnl") return loi400("Tham số tab không hợp lệ (pnl)");
  const tuChoi = await tuChoiNeuThieuQuyen(nd, QUYEN_CAN_DU);
  if (tuChoi) return tuChoi;

  const thang = docKyThang(url.searchParams.get("ky"));
  if (!thang) return loi400("Tham số ky phải dạng yyyy-MM");
  const prevStart = startOfMonth(subMonths(thang.from, 1));
  const thangTruoc = { from: prevStart, to: endOfMonth(prevStart) };
  // Cùng thứ tự màn Lãi/Lỗ: backfill chi phí định kỳ 2 tháng TRƯỚC khi tính — thiếu là LN cao ảo.
  await ensureRecurringExpensesForMonths([thang.from, thangTruoc.from]);
  const [monthPnl, prevMonthPnl, fee, prevFee, voucher, prevVoucher, backfilled, prevBackfilled] = await Promise.all([
    calcPnl(thang),
    calcPnl(thangTruoc),
    computePlatformFeeComponents(thang),
    computePlatformFeeComponents(thangTruoc),
    computeVoucherBreakdown(thang),
    computeVoucherBreakdown(thangTruoc),
    computeBackfilledPlatformFee(thang),
    computeBackfilledPlatformFee(thangTruoc),
  ]);
  const sheets = buildPnlSheetRows(monthPnl, prevMonthPnl, fee, prevFee, voucher, prevVoucher, backfilled, prevBackfilled);
  const ky = format(thang.from, "yyyy-MM");

  const buf = dungXlsxBuffer(sheets);
  await ghiNhatKyXuat(nd, "bao-cao:pnl", { ky });
  return phanHoiTaiFile(buf, `hogikids-pnl-${ky}.xlsx`, "xlsx");
}
