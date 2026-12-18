/**
 * Danh sách cho màn "Điền nhanh giá vốn": MỌI mã (biến thể) đang có `costPrice = 0` của mọi sản phẩm, kèm số cái đã bán
 * trong kỳ (mọi kênh, đơn hợp lệ). Sắp theo số đã bán giảm dần, rồi tên sản phẩm, SKU — mã chưa bán ngày nào nằm cuối.
 *
 * MỘT câu SQL cho cả danh sách (không đọc từng sản phẩm): số bán gom theo biến thể trong một bảng con rồi nối trái.
 * Điều kiện đơn và biên kỳ dùng CHUNG `DON_HOP_LE` / `trongKhoang` / `khoangRange` với `docMaDaBanThieuGiaVon`, nên tập
 * mã có `daBan > 0` ở đây trùng đúng tập mã của thẻ việc "Đã bán mà chưa có giá vốn" cùng kỳ.
 *
 * KHÔNG kiểm quyền: danh sách chính là thông tin giá vốn (lọc theo `costPrice = 0`), nên người gọi (route) phải đã kiểm
 * `san-pham:sua` ∧ `gia-von-loi-nhuan:xem` TRƯỚC khi gọi hàm này.
 */
import { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";
import { DON_HOP_LE, khoangRange, trongKhoang } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

/** Một mã thiếu giá vốn — cùng hình dạng với `DongDienNhanh` của giao diện (giao diện không import từ đây). */
export type DongDanhSachDienNhanh = {
  productId: string;
  tenSanPham: string;
  variantId: string;
  sku: string;
  nhan: string;
  giaBan: number;
  daBan: number;
};

type Hang = {
  variant_id: string;
  sku: string;
  label: string;
  sell_price: number;
  product_id: string;
  product_name: string;
  da_ban: bigint;
};

export async function docDanhSachDienNhanh(kyTinh: DateRange): Promise<DongDanhSachDienNhanh[]> {
  const hang = await prisma.$queryRaw<Hang[]>(Prisma.sql`
    SELECT v.id AS variant_id, v.sku AS sku, v.label AS label, v."sellPrice" AS sell_price,
           p.id AS product_id, p.name AS product_name, COALESCE(b.da_ban, 0)::bigint AS da_ban
    FROM "Variant" v
    JOIN "Product" p ON p.id = v."productId"
    LEFT JOIN (
      SELECT oi."variantId" AS variant_id, SUM(oi.quantity)::bigint AS da_ban
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId"
      JOIN "Variant" vv ON vv.id = oi."variantId" AND vv."costPrice" = 0
      WHERE ${DON_HOP_LE}
        AND ${trongKhoang(khoangRange(kyTinh))}
      GROUP BY oi."variantId"
    ) b ON b.variant_id = v.id
    WHERE v."costPrice" = 0
    ORDER BY COALESCE(b.da_ban, 0) DESC, p.name, v.sku, v.id
  `);
  return hang.map((h) => ({
    productId: h.product_id,
    tenSanPham: h.product_name,
    variantId: h.variant_id,
    sku: h.sku,
    nhan: h.label,
    giaBan: h.sell_price,
    daBan: Number(h.da_ban),
  }));
}
