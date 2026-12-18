/**
 * Đọc sản phẩm + biến thể (tồn, giá bán, ngưỡng, danh mục) thành đầu vào của hàm thuần. Hai nhánh tách hẳn:
 *  - `docSanPhamDayDu` đọc `Variant.costPrice` (chỉ khi người xem có quyền giá vốn);
 *  - `docSanPhamChe` KHÔNG đưa `costPrice` vào câu SELECT — thiếu quyền thì cột không rời DB.
 * Thuần ĐỌC. Sản phẩm chưa có biến thể nào bị bỏ (không có gì để bán/đếm).
 */
import { prisma } from "@/lib/prisma";
import type { MaSanPham, MaSanPhamDayDu, SanPhamDauVao, SanPhamDayDu } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** `productId` (tuỳ chọn) giới hạn vào đúng một sản phẩm (ngăn kéo chi tiết). */
type LocSanPham = { productId?: string };

const sapBienThe = [{ sku: "asc" as const }, { id: "asc" as const }];

export async function docSanPhamDayDu(loc: LocSanPham = {}): Promise<SanPhamDayDu[]> {
  const sp = await prisma.product.findMany({
    where: loc.productId ? { id: loc.productId } : undefined,
    select: {
      id: true,
      name: true,
      categoryName: true,
      variants: {
        orderBy: sapBienThe,
        select: { id: true, sku: true, label: true, sellPrice: true, stock: true, lowStockThreshold: true, costPrice: true },
      },
    },
    orderBy: { id: "asc" },
  });
  return sp
    .filter((p) => p.variants.length > 0)
    .map((p) => ({
      id: p.id,
      ten: p.name,
      danhMuc: p.categoryName,
      ma: p.variants.map(
        (v): MaSanPhamDayDu => ({ variantId: v.id, sku: v.sku, nhan: v.label, giaBan: v.sellPrice, ton: v.stock, nguong: v.lowStockThreshold, giaVon: v.costPrice }),
      ),
    }));
}

export async function docSanPhamChe(loc: LocSanPham = {}): Promise<SanPhamDauVao[]> {
  const sp = await prisma.product.findMany({
    where: loc.productId ? { id: loc.productId } : undefined,
    select: {
      id: true,
      name: true,
      categoryName: true,
      variants: {
        orderBy: sapBienThe,
        select: { id: true, sku: true, label: true, sellPrice: true, stock: true, lowStockThreshold: true },
      },
    },
    orderBy: { id: "asc" },
  });
  return sp
    .filter((p) => p.variants.length > 0)
    .map((p) => ({
      id: p.id,
      ten: p.name,
      danhMuc: p.categoryName,
      ma: p.variants.map(
        (v): MaSanPham => ({ variantId: v.id, sku: v.sku, nhan: v.label, giaBan: v.sellPrice, ton: v.stock, nguong: v.lowStockThreshold }),
      ),
    }));
}
