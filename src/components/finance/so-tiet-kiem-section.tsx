import { startOfDay } from "date-fns";

import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

/**
 * Sổ CHƯA tất toán và ĐÃ tới ngày đáo hạn (tab Vay & nợ). Lọc TỪ danh sách loader đã đọc (`listSoTietKiem()`)
 * — KHÔNG gọi `demSoDenHan()` thêm để tránh đọc trùng.
 */
export function sosDenHan(rows: SoTietKiemRow[], homNay: Date): SoTietKiemRow[] {
  const hn = startOfDay(homNay);
  return rows.filter((r) => r.closedAt === null && startOfDay(r.maturityDate) <= hn);
}
