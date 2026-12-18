"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/actions/action-result";
import { kiemQuyenXemGiaVon } from "@/lib/actions/cong-gia-von";
import { LOI_DANG_PHUC_HOI } from "@/lib/backup/khoa-bao-tri";
import { vaoCuaGhi } from "@/lib/backup/cong-ghi-toan-cuc";
import { kiemKhongPhucHoiTrongTx, LoiDangPhucHoiTrongTx } from "@/lib/backup/kiem-khong-phuc-hoi-trong-tx";
import type { CostImportRow } from "@/lib/import/cost-excel";
import { ghiNhatKy } from "@/lib/nhat-ky/ghi-nhat-ky";
import { HANH_DONG } from "@/lib/nhat-ky/hanh-dong";
import { prisma } from "@/lib/prisma";
import { congAction } from "@/lib/quyen/cong-action";

const money = z.coerce.number().int().min(0).max(1_000_000_000);
const thresholdValue = z.coerce.number().int().min(0).max(1_000_000);

const importRowSchema = z.object({
  sku: z.string().min(1),
  costPrice: money,
  lowStockThreshold: thresholdValue.nullable(),
});

export type CostDiff = {
  sku: string;
  matchedVariants: number;
  oldCost: number;
  newCost: number;
  oldThreshold: number | null;
  newThreshold: number | null;
  status: "OK" | "MULTI" | "NOT_FOUND";
};

/** Lãi đơn dùng giá vốn hiện hành → đổi giá vốn phải làm mới cả 3 màn. */
function revalidateViews(): void {
  revalidatePath("/san-pham");
  revalidatePath("/ton-kho");
  revalidatePath("/don-hang");
}

/** Preview đọc-only: nhóm variant theo sku → OK/MULTI (>1)/NOT_FOUND (0). */
export async function previewCostImport(rows: CostImportRow[]): Promise<ActionResult<{ diffs: CostDiff[] }>> {
  // Bảng so sánh trả giá vốn ĐANG CÓ ⇒ cùng cổng với lượt ghi (sửa + xem giá vốn).
  const cong = await congAction("san-pham:sua");
  if (!cong.ok) return cong;
  const giaVon = await kiemQuyenXemGiaVon(cong.nguoiDung);
  if (!giaVon.ok) return giaVon;
  // Trần phòng cạn bộ nhớ khi validate mảng lớn (zod < 4.6.6); file giá vốn lớn nhất đã import < 1000 dòng.
  const parsed = z.array(importRowSchema).max(5000).safeParse(rows);
  if (!parsed.success) return { ok: false, error: "Dữ liệu import không hợp lệ" };
  const clean = parsed.data;

  const skus = [...new Set(clean.map((r) => r.sku))];
  const variants = skus.length
    ? await prisma.variant.findMany({
        where: { sku: { in: skus } },
        select: { sku: true, costPrice: true, lowStockThreshold: true },
      })
    : [];
  const bySku = new Map<string, { costPrice: number; lowStockThreshold: number | null }[]>();
  for (const v of variants) {
    const arr = bySku.get(v.sku) ?? [];
    arr.push({ costPrice: v.costPrice, lowStockThreshold: v.lowStockThreshold });
    bySku.set(v.sku, arr);
  }

  const diffs: CostDiff[] = clean.map((r) => {
    const matches = bySku.get(r.sku) ?? [];
    const first = matches[0];
    return {
      sku: r.sku,
      matchedVariants: matches.length,
      oldCost: first?.costPrice ?? 0,
      newCost: r.costPrice,
      oldThreshold: first?.lowStockThreshold ?? null,
      newThreshold: r.lowStockThreshold,
      status: matches.length === 0 ? "NOT_FOUND" : matches.length > 1 ? "MULTI" : "OK",
    };
  });
  return { ok: true, data: { diffs } };
}

/** Áp giá vốn: 1 transaction; sku trùng nhiều variant → áp TẤT CẢ; đặt giá tuyệt đối → chạy lại = idempotent. */
export async function importCostPrices(
  rows: CostImportRow[],
): Promise<ActionResult<{ updatedVariants: number; multiSkus: string[]; notFound: string[] }>> {
  const cong = await congAction("san-pham:sua");
  if (!cong.ok) return cong;
  const giaVon = await kiemQuyenXemGiaVon(cong.nguoiDung);
  if (!giaVon.ok) return giaVon;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    // Trần phòng cạn bộ nhớ khi validate mảng lớn (zod < 4.6.6); file giá vốn lớn nhất đã import < 1000 dòng.
    const parsed = z.array(importRowSchema).max(5000).safeParse(rows);
    if (!parsed.success) return { ok: false, error: "Dữ liệu import không hợp lệ" };
    const clean = parsed.data;

    try {
      const out = await prisma.$transaction(async (tx) => {
        let updatedVariants = 0;
        const multiSkus: string[] = [];
        const notFound: string[] = [];
        for (const r of clean) {
          const data: { costPrice: number; lowStockThreshold?: number } = { costPrice: r.costPrice };
          if (r.lowStockThreshold !== null) data.lowStockThreshold = r.lowStockThreshold; // null = giữ nguyên ngưỡng
          const { count } = await tx.variant.updateMany({ where: { sku: r.sku }, data });
          kiemKhongPhucHoiTrongTx(); // sau lượt ghi đầu (và mọi lượt sau) — cờ bật giữa chừng ⇒ cuộn lại cả lượt
          if (count === 0) notFound.push(r.sku);
          else {
            updatedVariants += count;
            if (count > 1) multiSkus.push(r.sku);
          }
        }
        await ghiNhatKy(tx, {
          actor: cong.nguoiDung,
          hanhDong: HANH_DONG.GIA_VON_IMPORT,
          ghiChu: { soDong: updatedVariants },
        });
        kiemKhongPhucHoiTrongTx(); // câu cuối, ngay trước COMMIT
        return { updatedVariants, multiSkus, notFound };
      });
      revalidateViews();
      return { ok: true, data: out };
    } catch (e) {
      if (e instanceof LoiDangPhucHoiTrongTx) return { ok: false, error: LOI_DANG_PHUC_HOI };
      return { ok: false, error: "Lỗi khi áp giá vốn" };
    }
  } finally {
    cua.ra();
  }
}
