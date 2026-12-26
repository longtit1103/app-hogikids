/**
 * Dòng từng mã của loader `/san-pham` trên DB test: khớp thẻ "Giá trị tồn", khớp khối "Sắp hết hàng" trang chủ
 * (`getLowStockPreview`), chỉ dựng khi cần, và bản che không mang giá vốn.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { getLowStockPreview } from "@/lib/queries/variants";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import { locMa, tongMa } from "@/lib/san-pham/dong-ma-san-pham";
import type { CachXem, DongMaChung } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { donSoLieuSanPham, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham } from "./seed-so-lieu-san-pham";

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  await seedSoLieuSanPham();
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

const doc = (xem: CachXem, coQuyenGiaVon: boolean, canDongMa?: boolean) =>
  docDuLieuSanPham({
    kyTinh: KY_TINH,
    kySoSanh: KY_SO_SANH,
    nhanKySoSanh: "cùng kỳ tháng trước",
    nhanKy: "Tháng này",
    thamSo: { ...TRANG_THAI_MAC_DINH, xem },
    quyen: { coQuyenGiaVon },
    quyenThaoTac: { coQuyenSua: true, coQuyenXuat: true },
    now: NOW,
    canDongMa,
  });

describe("dòng từng mã", () => {
  it("mỗi biến thể đúng một dòng; tổng giá trị tồn và số đã bán bằng thẻ số", async () => {
    const du = await doc("ma", true);
    if (!du.coQuyenGiaVon || !du.dongMa) throw new Error("thiếu dòng từng mã");
    expect(du.dongMa).toHaveLength(await prisma.variant.count());
    const t = tongMa(du.dongMa, true);
    expect(t).toMatchObject({ giaTriTon: du.theSo.giaTriTon, daBan: du.theSo.daBan.nay, ton: du.theSo.tongTon });
    expect(t.giaTriTon).not.toBe(0);
  });

  it("số mã Dưới ngưỡng = con số của khối Sắp hết hàng trang chủ, kể cả ngưỡng riêng và tồn âm", async () => {
    const [v1, v2, v3] = await prisma.variant.findMany({ take: 3, orderBy: { id: "asc" } });
    await prisma.variant.update({ where: { id: v1.id }, data: { stock: -2 } });
    await prisma.variant.update({ where: { id: v2.id }, data: { stock: 40, lowStockThreshold: 40 } });
    await prisma.variant.update({ where: { id: v3.id }, data: { stock: 0, lowStockThreshold: 0 } });
    const du = await doc("ma", false);
    const thap = locMa<DongMaChung>(du.dongMa ?? [], { tinhTrang: "duoi-nguong", dm: null, q: "" });
    const trangChu = await getLowStockPreview(1000);
    expect(thap.map((d) => d.variantId).sort()).toEqual(trangChu.rows.map((r) => r.variantId).sort());
    expect(thap).toHaveLength(trangChu.total);
    expect(thap.map((d) => d.variantId)).toEqual(expect.arrayContaining([v1.id, v2.id, v3.id]));
  });

  it("xem theo sản phẩm thì không dựng, trừ khi được yêu cầu", async () => {
    expect((await doc("san-pham", true)).dongMa).toBeNull();
    expect((await doc("san-pham", false)).dongMa).toBeNull();
    expect((await doc("san-pham", true, true)).dongMa?.length).toBeGreaterThan(0);
  });

  it("bản che không có giá vốn, giá trị tồn", async () => {
    const du = await doc("ma", false);
    expect(du.dongMa?.length).toBeGreaterThan(0);
    expect(JSON.stringify(du.dongMa)).not.toMatch(/giaVon|giaTriTon|costPrice/);
  });
});
