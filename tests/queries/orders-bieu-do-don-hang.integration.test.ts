import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { parseDateRange } from "@/lib/date-range";
import { tongCacCot } from "@/lib/orders/cot-bieu-do-don-hang";
import type { BoLocDonHang, KyLocDonHang } from "@/lib/orders/don-hang-kieu-du-lieu";
import { prisma } from "@/lib/prisma";
import { getBieuDoDonHang } from "@/lib/queries/orders-bieu-do-don-hang";
import { getTrangDonHang } from "@/lib/queries/orders-trang-don-hang";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/** Biểu đồ đơn: cùng tập đơn với đếm tab trạng thái ở mọi bộ lọc, và cắt ngày/tuần/tháng theo giờ VN. */

const NOW = new Date(2026, 10, 27, 12, 0, 0); // 27/11/2026 giờ VN
const DAY = { coQuyenGiaVon: true } as const;
const CHE = { coQuyenGiaVon: false } as const;
const ky = (tu: string, den: string): KyLocDonHang => ({ loai: "khoang", ...parseDateRange({ tu, den })!, nguon: "url" });
const THANG_10 = ky("2026-10-01", "2026-10-31");

type Don = { ma: string; kenh: string; status: OrderStatus; luc: Date; tienHang?: number; phi?: number; giaVon?: number };
const DON: Don[] = [
  // 23:30 ngày 05/10 giờ VN = 16:30 UTC cùng ngày; 00:30 ngày 06/10 giờ VN = 17:30 UTC ngày 05/10.
  { ma: "BD-2330", kenh: "shopee", status: "COMPLETED", luc: new Date(2026, 9, 5, 23, 30) },
  { ma: "BD-0030", kenh: "shopee", status: "RETURNED", luc: new Date(2026, 9, 6, 0, 30) },
  { ma: "BD-HUY", kenh: "tiktok", status: "CANCELLED", luc: new Date(2026, 9, 6, 10) },
  { ma: "BD-CHO", kenh: "tiktok", status: "PENDING", luc: new Date(2026, 9, 6, 11) },
  { ma: "BD-GIAO", kenh: "shopee", status: "SHIPPING", luc: new Date(2026, 9, 20, 9) },
  { ma: "BD-LO", kenh: "shopee", status: "COMPLETED", luc: new Date(2026, 9, 21, 9), tienHang: 100_000, phi: 30_000, giaVon: 90_000 },
  // Đầu/cuối tháng giờ VN: 00:10 ngày 01/11 vẫn là 31/10 theo UTC.
  { ma: "BD-CUOI", kenh: "shopee", status: "COMPLETED", luc: new Date(2026, 9, 31, 23, 50) },
  { ma: "BD-DAU", kenh: "shopee", status: "RETURNED", luc: new Date(2026, 10, 1, 0, 10) },
];

const boLoc = (p: Partial<BoLocDonHang> = {}): BoLocDonHang => ({
  ky: THANG_10, statuses: [], channels: [], q: "", loc: [], sx: "moi", trang: 1, don: null, ...p,
});

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  const sp = await prisma.product.create({ data: { pancakeId: "BD-P", name: "SP", syncedAt: NOW } });
  for (const d of DON) {
    const o = await prisma.order.create({
      data: {
        pancakeId: d.ma, code: d.ma, channelId: d.kenh, status: d.status, orderedAt: d.luc,
        itemsTotal: d.tienHang ?? 200_000, platformFeeEst: d.phi ?? 40_000, syncedAt: NOW,
      },
    });
    const v = await prisma.variant.create({
      data: { pancakeId: `${d.ma}-V`, productId: sp.id, sku: `${d.ma}-SKU`, label: d.ma, costPrice: d.giaVon ?? 50_000, syncedAt: NOW },
    });
    await prisma.orderItem.create({
      data: { orderId: o.id, variantId: v.id, sku: `${d.ma}-SKU`, productName: "SP", quantity: 1, unitPrice: d.tienHang ?? 200_000 },
    });
  }
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("getBieuDoDonHang", () => {
  it("đơn 23:30 và 00:30 giờ VN rơi đúng ngày của mình", async () => {
    const { donVi, cot } = await getBieuDoDonHang(boLoc(), DAY, NOW);
    expect(donVi).toBe("ngay");
    expect(cot).toHaveLength(31);
    expect(cot.find((c) => c.tu === "2026-10-05")).toMatchObject({ hopLe: 1, hoan: 0, huy: 0 });
    expect(cot.find((c) => c.tu === "2026-10-06")).toMatchObject({ hopLe: 1, hoan: 1, huy: 1 });
    expect(cot.at(-1)).toMatchObject({ tu: "2026-10-31", hopLe: 1 });
  });

  it("kết quả không phụ thuộc múi giờ của phiên database", async () => {
    const goc = await getBieuDoDonHang(boLoc(), DAY, NOW);
    const spy = vi.spyOn(prisma, "$queryRaw");
    await getBieuDoDonHang(boLoc(), DAY, NOW);
    const cau = spy.mock.calls[0][0] as unknown as Prisma.Sql;
    spy.mockRestore();
    const hang = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE 'America/New_York'`);
      return tx.$queryRaw<{ dau: string }[]>(cau);
    });
    expect(hang.map((h) => h.dau).sort()).toEqual(goc.cot.filter((c) => c.hopLe + c.hoan + c.huy > 0).map((c) => c.tu));
  });

  it("theo tuần và theo tháng: khoá cột của database khớp khoá cột dựng ở JS (không đơn nào rơi mất)", async () => {
    const tuan = await getBieuDoDonHang(boLoc({ ky: ky("2026-09-10", "2026-11-20") }), DAY, NOW);
    expect(tuan.donVi).toBe("tuan");
    expect(tongCacCot(tuan.cot)).toEqual({ hopLe: 5, hoan: 2, huy: 1 });
    expect(tuan.cot.find((c) => c.tu === "2026-10-26")).toMatchObject({ den: "2026-11-01", hopLe: 1, hoan: 1 });

    const thang = await getBieuDoDonHang(boLoc({ ky: { loai: "tat_ca" } }), DAY, NOW);
    expect(thang.donVi).toBe("thang");
    expect(thang.cot.map((c) => [c.tu, c.hopLe, c.hoan, c.huy])).toEqual([
      ["2026-10-01", 5, 1, 1],
      ["2026-11-01", 0, 1, 0],
    ]);
  });

  it.each([
    ["không lọc", {}],
    ["lọc trạng thái (biểu đồ bỏ qua, như tab)", { statuses: ["RETURNED"] as OrderStatus[] }],
    ["một kênh", { channels: ["tiktok"] }],
    ["tìm kiếm", { q: "BD-0030" }],
    ["chip đơn lỗ", { loc: ["lo"] as BoLocDonHang["loc"] }],
    ["chip phí tạm tính", { loc: ["phi_tam"] as BoLocDonHang["loc"] }],
    ["tất cả thời gian", { ky: { loai: "tat_ca" } as KyLocDonHang }],
    ["kỳ dài theo tuần", { ky: ky("2026-09-10", "2026-11-20") }],
    ["tập rỗng", { q: "khong-co-don-nao" }],
  ])("tổng các cột = đếm tab: %s", async (_ten, p) => {
    for (const quyen of [DAY, CHE]) {
      const [bd, trang] = await Promise.all([getBieuDoDonHang(boLoc(p), quyen, NOW), getTrangDonHang(boLoc(p), quyen, NOW)]);
      const t = trang.demTheoTrangThai;
      expect(tongCacCot(bd.cot)).toEqual({ hopLe: t.PENDING + t.SHIPPING + t.COMPLETED, hoan: t.RETURNED, huy: t.CANCELLED });
    }
  });

  it("thiếu quyền giá vốn: chip đơn lỗ cố gõ bị bỏ (không suy được đơn nào lỗ), SQL không chạm giá vốn", async () => {
    const loc: BoLocDonHang["loc"] = ["lo", "thieu_gv"];
    expect(tongCacCot((await getBieuDoDonHang(boLoc({ loc: ["lo"] }), DAY, NOW)).cot)).toEqual({ hopLe: 1, hoan: 0, huy: 0 });

    const spy = vi.spyOn(prisma, "$queryRaw");
    const che = await getBieuDoDonHang(boLoc({ loc }), CHE, NOW);
    const cau = (spy.mock.calls[0][0] as unknown as Prisma.Sql).strings.join("?");
    spy.mockRestore();
    expect(che).toEqual(await getBieuDoDonHang(boLoc(), CHE, NOW));
    expect(cau).not.toMatch(/Variant|costPrice|lai_don/);
  });
});
