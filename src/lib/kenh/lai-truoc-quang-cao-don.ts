/**
 * "Lãi trước quảng cáo" của từng đơn trên trang đang xem (tab Đơn hàng B7) = `calcPnlCore([đơn], []).netProfit`:
 * đơn hợp lệ = doanh thu đơn − phí sàn − giá vốn; đơn hoàn/huỷ = − phí sàn vẫn giữ (`returnedFee`). Dùng CHÍNH lõi
 * Lãi/Lỗ trên đúng một đơn, không có công thức thứ hai ⇒ Σ mọi đơn của kênh = lợi nhuận gộp − phí đơn hoàn.
 *
 * Chỉ người có `gia-von-loi-nhuan:xem` (kiểu tham số ép người gọi đã thu hẹp quyền) — đọc giá vốn hiện hành.
 */
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { prisma } from "@/lib/prisma";
import { calcPnlCore, pnlOrderSelect, toPnlOrderInput } from "@/lib/reports/pnl";

export async function laiTruocQuangCaoDon(
  orderIds: readonly string[],
  _quyen: QuyenGiaVon & { coQuyenGiaVon: true }
): Promise<Map<string, number>> {
  if (orderIds.length === 0) return new Map();
  const don = await prisma.order.findMany({
    where: { id: { in: [...orderIds] } },
    select: { id: true, ...pnlOrderSelect },
  });
  return new Map(don.map((o) => [o.id, calcPnlCore([toPnlOrderInput(o)], []).netProfit]));
}
