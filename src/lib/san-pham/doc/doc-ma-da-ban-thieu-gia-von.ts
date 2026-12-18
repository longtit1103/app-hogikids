/**
 * Danh sách MÃ (biến thể) có `costPrice = 0` mà ĐÃ bán trong kỳ (≥ 1 dòng hàng của đơn hợp lệ, MỌI kênh). MỘT hàm cho
 * ba nơi: thẻ việc "Đã bán mà chưa có giá vốn", số đỏ "Sản phẩm" ở thanh bên (`.length`) và test đối chiếu — nên
 * không có công thức thứ hai nào lệch được.
 *
 * Điều kiện đơn và biên kỳ dùng CHUNG hằng/hàm của `sql-gop-ban-san-pham.ts` (`DON_HOP_LE`, `trongKhoang`,
 * `khoangRange`) — không tự viết lại. Thuần ĐỌC; một câu nửa-nối trên `Variant.costPrice = 0`.
 */
import { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";
import { DON_HOP_LE, khoangRange, trongKhoang } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";
import type { MaDaBanThieuGiaVon } from "@/lib/san-pham/viec-can-lam-san-pham";

/** Mã đã bán thiếu giá vốn + số cái đã bán trong kỳ. */
export type MaDaBanThieuGiaVonKemSoBan = MaDaBanThieuGiaVon & { daBan: number };

type Hang = { variant_id: string; sku: string; product_id: string; da_ban: bigint };

export async function docMaDaBanThieuGiaVon(range: DateRange): Promise<MaDaBanThieuGiaVonKemSoBan[]> {
  const hang = await prisma.$queryRaw<Hang[]>(Prisma.sql`
    SELECT v.id AS variant_id, v.sku AS sku, v."productId" AS product_id, SUM(oi.quantity)::bigint AS da_ban
    FROM "Variant" v
    JOIN "OrderItem" oi ON oi."variantId" = v.id
    JOIN "Order" o ON o.id = oi."orderId"
    WHERE v."costPrice" = 0
      AND ${DON_HOP_LE}
      AND ${trongKhoang(khoangRange(range))}
    GROUP BY v.id, v.sku, v."productId"
    ORDER BY v."productId", v.sku, v.id
  `);
  return hang.map((h) => ({ sp: h.product_id, variantId: h.variant_id, sku: h.sku, daBan: Number(h.da_ban) }));
}
