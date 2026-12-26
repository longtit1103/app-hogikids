/**
 * `?q=<sku>` (link từ ngăn kéo sản phẩm trong đơn): tìm sản phẩm có biến thể mang ĐÚNG mã SKU đó (không phân hoa thường).
 * Trả `productId` khi và chỉ khi có đúng MỘT sản phẩm khớp — SKU không unique tuyệt đối (Pancake có thể trùng), nhiều sản
 * phẩm cùng mã hoặc không có ⇒ `null` để trang chỉ lọc theo `q`, không tự mở ngăn kéo sai sản phẩm.
 * Không đọc cột nhạy cảm; thuần ĐỌC.
 */
import { prisma } from "@/lib/prisma";

const DO_DAI_SKU_TOI_DA = 80;

export async function timSanPhamTheoSku(q: string): Promise<string | null> {
  const sku = q.trim();
  if (!sku || sku.length > DO_DAI_SKU_TOI_DA) return null;
  const hang = await prisma.variant.findMany({
    where: { sku: { equals: sku, mode: "insensitive" } },
    select: { productId: true },
    distinct: ["productId"],
    take: 2,
  });
  return hang.length === 1 ? hang[0].productId : null;
}
