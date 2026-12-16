import { endOfMonth, startOfMonth } from "date-fns";

import { ensureRecurringExpensesForMonths } from "@/lib/expenses/ensure-recurring-expenses";
import { docKhoiNoPhaiTra } from "@/lib/no-phai-tra/doc-khoi-no-phai-tra";
import { tinhSauKhiTraHetNo } from "@/lib/no-phai-tra/sau-khi-tra-het-no";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import type { DuLieuTongQuan } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { docLichTien60Ngay } from "@/lib/tai-chinh/lich-tien-60-ngay";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/**
 * Phần QUỸ của Tổng quan (trục tiền thật — tách khỏi loader P&L để file P&L không bao giờ import sổ quỹ). Số "hôm
 * nay", không theo kỳ chung: Quỹ hôm nay · đầu tháng (`tinhSoQuyThang` tháng hiện tại — cùng số thẻ Quỹ của tab
 * Tiền), Nợ cần trả · Sau khi trả hết nợ (`tinhSauKhiTraHetNo`; chưa bật theo dõi nợ ⇒ null, thẻ hiện "—"; đọc nợ lỗi ⇒
 * "LOI", thẻ báo lỗi), Lịch
 * tiền 60 ngày (stream riêng). Thiếu `so-quy:xem` ⇒ null và KHÔNG truy vấn.
 */
export async function docQuyTongQuan(q: QuyenTaiChinh, now: Date): Promise<DuLieuTongQuan["quy"]> {
  if (!q.xemSoQuy) return null;
  const thangNay = { from: startOfMonth(now), to: endOfMonth(now) };
  // Cùng thứ tự sinh định kỳ → đọc với tab Tiền: thiếu là quỹ hôm nay hai nơi lệch đúng khoản định kỳ đến hạn.
  await ensureRecurringExpensesForMonths([thangNay.from]);
  const lich = boLoiChoSuspense(docLichTien60Ngay(), { trangThai: "LOI" }, "Lịch tiền 60 ngày");
  // Lỗi đọc khối nợ (thẻ/phiếu/ví) không được làm sập tab mặc định: hai thẻ nợ hiện trạng thái lỗi rõ ràng.
  const khoiAnToan = docKhoiNoPhaiTra().catch((e: unknown) => {
    console.error("[tai-chinh] docKhoiNoPhaiTra lỗi — thẻ Nợ cần trả / Sau khi trả hết nợ hiện lỗi, tab vẫn hiện", e);
    return "LOI" as const;
  });
  const [soQuy, khoi, loans] = await Promise.all([tinhSoQuyThang(thangNay), khoiAnToan, listKhoanVay()]);
  const sauTraNo =
    khoi === "LOI" ? "LOI" : khoi.mocM === null ? null : tinhSauKhiTraHetNo(soQuy.quyHomNay, khoi.the, khoi.phieu, loans);
  return { soQuy, sauTraNo, lich };
}
