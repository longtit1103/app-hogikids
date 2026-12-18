import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Người gọi GIẢ cho cổng route + cookie kỳ giả (route test không có request thật).
vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn(async () => null) };
});
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: vi.fn(async () => null) }));

import { GET as dienNhanh } from "@/app/api/san-pham/dien-nhanh/route";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { docDanhSachDienNhanh } from "@/lib/san-pham/doc/doc-danh-sach-dien-nhanh";
import { docMaDaBanThieuGiaVon } from "@/lib/san-pham/doc/doc-ma-da-ban-thieu-gia-von";
import { timSanPhamTheoSku } from "@/lib/san-pham/doc/tim-san-pham-theo-sku";

import { seedReference, truncateBusinessTables } from "./helpers/test-db";
import { ACTOR_API_SAN_PHAM, NGUOI_DAY_DU, nguoiThieuGiaVon, req } from "./san-pham/ho-tro-api-san-pham";
import { donSoLieuSanPham, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./san-pham/seed-so-lieu-san-pham";

/**
 * `GET /api/san-pham/dien-nhanh` (danh sách mã thiếu giá vốn của màn Điền nhanh) + loader của nó + tra SKU → sản phẩm.
 * Danh sách chính là thông tin giá vốn (lọc `costPrice = 0`) ⇒ thiếu `san-pham:sua` HOẶC thiếu `gia-von-loi-nhuan:xem`
 * đều bị TỪ CHỐI 403, không bao giờ trả mảng rỗng lặng lẽ.
 */

let sanPham: IdSanPham;
let bienThe: IdBienThe;
const KY_URL = "tu=2026-12-01&den=2026-12-18";
const goi = (qs = KY_URL) => dienNhanh(req(`/api/san-pham/dien-nhanh?${qs}`));
const nhatKy = (hanhDong: string) => prisma.auditLog.findMany({ where: { actorId: ACTOR_API_SAN_PHAM, hanhDong } });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await seedReference();
  await truncateBusinessTables();
  ({ sanPham, bienThe } = await seedSoLieuSanPham());
}, 60_000);
beforeEach(async () => {
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  vi.mocked(docLuaChonDaLuu).mockResolvedValue(null);
});
afterAll(async () => {
  vi.useRealTimers();
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

describe("cổng quyền của route Điền nhanh", () => {
  it("chưa đăng nhập ⇒ 401", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(null);
    expect((await goi()).status).toBe(401);
  });

  it("chỉ có san-pham:xem (không sửa, không giá vốn) ⇒ 403 + TU_CHOI_QUYEN, không mảng", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["san-pham:xem"]));
    const r = await goi();
    expect(r.status).toBe(403);
    const json = await r.json();
    expect(Array.isArray(json)).toBe(false);
    expect(json).toEqual({ error: expect.any(String), code: "KHONG_CO_QUYEN" });
    expect(await nhatKy("TU_CHOI_QUYEN")).toHaveLength(1);
  });

  it("có san-pham:sua nhưng THIẾU gia-von-loi-nhuan:xem ⇒ 403 (không trả danh sách rỗng) + TU_CHOI_QUYEN", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["san-pham:xem", "san-pham:sua"]));
    const r = await goi();
    expect(r.status).toBe(403);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    const json = await r.json();
    expect(json).toEqual({ error: expect.any(String), code: "KHONG_CO_QUYEN" });
    expect(await nhatKy("TU_CHOI_QUYEN")).toHaveLength(1);
  });

  it("chủ shop ⇒ 200, no-store, mảng", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(NGUOI_DAY_DU);
    const r = await goi();
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(Array.isArray(await r.json())).toBe(true);
  });
});

describe("danh sách Điền nhanh", () => {
  it("đúng tập mã costPrice = 0 (cả mã chưa bán), mỗi dòng đủ trường", async () => {
    const ds = await docDanhSachDienNhanh(KY_TINH);
    expect(new Set(ds.map((d) => d.variantId))).toEqual(new Set([bienThe.v2, bienThe.v6]));
    for (const d of ds) {
      expect(Object.keys(d).sort()).toEqual(["daBan", "giaBan", "nhan", "productId", "sku", "tenSanPham", "variantId"]);
      expect(Number.isInteger(d.daBan)).toBe(true);
    }
    expect(ds.find((d) => d.variantId === bienThe.v2)?.productId).toBe(sanPham.p1);
  });

  it("mã có daBan > 0 trùng ĐÚNG tập (và số cái) của thẻ việc 'đã bán chưa có giá vốn' cùng kỳ", async () => {
    const ds = await docDanhSachDienNhanh(KY_TINH);
    const theViec = await docMaDaBanThieuGiaVon(KY_TINH);
    expect(theViec.length).toBeGreaterThan(0);
    expect(Object.fromEntries(ds.filter((d) => d.daBan > 0).map((d) => [d.variantId, d.daBan]))).toEqual(
      Object.fromEntries(theViec.map((m) => [m.variantId, m.daBan])),
    );
  });

  it("sắp daBan giảm dần (mã chưa bán nằm cuối)", async () => {
    const ds = await docDanhSachDienNhanh(KY_TINH);
    const ban = ds.map((d) => d.daBan);
    expect(ban).toEqual([...ban].sort((a, b) => b - a));
  });

  it("MỘT câu SQL cho cả danh sách, không đọc từng sản phẩm (không N+1)", async () => {
    const raw = vi.spyOn(prisma, "$queryRaw");
    const findMany = vi.spyOn(prisma.variant, "findMany");
    const findFirst = vi.spyOn(prisma.variant, "findFirst");
    try {
      await docDanhSachDienNhanh(KY_TINH);
      expect(raw).toHaveBeenCalledTimes(1);
      expect(findMany).not.toHaveBeenCalled();
      expect(findFirst).not.toHaveBeenCalled();
    } finally {
      raw.mockRestore();
      findMany.mockRestore();
      findFirst.mockRestore();
    }
  });

  it("kỳ không có đơn ⇒ vẫn đủ mã thiếu giá vốn nhưng daBan = 0", async () => {
    const ds = await docDanhSachDienNhanh({ from: new Date(2020, 0, 1), to: new Date(2020, 0, 2) });
    expect(new Set(ds.map((d) => d.variantId))).toEqual(new Set([bienThe.v2, bienThe.v6]));
    expect(ds.every((d) => d.daBan === 0)).toBe(true);
  });

  it("route trả đúng nội dung loader theo kỳ trong URL", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(NGUOI_DAY_DU);
    const json = await (await goi()).json();
    expect(json).toEqual(await docDanhSachDienNhanh(KY_TINH));
  });
});

describe("tra SKU → sản phẩm duy nhất", () => {
  it("SKU khớp đúng một sản phẩm (không phân hoa thường, bỏ khoảng trắng đầu/cuối) ⇒ id sản phẩm", async () => {
    expect(await timSanPhamTheoSku("GB-1")).toBe(sanPham.p2);
    expect(await timSanPhamTheoSku("  gb-1 ")).toBe(sanPham.p2);
  });

  it("SKU trùng ở hai sản phẩm khác nhau ⇒ null (không mở nhầm sản phẩm); hai mã cùng SKU trong MỘT sản phẩm vẫn ra sản phẩm đó", async () => {
    const trung = await prisma.variant.create({
      data: { productId: sanPham.p1, pancakeId: "SP-P1-VTRUNG-SKU", label: "Cỡ trùng SKU", sku: "gb-1", costPrice: 0, stock: 0, sellPrice: 1, syncedAt: new Date() },
    });
    try {
      expect(await timSanPhamTheoSku("GB-1")).toBeNull();
    } finally {
      await prisma.variant.delete({ where: { id: trung.id } });
    }
    const cungSanPham = await prisma.variant.create({
      data: { productId: sanPham.p2, pancakeId: "SP-P2-VTRUNG-SKU", label: "Cỡ cùng sản phẩm", sku: "gb-1", costPrice: 0, stock: 0, sellPrice: 1, syncedAt: new Date() },
    });
    try {
      expect(await timSanPhamTheoSku("GB-1")).toBe(sanPham.p2);
    } finally {
      await prisma.variant.delete({ where: { id: cungSanPham.id } });
    }
  });

  it("chuỗi con của SKU, SKU lạ, rỗng ⇒ null (không mở ngăn kéo theo phỏng đoán)", async () => {
    expect(await timSanPhamTheoSku("GB")).toBeNull();
    expect(await timSanPhamTheoSku("KHONG-CO")).toBeNull();
    expect(await timSanPhamTheoSku("")).toBeNull();
    expect(await timSanPhamTheoSku("   ")).toBeNull();
  });
});
