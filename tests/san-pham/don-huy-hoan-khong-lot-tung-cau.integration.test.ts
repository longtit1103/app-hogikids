/**
 * Đơn CANCELLED / RETURNED không lọt — kiểm RIÊNG từng câu đọc, mỗi trạng thái một mã riêng, không dựa vào ca của câu
 * khác: gộp (4 cửa sổ), nét 30 ngày, chuỗi 60 ngày của ngăn kéo, và danh sách mã đã bán thiếu giá vốn. Bỏ MỘT trong
 * hai trạng thái khỏi điều kiện đơn ở bất kỳ câu nào thì đúng một mã dưới đây lọt vào kết quả và ca đó đỏ.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docMaDaBanThieuGiaVon } from "@/lib/san-pham/doc/doc-ma-da-ban-thieu-gia-von";
import { docChuoi60NgaySanPham, docGopBanSanPham, docNet30NgaySanPham, dungCuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { KY_SO_SANH, KY_TINH, NOW } from "./seed-so-lieu-san-pham";

const CUA_SO = dungCuaSoDoc(KY_TINH, KY_SO_SANH, NOW);
/** 10/12/2026 12:00 giờ VN — trong cả bốn cửa sổ của kỳ tính. */
const LUC = new Date("2026-12-10T05:00:00.000Z");

let sp: { chiHuy: string; chiHoan: string; honHop: string };
let bt: { chiHuy: string; chiHoan: string; honHop: string };

async function taoSanPham(ma: string) {
  const p = await prisma.product.create({
    data: { pancakeId: `DH-${ma}`, name: `Hàng ${ma}`, syncedAt: NOW, variants: { create: [{ pancakeId: `DH-${ma}-V`, sku: `DH-${ma}`, label: ma, costPrice: 0, syncedAt: NOW }] } },
    include: { variants: true },
  });
  return { productId: p.id, variantId: p.variants[0].id };
}

async function taoDon(ma: string, variantId: string, status: "COMPLETED" | "CANCELLED" | "RETURNED", soLuong: number) {
  await prisma.order.create({
    data: {
      pancakeId: `DH-${ma}`,
      code: `DH-${ma}`,
      channelId: "shopee",
      status,
      orderedAt: LUC,
      syncedAt: LUC,
      itemsTotal: soLuong * 10_000,
      items: { create: [{ variantId, sku: `DH-${ma}`, productName: ma, quantity: soLuong, unitPrice: 10_000, lineDiscount: 0 }] },
    },
  });
}

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  const huy = await taoSanPham("chi-huy");
  const hoan = await taoSanPham("chi-hoan");
  const hon = await taoSanPham("hon-hop");
  sp = { chiHuy: huy.productId, chiHoan: hoan.productId, honHop: hon.productId };
  bt = { chiHuy: huy.variantId, chiHoan: hoan.variantId, honHop: hon.variantId };
  await taoDon("huy-1", bt.chiHuy, "CANCELLED", 5);
  await taoDon("hoan-1", bt.chiHoan, "RETURNED", 7);
  await taoDon("hon-ok", bt.honHop, "COMPLETED", 2);
  await taoDon("hon-huy", bt.honHop, "CANCELLED", 3);
  await taoDon("hon-hoan", bt.honHop, "RETURNED", 4);
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("mỗi câu đọc tự loại đơn huỷ và đơn hoàn", () => {
  it("danh sách mã đã bán thiếu giá vốn: chỉ mã có đơn hợp lệ, số cái chỉ tính đơn hợp lệ", async () => {
    const ds = await docMaDaBanThieuGiaVon(KY_TINH);
    expect(ds.map((x) => [x.variantId, x.daBan])).toEqual([[bt.honHop, 2]]);
  });

  it("câu gộp: mã chỉ có đơn huỷ / chỉ có đơn hoàn không có dòng; mã hỗn hợp đếm đúng đơn hợp lệ ở cả bốn cửa sổ", async () => {
    const gop = await docGopBanSanPham(CUA_SO);
    expect(gop.dongGop.map((d) => d.variantId)).toEqual([bt.honHop]);
    const d = gop.dongGop[0];
    for (const cs of ["nay", "ngay30", "ngay60"] as const) {
      expect(d[cs], cs).toEqual({ soLuong: 2, doanhThu: 20_000 });
    }
    expect(gop.kenhCoDon).toEqual(new Set(["shopee"]));
  });

  it("câu gộp lọc theo sản phẩm (ngăn kéo): sản phẩm chỉ có đơn huỷ / hoàn trả về rỗng", async () => {
    expect((await docGopBanSanPham(CUA_SO, sp.chiHuy)).dongGop).toEqual([]);
    expect((await docGopBanSanPham(CUA_SO, sp.chiHoan)).dongGop).toEqual([]);
    expect((await docGopBanSanPham(CUA_SO, sp.honHop)).dongGop).toHaveLength(1);
  });

  it("nét 30 ngày: chỉ sản phẩm có đơn hợp lệ có khoá, tổng đúng đơn hợp lệ", async () => {
    const net = await docNet30NgaySanPham(CUA_SO, NOW);
    expect([...net.keys()]).toEqual([sp.honHop]);
    const mang = net.get(sp.honHop)?.get("shopee") ?? [];
    expect(mang.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("chuỗi 60 ngày: sản phẩm chỉ có đơn huỷ / hoàn toàn số 0 và không có cột kênh; sản phẩm hỗn hợp Σ = đơn hợp lệ", async () => {
    for (const id of [sp.chiHuy, sp.chiHoan]) {
      const chuoi = await docChuoi60NgaySanPham(id, CUA_SO, NOW);
      expect(chuoi).toHaveLength(60);
      expect(chuoi.every((d) => Object.keys(d.kenh).length === 0)).toBe(true);
    }
    const hon = await docChuoi60NgaySanPham(sp.honHop, CUA_SO, NOW);
    const tong = hon.reduce((a, d) => a + Object.values(d.kenh).reduce((b, k) => b + k.soLuong, 0), 0);
    expect(tong).toBe(2);
  });
});
