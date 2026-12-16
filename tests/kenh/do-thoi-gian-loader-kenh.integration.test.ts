/**
 * ĐO thời gian hai loader trang Kênh (không phải test hiệu năng có ngưỡng chặt — chỉ log để so giữa các lần thay
 * đổi): một lượt trên seed ca biên, một lượt trên seed khối lượng ~ một tháng bận (3.000 đơn × 2 dòng, 600 chi phí).
 * Ngưỡng 15 s chỉ chặn ca thoái hoá nặng (vd vòng lặp bậc hai).
 */
import { endOfDay, startOfDay } from "date-fns";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { docDuLieuMotKenh } from "@/lib/kenh/doc-du-lieu-mot-kenh";
import { docDuLieuSoKenh } from "@/lib/kenh/doc-du-lieu-so-kenh";
import { prisma } from "@/lib/prisma";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuKenh, NOW, RANGE, seedSoLieuKenh, type IdBienThe } from "./seed-so-lieu-kenh";

const DAU_VAO = {
  rangeGoc: { from: startOfDay(RANGE.from), to: endOfDay(RANGE.to) },
  now: NOW,
  quyen: { coQuyenGiaVon: true },
  quyenThaoTac: { suaChiPhi: true, xemCaiDat: true },
};
const KY = { tu: "2026-06-01", den: "2026-06-30" };

async function doMs(f: () => Promise<unknown>): Promise<number> {
  const bd = performance.now();
  await f();
  return Math.round(performance.now() - bd);
}

/** Chạy loader + chờ mọi khối stream; trả trung vị 3 lượt (ms). */
async function doLoader(): Promise<{ soKenh: number; motKenh: number }> {
  const choHet = async (du: object) => Promise.all(Object.values(du).filter((v) => v instanceof Promise));
  const a: number[] = [];
  const b: number[] = [];
  for (let i = 0; i < 3; i++) {
    a.push(await doMs(async () => choHet(await docDuLieuSoKenh({ ...DAU_VAO, thamSo: { xep: "loi-nhuan", ky: KY } }))));
    b.push(
      await doMs(async () =>
        choHet(await docDuLieuMotKenh({ ...DAU_VAO, kenhId: "tiktok", thamSo: { tab: "don-hang", q: "", trang: 1, trangThai: [], ky: KY } }))
      )
    );
  }
  const trungVi = (xs: number[]) => [...xs].sort((x, y) => x - y)[1];
  return { soKenh: trungVi(a), motKenh: trungVi(b) };
}

async function seedKhoiLuong(id: IdBienThe): Promise<void> {
  const KENH = ["shopee", "tiktok"];
  const TRANG_THAI = ["COMPLETED", "COMPLETED", "COMPLETED", "SHIPPING", "RETURNED", "CANCELLED"] as const;
  const don = Array.from({ length: 3_000 }, (_, i) => ({
    id: `KL-${i}`,
    pancakeId: `KL-${i}`,
    code: `KL-${i}`,
    channelId: KENH[i % 2],
    status: TRANG_THAI[i % TRANG_THAI.length],
    orderedAt: new Date(2026, 5, 1 + (i % 30), 8 + (i % 12)),
    syncedAt: RANGE.from,
    itemsTotal: 100_000 + (i % 97) * 1_013,
    discount: i % 7 === 0 ? 5_000 : 0,
    platformFeeEst: 9_000 + (i % 13) * 101,
    returnedFee: i % 6 >= 4 ? 4_000 : 0,
    raw: { advanced_platform_fee: { platform_commission: 6_000, payment_fee: 2_000 } },
  }));
  await prisma.order.createMany({ data: don });
  await prisma.orderItem.createMany({
    data: don.flatMap((d, i) => [
      { orderId: d.id, variantId: id.v1, sku: "AO-1", productName: "Áo", quantity: 1 + (i % 3), unitPrice: 30_000, lineDiscount: 0 },
      { orderId: d.id, variantId: id.v3, sku: "QS-1", productName: "Quần", quantity: 1, unitPrice: 40_000 + i, lineDiscount: i % 5 },
    ]),
  });
  await prisma.expense.createMany({
    data: Array.from({ length: 600 }, (_, i) => ({
      date: new Date(2026, 5, 1 + (i % 30)),
      categoryId: ["ads", "shipping", "packaging", "other"][i % 4],
      adsSource: i % 4 === 0 ? (i % 8 === 0 ? "TIKTOK_ADS" : "SHOPEE_ADS") : null,
      channelId: i % 9 === 0 ? null : KENH[i % 2],
      amount: 10_000 + i,
      description: `kl ${i}`,
    })),
  });
}

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuKenh();
  await prisma.$disconnect();
});

describe("đo thời gian loader trang Kênh", () => {
  it("seed ca biên rồi seed khối lượng", async () => {
    const id = await seedSoLieuKenh();
    const nho = await doLoader();
    await seedKhoiLuong(id);
    const lon = await doLoader();
    console.log(
      `[đo loader kênh] seed ca biên: /kenh ${nho.soKenh} ms · /kenh/:id ${nho.motKenh} ms — ` +
        `seed 3.000 đơn: /kenh ${lon.soKenh} ms · /kenh/:id ${lon.motKenh} ms (trung vị 3 lượt, PG local)`
    );
    for (const ms of [nho.soKenh, nho.motKenh, lon.soKenh, lon.motKenh]) expect(ms).toBeLessThan(15_000);
  }, 120_000);
});
