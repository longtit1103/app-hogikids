import { Prisma } from "@/generated/prisma/client";

import { mauTimKiemIlike } from "@/lib/escape-ilike";
import { prisma } from "@/lib/prisma";

import type { KetQuaChe, QuyenGiaVon } from "./che-gia-von-types";

/** Trường KHÔNG nhạy cảm của một dòng biến thể — danh sách được phép (pick); nhánh che chỉ có ngần này. */
export type VariantRowChe = {
  variantId: string;
  sku: string;
  productName: string;
  label: string;
  imageUrl: string | null;
  sellPrice: number;
  stock: number;
  lowStockThreshold: number | null;
  effectiveThreshold: number;
  isLow: boolean;
};

/** Dòng đầy đủ — chỉ người có `gia-von-loi-nhuan:xem`. */
export type VariantRow = VariantRowChe & {
  costPrice: number;
  stockValue: number;
};

export type VariantFilter = {
  q?: string;
  missingCost?: boolean;
  /** Hẹp hơn `missingCost` — chỉ biến thể ĐÃ BÁN trong đơn hợp lệ. */
  soldMissingCost?: boolean;
  lowOnly?: boolean;
};

export type VariantExport = KetQuaChe<{ rows: VariantRow[] }, { rows: VariantRowChe[] }>;

/** Ngưỡng cảnh báo mặc định (Setting.defaultLowStockThreshold; parse int, fallback 5). Dùng cho placeholder UI + biểu thức lọc. */
export async function getDefaultThreshold(): Promise<number> {
  const s = await prisma.setting.findUnique({ where: { key: "defaultLowStockThreshold" } });
  const n = Number.parseInt(s?.value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

/**
 * WHERE lọc dùng chung (xuất file + tồn thấp). Ngưỡng so 2 cột nên PHẢI raw: `stock <= COALESCE(lowStockThreshold, d)`.
 *
 * Người gọi thiếu quyền giá vốn: hai bộ lọc theo `costPrice` bị BỎ (không lọc) — lọc "thiếu giá vốn"
 * trả về đúng tập SKU giá vốn 0, tức lộ giá vốn qua kết quả lọc dù không cột nào được select.
 */
function buildWhere(d: number, p: VariantFilter, quyen: QuyenGiaVon): Prisma.Sql {
  const conds: Prisma.Sql[] = [];
  if (p.q && p.q.trim()) {
    const like = mauTimKiemIlike(p.q);
    conds.push(Prisma.sql`(v.sku ILIKE ${like} OR p.name ILIKE ${like} OR v.label ILIKE ${like})`);
  }
  if (quyen.coQuyenGiaVon && p.missingCost) conds.push(Prisma.sql`v."costPrice" = 0`);
  // Hẹp hơn `missingCost`: chỉ biến thể ĐÃ BÁN trong đơn HỢP LỆ, tức tập nhập giá vốn vào là đổi số P&L thật.
  if (quyen.coQuyenGiaVon && p.soldMissingCost) {
    conds.push(Prisma.sql`v."costPrice" = 0 AND EXISTS(
      SELECT 1 FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId"
      WHERE oi."variantId" = v.id AND o.status NOT IN ('RETURNED', 'CANCELLED')
    )`);
  }
  if (p.lowOnly) conds.push(Prisma.sql`v.stock <= COALESCE(v."lowStockThreshold", ${d})`);
  return conds.length ? Prisma.sql`WHERE ${Prisma.join(conds, " AND ")}` : Prisma.empty;
}

type RawVariantChe = VariantRowChe;
type RawVariant = RawVariantChe & { costPrice: number; stockValue: bigint };

/** Cột KHÔNG nhạy cảm — nhánh che select đúng ngần này (không `costPrice`, không tích tồn × vốn). */
function selectExprChe(d: number): Prisma.Sql {
  return Prisma.sql`
    v.id AS "variantId", v.sku, p.name AS "productName", v.label, p."imageUrl",
    v."sellPrice", v.stock, v."lowStockThreshold",
    COALESCE(v."lowStockThreshold", ${d})::int AS "effectiveThreshold",
    (v.stock <= COALESCE(v."lowStockThreshold", ${d})) AS "isLow"`;
}

function selectExpr(d: number): Prisma.Sql {
  return Prisma.sql`${selectExprChe(d)},
    v."costPrice", (v.stock::bigint * v."costPrice") AS "stockValue"`;
}

/** Pick tường minh — cột thừa trong kết quả raw (nếu có) không bao giờ lọt ra ngoài. */
function toRowChe(r: RawVariantChe): VariantRowChe {
  return {
    variantId: r.variantId,
    sku: r.sku,
    productName: r.productName,
    label: r.label,
    imageUrl: r.imageUrl,
    sellPrice: r.sellPrice,
    stock: r.stock,
    lowStockThreshold: r.lowStockThreshold,
    effectiveThreshold: r.effectiveThreshold,
    isLow: r.isLow,
  };
}

function toRow(r: RawVariant): VariantRow {
  return { ...toRowChe(r), costPrice: r.costPrice, stockValue: Number(r.stockValue) };
}

/**
 * Xuất (không phân trang) — dùng cho file giá vốn. Thiếu quyền giá vốn: không select giá vốn, sắp theo SKU
 * (thứ tự theo giá vốn cũng là lộ giá vốn).
 */
export async function getVariantsForExport(
  p: VariantFilter,
  quyen: QuyenGiaVon,
): Promise<VariantExport> {
  const d = await getDefaultThreshold();
  const where = buildWhere(d, p, quyen);
  if (!quyen.coQuyenGiaVon) {
    const rows = await prisma.$queryRaw<RawVariantChe[]>`
      SELECT ${selectExprChe(d)}
      FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
      ${where}
      ORDER BY v.sku ASC, v.id ASC`;
    return { coQuyenGiaVon: false, rows: rows.map(toRowChe) };
  }
  const rows = await prisma.$queryRaw<RawVariant[]>`
    SELECT ${selectExpr(d)}
    FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
    ${where}
    ORDER BY v."costPrice" DESC, v.id ASC`;
  return { coQuyenGiaVon: true, rows: rows.map(toRow) };
}

/** Số SKU thiếu giá vốn (costPrice = 0) — badge sidebar + KPI. Người gọi tự kiểm quyền giá vốn (layout). */
export async function countMissingCostVariants(): Promise<number> {
  return prisma.variant.count({ where: { costPrice: 0 } });
}

export type LowStockPreviewRow = {
  variantId: string;
  sku: string;
  productName: string;
  label: string;
  stock: number;
};

/**
 * 5 biến thể tồn thấp nhất + tổng số đang cảnh báo — dùng cho Dashboard `low-stock-card`. Dùng LẠI
 * `buildWhere`/`selectExprChe` (không viết lại predicate ngưỡng SQL lần 2). Trả đúng 5 trường của
 * `LowStockPreviewRow` (pick) — thẻ tồn thấp không cần giá vốn nên luôn đi nhánh che.
 */
export async function getLowStockPreview(limit = 5): Promise<{ rows: LowStockPreviewRow[]; total: number }> {
  const d = await getDefaultThreshold();
  const where = buildWhere(d, { lowOnly: true }, { coQuyenGiaVon: false });
  const rows = await prisma.$queryRaw<RawVariantChe[]>`
    SELECT ${selectExprChe(d)}
    FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
    ${where}
    ORDER BY v.stock ASC, v.id ASC
    LIMIT ${limit}`;
  const totalRows = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT COUNT(*) AS total
    FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
    ${where}`;
  return {
    rows: rows.map((r) => ({
      variantId: r.variantId,
      sku: r.sku,
      productName: r.productName,
      label: r.label,
      stock: r.stock,
    })),
    total: totalRows[0] ? Number(totalRows[0].total) : 0,
  };
}

/**
 * `productId` có ≥1 biến thể dưới ngưỡng cảnh báo — CÙNG điều kiện `getLowStockPreview`
 * (`stock <= COALESCE(lowStockThreshold, ngưỡng mặc định)`). Trang chủ tô đỏ cột Tồn của khối "Lãi nhiều –
 * nên đẩy" theo tập này (`LowStockPreviewRow` chỉ có 5 dòng và không mang `productId`).
 */
export async function docSanPhamCoBienTheTonThap(): Promise<Set<string>> {
  const d = await getDefaultThreshold();
  const rows = await prisma.$queryRaw<{ productId: string }[]>`
    SELECT DISTINCT v."productId" AS "productId"
    FROM "Variant" v
    WHERE v.stock <= COALESCE(v."lowStockThreshold", ${d})`;
  return new Set(rows.map((r) => r.productId));
}
