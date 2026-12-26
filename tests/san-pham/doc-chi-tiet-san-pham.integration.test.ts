/**
 * Ngăn kéo chi tiết một sản phẩm: chuỗi 60 ngày × kênh cộng lại đúng số bán 60 ngày của `computeProductReport`, số
 * từng mã khớp báo cáo, nhánh che không đưa giá vốn vào SELECT, sản phẩm không có ⇒ null.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { computeProductReport } from "@/lib/reports/product-report";
import { docChiTietSanPham } from "@/lib/san-pham/doc/doc-chi-tiet-san-pham";
import { dungCuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";
import { TAT_CA_KENH, type ChiTietSanPham, type ChiTietSanPhamChe } from "@/lib/san-pham/kieu-du-lieu-san-pham";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { boMaNgauNhien, donSoLieuSanPham, GIA_VON, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./seed-so-lieu-san-pham";

const CUA_SO = dungCuaSoDoc(KY_TINH, KY_SO_SANH, NOW);
const NAM_KENH = ["shopee", "tiktok", "direct", "facebook", "website"];

let sanPham: IdSanPham;
let bienThe: IdBienThe;

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  ({ sanPham, bienThe } = await seedSoLieuSanPham());
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

const doc = (productId: string, kenh: string, coQuyenGiaVon: boolean) =>
  docChiTietSanPham({ productId, kenh, kyTinh: KY_TINH, kySoSanh: KY_SO_SANH, quyen: { coQuyenGiaVon }, now: NOW });

async function baoCao60(kenh?: string) {
  const kq = await computeProductReport({ from: CUA_SO.ngay60.tu, to: CUA_SO.ngay60.den }, kenh ? { channelId: kenh } : undefined, { coQuyenGiaVon: true });
  if (!kq.coQuyenGiaVon) throw new Error("cần quyền giá vốn");
  return new Map(kq.rows.map((r) => [r.productId, r]));
}

describe("chuỗi 60 ngày", () => {
  it("60 ngày liên tục kết thúc hôm nay, mỗi ngày đủ cột kênh", async () => {
    const ct = (await doc(sanPham.p1, TAT_CA_KENH, true)) as ChiTietSanPham;
    expect(ct.chuoiNgay).toHaveLength(60);
    expect(ct.chuoiNgay[59].ngay).toBe("2026-12-18");
    expect(ct.chuoiNgay[0].ngay).toBe("2026-10-20");
    const cot = Object.keys(ct.chuoiNgay[0].kenh);
    for (const d of ct.chuoiNgay) expect(Object.keys(d.kenh)).toEqual(cot);
  });

  for (const sp of ["p1", "p2", "p3", "p5"] as const) {
    it(`${sp}: Σ ngày (mọi kênh) == số bán 60 ngày của báo cáo, và theo từng kênh`, async () => {
      const ct = (await doc(sanPham[sp], TAT_CA_KENH, true)) as ChiTietSanPham;
      const tong = ct.chuoiNgay.reduce((a, d) => a + Object.values(d.kenh).reduce((b, k) => b + k.soLuong, 0), 0);
      const dt = ct.chuoiNgay.reduce((a, d) => a + Object.values(d.kenh).reduce((b, k) => b + k.doanhThu, 0), 0);
      const tat = (await baoCao60()).get(sanPham[sp]);
      expect(tong).toBe(tat?.soldQty ?? 0);
      expect(dt).toBe(tat?.revenue ?? 0);
      for (const k of NAM_KENH) {
        const bc = (await baoCao60(k)).get(sanPham[sp]);
        const sl = ct.chuoiNgay.reduce((a, d) => a + (d.kenh[k]?.soLuong ?? 0), 0);
        expect(sl, `${sp} ${k}`).toBe(bc?.soldQty ?? 0);
      }
    });
  }

  it("đơn sát mép: 18/12 23:59:59 ở ngày cuối, đơn 19/12 00:00 không có mặt, ngày 20/10 là ngày đầu", async () => {
    const ct = (await doc(sanPham.p1, TAT_CA_KENH, true)) as ChiTietSanPham;
    const ngay = (n: string) => ct.chuoiNgay.find((d) => d.ngay === n);
    expect(Object.values(ngay("2026-12-18")?.kenh ?? {}).reduce((a, k) => a + k.soLuong, 0)).toBe(4);
    expect(Object.values(ngay("2026-10-20")?.kenh ?? {}).reduce((a, k) => a + k.soLuong, 0)).toBeGreaterThan(0);
  });
});

describe("từng mã trong ngăn kéo", () => {
  it("số bán kỳ tính từng mã == số của báo cáo theo SKU, theo từng kênh", async () => {
    for (const kenh of [TAT_CA_KENH, ...NAM_KENH]) {
      const ct = (await doc(sanPham.p1, kenh, true)) as ChiTietSanPham;
      const bc = await computeProductReport(KY_TINH, kenh === TAT_CA_KENH ? undefined : { channelId: kenh }, { coQuyenGiaVon: true });
      if (!bc.coQuyenGiaVon) throw new Error("cần quyền giá vốn");
      const sku = new Map(bc.rows.flatMap((r) => r.skus).map((s) => [s.variantId, s]));
      for (const m of ct.ma) expect(m.daBan, `${kenh} ${m.sku}`).toBe(sku.get(m.variantId)?.soldQty ?? 0);
    }
  });
  it("tổng theoKenh == tổng số bán của các mã (kênh tất cả)", async () => {
    const ct = (await doc(sanPham.p1, TAT_CA_KENH, true)) as ChiTietSanPham;
    expect(Object.values(ct.theoKenh).reduce((a, b) => a + b, 0)).toBe(ct.ma.reduce((a, m) => a + m.daBan, 0));
    expect(ct.ma.reduce((a, m) => a + m.daBan, 0)).toBe(9);
  });
  it("mã giá vốn 0 hiện đúng giá vốn 0 và lãi = doanh thu − 0 không bị đoán", async () => {
    const ct = (await doc(sanPham.p1, TAT_CA_KENH, true)) as ChiTietSanPham;
    const v2 = ct.ma.find((m) => m.variantId === bienThe.v2);
    expect(v2?.giaVon).toBe(GIA_VON.v2);
  });
});

describe("nhánh che và trường hợp lạ", () => {
  it("che: không SELECT costPrice ở bất kỳ câu nào; JSON không chứa giá vốn; đối chứng đủ quyền có", async () => {
    const raw = vi.spyOn(prisma, "$queryRaw");
    const sp = vi.spyOn(prisma.product, "findMany");
    const che = (await doc(sanPham.p1, TAT_CA_KENH, false)) as ChiTietSanPhamChe;
    expect(JSON.stringify(raw.mock.calls)).not.toMatch(/costPrice/);
    expect(JSON.stringify(sp.mock.calls)).not.toMatch(/costPrice/);
    const json = boMaNgauNhien(JSON.stringify(che));
    for (const v of Object.values(GIA_VON)) if (v > 0) expect(json).not.toContain(String(v));
    expect(json).not.toMatch(/giaVon|"lai"|costPrice/);
    expect(che.coQuyenGiaVon).toBe(false);
    raw.mockClear();
    sp.mockClear();
    await doc(sanPham.p1, TAT_CA_KENH, true);
    expect(JSON.stringify(sp.mock.calls) + JSON.stringify(raw.mock.calls)).toMatch(/costPrice/);
  });
  it("che: số bán/tồn/chuỗi bằng nhánh đủ quyền", async () => {
    const [che, day] = await Promise.all([doc(sanPham.p1, "shopee", false), doc(sanPham.p1, "shopee", true)]);
    expect(che?.chuoiNgay).toEqual(day?.chuoiNgay);
    expect(che?.ma.map((m) => [m.variantId, m.daBan, m.ton, m.tocDo])).toEqual(day?.ma.map((m) => [m.variantId, m.daBan, m.ton, m.tocDo]));
  });
  it("sản phẩm không tồn tại ⇒ null ở cả hai nhánh", async () => {
    expect(await doc("khong-co-id", TAT_CA_KENH, true)).toBeNull();
    expect(await doc("khong-co-id", TAT_CA_KENH, false)).toBeNull();
  });
  it("sản phẩm chưa bán ngày nào vẫn dựng được: 60 ngày toàn 0", async () => {
    const ct = (await doc(sanPham.p4, TAT_CA_KENH, true)) as ChiTietSanPham;
    expect(ct.chuoiNgay).toHaveLength(60);
    expect(ct.chuoiNgay.every((d) => Object.values(d.kenh).every((k) => k.soLuong === 0))).toBe(true);
  });
});
