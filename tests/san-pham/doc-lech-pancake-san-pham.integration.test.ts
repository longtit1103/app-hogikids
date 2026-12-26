/**
 * Khối "giá vốn lệch Pancake" nạp trễ, có Bronze thật: mã lệch, mã khớp, mã Pancake chưa khai số, mã không có trong
 * Bronze; "lãi dư ít nhất" chỉ cộng mã đã bán thiếu giá vốn mà Pancake có số; lỗi nguồn ⇒ `{ ok: false }` không ném;
 * nhánh che KHÔNG chạm nguồn Pancake.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/gia-von/doc-de-xuat-gia-von", async (goc) => {
  const that = await goc<typeof import("@/lib/gia-von/doc-de-xuat-gia-von")>();
  return { ...that, docDeXuatGiaVon: vi.fn(that.docDeXuatGiaVon) };
});

import { docDeXuatGiaVon } from "@/lib/gia-von/doc-de-xuat-gia-von";
import { prisma } from "@/lib/prisma";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import { TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";
import type { DuLieuTrangSanPham, DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

import { SHOP_KHO } from "../helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { boMaNgauNhien, donSoLieuSanPham, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./seed-so-lieu-san-pham";

/** Dấu vết giá Pancake (35.000 của GA-1) hoặc khoá của khối lệch. */
const LO_GIA_PANCAKE = /35000|35\.000|laiDuItNhat|giaPancake/;

let bienThe: IdBienThe;
let sanPham: IdSanPham;

const doc = (coQuyenGiaVon: boolean): Promise<DuLieuTrangSanPhamTheoQuyen> =>
  docDuLieuSanPham({
    kyTinh: KY_TINH,
    kySoSanh: KY_SO_SANH,
    nhanKySoSanh: "cùng kỳ tháng trước",
    nhanKy: "Tháng này",
    thamSo: { ...TRANG_THAI_MAC_DINH },
    quyen: { coQuyenGiaVon },
    quyenThaoTac: { coQuyenSua: true, coQuyenXuat: true },
    now: NOW,
  });

/** Một dòng Bronze sản phẩm: mỗi biến thể `[pancakeIdBienThe, giaTrungBinh]`. */
const bronze = (externalId: string, bienTheGia: [string, number][]) =>
  prisma.rawPancakeProduct.create({
    data: {
      shopId: SHOP_KHO,
      externalId,
      payloadHash: `lech-${externalId}`,
      payload: {
        id: externalId,
        name: `Hàng ${externalId}`,
        variations: bienTheGia.map(([id, gia]) => ({ id, display_id: `SKU-${id}`, retail_price: 100_000, remain_quantity: 1, average_imported_price: gia, last_imported_price: 0 })),
      },
    },
  });

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  ({ bienThe, sanPham } = await seedSoLieuSanPham());
  // GA-1 (v1, vốn 30.017): Pancake 35.000 ⇒ LỆCH.  GB-1 (v3, vốn 12.349): Pancake đúng 12.349 ⇒ KHỚP.
  // GA-2 (v2, vốn 0, đã bán 3 cái kỳ này): Pancake 20.000 ⇒ cộng vào lãi dư.  GC-1 (v4): không có trong Bronze.
  // GD-1 (v5, vốn 25.001): Pancake chưa khai (0) ⇒ bị bỏ qua.  GE-1 (v6, vốn 0, đã bán): không có trong Bronze ⇒ không cộng.
  await bronze("SP-P1", [["SP-P1-V0", 35_000], ["SP-P1-V1", 20_000]]);
  await bronze("SP-P2", [["SP-P2-V0", 12_349]]);
  await bronze("SP-P4", [["SP-P4-V0", 0]]);
}, 60_000);

beforeEach(() => vi.mocked(docDeXuatGiaVon).mockClear());

afterAll(async () => {
  await prisma.rawPancakeProduct.deleteMany({ where: { payloadHash: { startsWith: "lech-" } } });
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

describe("có Bronze", () => {
  it("đếm đúng mã lệch, chỉ mã giá vốn > 0 mà Pancake khác; mã khớp, mã không số, mã vắng không tính", async () => {
    const d = (await doc(true)) as DuLieuTrangSanPham;
    const kq = await d.lechPancake;

    expect(kq.ok).toBe(true);
    if (!kq.ok) return;
    expect(kq.duLieu.nhom.soLuong).toBe(1);
    expect(kq.duLieu.nhom.danhSach).toEqual([sanPham.p1]);
    expect(kq.duLieu.nhom.danhSachMa).toEqual([{ sp: sanPham.p1, variantId: bienThe.v1, sku: "GA-1" }]);
  });

  it("lãi dư ít nhất = Σ (số cái đã bán kỳ này × giá Pancake) của mã đã bán thiếu giá vốn mà Pancake có số", async () => {
    const d = (await doc(true)) as DuLieuTrangSanPham;
    const kq = await d.lechPancake;
    if (!kq.ok) throw new Error("khối lệch phải tải được");

    // v2: 3 cái × 20.000. v6 (cũng thiếu giá vốn, đã bán) không có số Pancake ⇒ không cộng.
    expect(kq.duLieu.laiDuItNhat).toBe(3 * 20_000);
  });

  it("giá Pancake theo mã: chỉ mã có đề xuất mới có số; còn lại null", async () => {
    const d = (await doc(true)) as DuLieuTrangSanPham;
    const kq = await d.lechPancake;
    if (!kq.ok) throw new Error("khối lệch phải tải được");

    expect(kq.duLieu.giaPancake).toEqual({
      [bienThe.v1]: 35_000,
      [bienThe.v2]: 20_000,
      [bienThe.v3]: null, // khớp ⇒ không có đề xuất
      [bienThe.v4]: null, // không có trong Bronze
      [bienThe.v5]: null, // Pancake chưa khai số
      [bienThe.v6]: null,
    });
  });

  it("nguồn Pancake ném lỗi ⇒ { ok: false }, trang vẫn dựng được, không ném", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(docDeXuatGiaVon).mockRejectedValueOnce(new Error("bronze-hong"));
    try {
      const d = (await doc(true)) as DuLieuTrangSanPham;
      expect(d.dong.length).toBeGreaterThan(0);
      expect(await d.lechPancake).toMatchObject({ ok: false });
    } finally {
      log.mockRestore();
    }
  });
});

describe("gọi nguồn Pancake", () => {
  it("đủ quyền: gọi đúng một lần với chế độ theo-pancake", async () => {
    const d = (await doc(true)) as DuLieuTrangSanPham;
    await d.lechPancake;
    expect(vi.mocked(docDeXuatGiaVon).mock.calls).toEqual([["theo-pancake"]]);
  });

  it("nhánh che: KHÔNG gọi nguồn Pancake và kết quả không có khối lệch", async () => {
    const d = await doc(false);
    expect(vi.mocked(docDeXuatGiaVon)).not.toHaveBeenCalled();
    expect("lechPancake" in d).toBe(false);
    expect(boMaNgauNhien(JSON.stringify(d))).not.toMatch(LO_GIA_PANCAKE);
  });

  it("phép dò bỏ qua mã ngẫu nhiên chứa đúng dãy số, vẫn bắt giá lộ ở ô số, ô chữ và tên khoá", () => {
    const id = "cmxzw18350000ga2vo7et8u36";
    const do_ = (o: object) => LO_GIA_PANCAKE.test(boMaNgauNhien(JSON.stringify(o)));
    expect(do_({ id, danhSach: [id] })).toBe(false);
    expect(do_({ id, gia: 35_000 })).toBe(true);
    expect(do_({ id, chu: "Pancake 35.000 ₫" })).toBe(true);
    expect(do_({ id, laiDuItNhat: 0 })).toBe(true);
  });
});
