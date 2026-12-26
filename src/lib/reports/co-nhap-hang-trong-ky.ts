import type { CashFlow } from "@/lib/reports/cash-flow";

/** Danh mục chi phí "Nhập hàng" (seed `prisma/seed.ts`) — khoản NẶNG nhất của tiền ra. */
const PURCHASE_CATEGORY_ID = "purchase";

/**
 * Kỳ có ghi khoản "Nhập hàng" chưa? `outBreakdown` đến từ `getExpenseSummary`
 * đã lọc `amount > 0` (chỉ danh mục CÓ phát sinh) nên chỉ cần kiểm tồn tại id —
 * không có mục amount=0 lọt vào. Nhập hàng không vào P&L nhưng CÓ vào tiền ra:
 * kỳ chưa ghi ⇒ số dư lạc quan hơn thực tế, phải nói thẳng ra.
 *
 * Hàm thuần (dời từ `cash-flow-tab.tsx`, nơi cũ re-export lại) để loader trang Tài chính tính sẵn ở server.
 */
export function hasPurchaseSpend(
  outBreakdown: CashFlow["outBreakdown"],
  /**
   * SAU khi bật theo dõi nợ phải trả: tiền hàng đi qua `SUPPLIER_PAY` (không còn là danh mục chi phí
   * "Nhập hàng") nên kỳ coi là ĐÃ ghi tiền hàng khi có dòng `SUPPLIER_PAY` trong kỳ HOẶC đang có phiếu nợ
   * mở (nghĩa vụ đã được ghi nhận, chưa tới lúc trả). Bỏ trống ⇒ luật cũ (chưa bật).
   */
  sauBat?: { coSupplierPayTrongKy: boolean; coPhieuMo: boolean },
): boolean {
  if (outBreakdown.some((b) => b.categoryId === PURCHASE_CATEGORY_ID)) return true;
  return sauBat !== undefined && (sauBat.coSupplierPayTrongKy || sauBat.coPhieuMo);
}
