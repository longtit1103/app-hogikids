/**
 * ĐO thời gian hai loader trang Kênh (không phải test hiệu năng có ngưỡng chặt — chỉ log để so giữa các lần thay
 * đổi): một lượt trên seed ca biên, một lượt trên seed khối lượng ~ một tháng bận (3.000 đơn × 2 dòng, 600 chi phí).
 * Ngưỡng 15 s chỉ chặn ca thoái hoá nặng (vd vòng lặp bậc hai) — xét MỌI lượt, không chỉ trung vị (trung vị che
 * mất một lượt kẹt).
 *
 * Từng pha in thời gian ngay khi xong, và bộ canh `batDauCanhPhaKet` chụp Postgres khi một pha quá 15 s. Bộ canh
 * đã bắt được một lượt kẹt 145 s trên CI public (17/12/2026): `computeVoucherBreakdown` chạy CPU, không chờ khoá —
 * kế hoạch bậc ba khi thống kê bảng báo 0 dòng; đã viết lại câu, test canh riêng
 * `tests/voucher-breakdown-thong-ke-rong.integration.test.ts`. Giữ bộ canh cho loại kẹt chưa biết.
 */
import { endOfDay, startOfDay } from "date-fns";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { docDuLieuMotKenh } from "@/lib/kenh/doc-du-lieu-mot-kenh";
import { docDuLieuSoKenh } from "@/lib/kenh/doc-du-lieu-so-kenh";
import { prisma } from "@/lib/prisma";

import { batDauCanhPhaKet, type CanhPhaKetDb } from "../helpers/canh-pha-ket-db";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuKenh, NOW, RANGE, seedSoLieuKenh, type IdBienThe } from "./seed-so-lieu-kenh";

const DAU_VAO = {
  rangeGoc: { from: startOfDay(RANGE.from), to: endOfDay(RANGE.to) },
  now: NOW,
  quyen: { coQuyenGiaVon: true },
  quyenThaoTac: { suaChiPhi: true, xemCaiDat: true, xemSanPham: true },
};
const KY = { tu: "2026-06-01", den: "2026-06-30" };
const NHAN = "đo loader kênh";
const NGUONG_MS = 15_000;

let canh: CanhPhaKetDb;

async function doMs(f: () => Promise<unknown>): Promise<number> {
  const bd = performance.now();
  await f();
  return Math.round(performance.now() - bd);
}

/** Chạy loader + chờ mọi khối stream, 3 lượt mỗi loader; trả mọi mẫu (ms). */
async function doLoader(seed: string): Promise<{ soKenh: number[]; motKenh: number[] }> {
  const choHet = async (du: object) => Promise.all(Object.values(du).filter((v) => v instanceof Promise));
  const a: number[] = [];
  const b: number[] = [];
  for (let i = 0; i < 3; i++) {
    a.push(
      await canh.pha(`${seed} /kenh lượt ${i + 1}`, () =>
        doMs(async () => choHet(await docDuLieuSoKenh({ ...DAU_VAO, thamSo: { xep: "loi-nhuan", ky: KY } })))
      )
    );
    b.push(
      await canh.pha(`${seed} /kenh/:id lượt ${i + 1}`, () =>
        doMs(async () =>
          choHet(await docDuLieuMotKenh({ ...DAU_VAO, kenhId: "tiktok", thamSo: { tab: "don-hang", q: "", trang: 1, trangThai: [], ky: KY } }))
        )
      )
    );
  }
  return { soKenh: a, motKenh: b };
}

const trungVi = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)];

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
  canh = await batDauCanhPhaKet(process.env.DATABASE_URL!, { nhan: NHAN, nguongPhaMs: NGUONG_MS });
  await canh.pha("chuẩn bị", async () => {
    await seedReference();
    await truncateBusinessTables();
  });
}, 60_000);

// Hạn 60 s (mặc định 10 s): nếu thân test hết hạn khi một truy vấn còn chạy, dọn dữ liệu phải chờ nó — hạn ngắn chỉ
// thêm một lỗi HookTimeout che lỗi gốc. Bộ canh vẫn chạy tới khi dọn xong để chụp được cả lúc này.
afterAll(async () => {
  try {
    await canh.pha("dọn", async () => {
      await truncateBusinessTables();
      await donSoLieuKenh();
    });
  } finally {
    await canh.dung();
    await prisma.$disconnect();
  }
}, 60_000);

describe("đo thời gian loader trang Kênh", () => {
  it("seed ca biên rồi seed khối lượng", async () => {
    const id = await canh.pha("seed ca biên", () => seedSoLieuKenh());
    const nho = await doLoader("ca biên");
    await canh.pha("seed 3.000 đơn", () => seedKhoiLuong(id));
    const lon = await doLoader("3.000 đơn");
    console.log(
      `[${NHAN}] seed ca biên: /kenh ${trungVi(nho.soKenh)} ms · /kenh/:id ${trungVi(nho.motKenh)} ms — ` +
        `seed 3.000 đơn: /kenh ${trungVi(lon.soKenh)} ms · /kenh/:id ${trungVi(lon.motKenh)} ms (trung vị 3 lượt) · ` +
        `mọi lượt: ${JSON.stringify({ nho, lon })}`
    );
    for (const ms of [...nho.soKenh, ...nho.motKenh, ...lon.soKenh, ...lon.motKenh]) expect(ms).toBeLessThan(NGUONG_MS);
  }, 120_000);
});
