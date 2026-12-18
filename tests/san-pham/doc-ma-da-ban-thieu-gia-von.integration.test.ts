/**
 * "Mã đã bán mà giá vốn 0": danh sách = tập tham chiếu dựng độc lập bằng ORM (không dùng câu SQL của loader), biên
 * 23:59/00:00 hai đầu kỳ, đơn RETURNED/CANCELLED không tính, mọi kênh đều tính, sửa giá vốn một mã thì danh sách
 * ngắn đi đúng một, và `.length` đúng số trên thẻ việc + số đỏ thanh bên.
 */
import { endOfDay } from "date-fns";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import { docMaDaBanThieuGiaVon } from "@/lib/san-pham/doc/doc-ma-da-ban-thieu-gia-von";
import type { DuLieuTrangSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuSanPham, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe } from "./seed-so-lieu-san-pham";

let bienThe: IdBienThe;

/** Tập tham chiếu: duyệt từng dòng hàng bằng ORM rồi lọc trong bộ nhớ — không chung câu SQL với loader. */
async function thamChieu(range: { from: Date; to: Date }): Promise<Map<string, number>> {
  const tu = range.from.getTime();
  const den = endOfDay(range.to).getTime();
  const dong = await prisma.orderItem.findMany({
    where: { variantId: { not: null } },
    select: { variantId: true, quantity: true, variant: { select: { costPrice: true } }, order: { select: { status: true, orderedAt: true } } },
  });
  const kq = new Map<string, number>();
  for (const d of dong) {
    if (!d.variantId || d.variant?.costPrice !== 0) continue;
    if (d.order.status === "RETURNED" || d.order.status === "CANCELLED") continue;
    const t = d.order.orderedAt.getTime();
    if (t < tu || t > den) continue;
    kq.set(d.variantId, (kq.get(d.variantId) ?? 0) + d.quantity);
  }
  return kq;
}

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  ({ bienThe } = await seedSoLieuSanPham());
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

describe("docMaDaBanThieuGiaVon", () => {
  it("danh sách và số cái đã bán == tập tham chiếu độc lập, ở kỳ tính lẫn kỳ so sánh", async () => {
    for (const ky of [KY_TINH, KY_SO_SANH]) {
      const mong = await thamChieu(ky);
      const co = await docMaDaBanThieuGiaVon(ky);
      expect(Object.fromEntries(co.map((x) => [x.variantId, x.daBan]))).toEqual(Object.fromEntries(mong));
      expect(co.length).toBe(mong.size);
    }
    // Sanity: bộ dữ liệu có mã thiếu giá vốn thật ở kỳ tính (không xanh suông vì tập rỗng).
    expect((await docMaDaBanThieuGiaVon(KY_TINH)).length).toBeGreaterThan(0);
  });

  it("mã giá vốn 0 mà chỉ có đơn RETURNED/CANCELLED hoặc chưa bán trong kỳ thì không có mặt", async () => {
    const co = new Set((await docMaDaBanThieuGiaVon(KY_TINH)).map((x) => x.variantId));
    const dong = await prisma.orderItem.findMany({
      where: { variant: { costPrice: 0 }, order: { status: { in: ["RETURNED", "CANCELLED"] } } },
      select: { variantId: true },
    });
    expect(dong.length).toBeGreaterThan(0);
    const chiDonKhongHopLe = [...new Set(dong.map((d) => d.variantId as string))];
    const hopLe = new Set(
      (await prisma.orderItem.findMany({ where: { variant: { costPrice: 0 }, order: { status: { notIn: ["RETURNED", "CANCELLED"] } } }, select: { variantId: true } })).map((d) => d.variantId as string),
    );
    for (const id of chiDonKhongHopLe) if (!hopLe.has(id)) expect(co.has(id)).toBe(false);
  });

  it("mỗi mã trả kèm sku + sản phẩm đúng", async () => {
    const co = await docMaDaBanThieuGiaVon(KY_TINH);
    for (const x of co) {
      const v = await prisma.variant.findUniqueOrThrow({ where: { id: x.variantId }, select: { sku: true, productId: true } });
      expect(x.sku).toBe(v.sku);
      expect(x.sp).toBe(v.productId);
    }
  });

  it("đơn ở mọi kênh đều tính (không lọc theo kênh)", async () => {
    const kenh = await prisma.order.findMany({ where: { items: { some: { variant: { costPrice: 0 } } }, status: { notIn: ["RETURNED", "CANCELLED"] } }, select: { channelId: true }, distinct: ["channelId"] });
    expect(kenh.length).toBeGreaterThan(1);
  });

  it("biên giờ VN: 01/12 00:00 vào, 30/11 23:59:59.999 ra; 18/12 23:59:59.999 vào, 19/12 00:00 ra", async () => {
    const sp = await prisma.product.create({
      data: {
        pancakeId: "SP-BIEN",
        name: "Hàng biên giả",
        syncedAt: new Date(NOW),
        variants: {
          create: ["RA-TRUOC", "VAO-DAU", "VAO-CUOI", "RA-SAU"].map((sku, i) => ({ pancakeId: `SP-BIEN-V${i}`, sku, label: sku, costPrice: 0, syncedAt: new Date(NOW) })),
        },
      },
      include: { variants: true },
    });
    const theoSku = Object.fromEntries(sp.variants.map((v) => [v.sku, v.id]));
    const luc: Record<string, string> = {
      "RA-TRUOC": "2026-11-30T16:59:59.999Z",
      "VAO-DAU": "2026-11-30T17:00:00.000Z",
      "VAO-CUOI": "2026-12-18T16:59:59.999Z",
      "RA-SAU": "2026-12-18T17:00:00.000Z",
    };
    for (const [sku, t] of Object.entries(luc)) {
      await prisma.order.create({
        data: {
          pancakeId: `BIEN-${sku}`,
          code: `BIEN-${sku}`,
          channelId: "shopee",
          status: "COMPLETED",
          orderedAt: new Date(t),
          syncedAt: new Date(t),
          itemsTotal: 1000,
          items: { create: [{ variantId: theoSku[sku], sku, productName: sku, quantity: 1, unitPrice: 1000, lineDiscount: 0 }] },
        },
      });
    }
    try {
      const co = new Set((await docMaDaBanThieuGiaVon(KY_TINH)).map((x) => x.sku));
      expect(co.has("VAO-DAU")).toBe(true);
      expect(co.has("VAO-CUOI")).toBe(true);
      expect(co.has("RA-TRUOC")).toBe(false);
      expect(co.has("RA-SAU")).toBe(false);
    } finally {
      await prisma.orderItem.deleteMany({ where: { sku: { in: Object.keys(luc) } } });
      await prisma.order.deleteMany({ where: { pancakeId: { startsWith: "BIEN-" } } });
      await prisma.variant.deleteMany({ where: { productId: sp.id } });
      await prisma.product.delete({ where: { id: sp.id } });
    }
  });

  it("sửa giá vốn một mã từ 0 lên có giá ⇒ danh sách ngắn đi đúng một", async () => {
    const truoc = await docMaDaBanThieuGiaVon(KY_TINH);
    const mot = truoc.find((x) => x.variantId === bienThe.v2);
    expect(mot).toBeDefined();
    await prisma.variant.update({ where: { id: bienThe.v2 }, data: { costPrice: 5_000 } });
    try {
      const sau = await docMaDaBanThieuGiaVon(KY_TINH);
      expect(sau.length).toBe(truoc.length - 1);
      expect(sau.some((x) => x.variantId === bienThe.v2)).toBe(false);
    } finally {
      await prisma.variant.update({ where: { id: bienThe.v2 }, data: { costPrice: 0 } });
    }
  });

  it("số trên thẻ việc 'đã bán chưa có giá vốn' == .length của danh sách == số đỏ thanh bên", async () => {
    const d = (await docDuLieuSanPham({
      kyTinh: KY_TINH,
      kySoSanh: KY_SO_SANH,
      nhanKySoSanh: "cùng kỳ tháng trước",
      nhanKy: "Tháng này",
      thamSo: { ...TRANG_THAI_MAC_DINH },
      quyen: { coQuyenGiaVon: true },
      quyenThaoTac: { coQuyenSua: true, coQuyenXuat: true },
      now: NOW,
    })) as DuLieuTrangSanPham;
    const ds = await docMaDaBanThieuGiaVon(KY_TINH);
    expect(d.viec.daBanThieuGiaVon.soLuong).toBe(ds.length);
    expect(d.viec.daBanThieuGiaVon.danhSachMa.map((x) => x.variantId).sort()).toEqual(ds.map((x) => x.variantId).sort());
  });
});
