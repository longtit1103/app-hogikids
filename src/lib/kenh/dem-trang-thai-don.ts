/**
 * Đếm đơn theo trạng thái cho chip lọc tab Đơn hàng (B7): CÙNG bộ lọc kỳ + kênh + `q` của `getOrderListPage`
 * (dùng chính `buildWhere` của nó), KHÔNG theo `trang_thai` — chip nào cũng biết số của mình.
 */
import type { OrderStatus } from "@/generated/prisma/client";
import type { DemTrangThaiDon } from "@/lib/kenh/kieu-du-lieu-kenh";
import { ORDER_STATUS_META } from "@/lib/orders/order-status-meta";
import { prisma } from "@/lib/prisma";
import { buildWhere } from "@/lib/queries/orders";

export async function demTrangThaiDon(p: { kenhId: string; from: Date; to: Date; q: string }): Promise<DemTrangThaiDon> {
  const nhom = await prisma.order.groupBy({
    by: ["status"],
    where: buildWhere({ q: p.q, channels: [p.kenhId], from: p.from, to: p.to }),
    _count: { _all: true },
  });
  const theoTrangThai = Object.fromEntries(
    (Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((s) => [s, 0])
  ) as Record<OrderStatus, number>;
  for (const g of nhom) theoTrangThai[g.status] = g._count._all;
  return { tatCa: Object.values(theoTrangThai).reduce((s, x) => s + x, 0), theoTrangThai };
}
