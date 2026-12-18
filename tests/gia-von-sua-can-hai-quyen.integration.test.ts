import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("./helpers/nguoi-dung-gia");
  return {
    ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
    docNguoiDungPhien: vi.fn(async () => nguoiDungGia()),
  };
});
// `ghiNhatKy` chạy BẢN THẬT; ca "nhật ký hỏng ⇒ không lưu" ép nó ném một lần.
vi.mock("@/lib/nhat-ky/ghi-nhat-ky", async (goc) => {
  const that = await goc<typeof import("@/lib/nhat-ky/ghi-nhat-ky")>();
  return { ...that, ghiNhatKy: vi.fn(that.ghiNhatKy) };
});

import { importCostPrices, previewCostImport } from "@/lib/actions/cost-price";
import { luuGiaVonVaNguongSanPham } from "@/lib/actions/luu-gia-von-nguong-san-pham";
import { ghiNhatKy } from "@/lib/nhat-ky/ghi-nhat-ky";
import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { nguoiDungGia } from "./helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "./helpers/test-db";

/**
 * Sửa giá vốn đòi `san-pham:sua` ∧ `gia-von-loi-nhuan:xem`; sửa NGƯỠNG TỒN chỉ đòi `san-pham:sua`
 * (ngưỡng không phải dữ liệu giá vốn — không được mở rộng hạn chế). Kiểm TRÊN CÙNG MỘT tài khoản để
 * không có chuyện hai ca xanh nhờ hai bộ quyền khác nhau. Đường sửa tay là `luuGiaVonVaNguongSanPham`
 * (ngăn kéo Sản phẩm, một lô = một sản phẩm); đường nhập file là `importCostPrices`/`previewCostImport`.
 */
const GIA_GOC = 50_000;
const staff = (id: string, quyen: Quyen[]) => nguoiDungGia({ id, role: "STAFF", quyen: new Set(quyen) });
const SUA_KHONG_GIA_VON = staff("staff-sp-khong-gia-von", ["san-pham:xem", "san-pham:sua"]);
const GIA_VON_KHONG_SUA = staff("staff-gia-von-khong-sua", ["san-pham:xem", "gia-von-loi-nhuan:xem"]);
const DU_HAI_QUYEN = staff("staff-du-hai-quyen", ["san-pham:xem", "san-pham:sua", "gia-von-loi-nhuan:xem"]);

let productId = "";
let variantId = "";

const bienThe = () => prisma.variant.findUniqueOrThrow({ where: { id: variantId } });
const nhatKy = (hanhDong: string) => prisma.auditLog.findMany({ where: { hanhDong }, orderBy: { thoiDiem: "asc" } });
/** Lô sửa giá vốn của mã thử (số gốc = giá đang có). */
const loGiaVon = (costPrice: number) => ({ productId, dong: [{ variantId, costPrice, costPriceGoc: GIA_GOC }] });
/** Lô chỉ sửa ngưỡng (gốc = mặc định `null`). */
const loNguong = (lowStockThreshold: number) => ({ productId, dong: [{ variantId, lowStockThreshold, lowStockThresholdGoc: null }] });

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  const sp = await prisma.product.create({ data: { pancakeId: "p-gv-quyen", name: "Váy thử", syncedAt: new Date() } });
  const bt = await prisma.variant.create({
    data: { pancakeId: "v-gv-quyen", productId: sp.id, sku: "SKU-GV-QUYEN", label: "M", costPrice: GIA_GOC, syncedAt: new Date() },
  });
  productId = sp.id;
  variantId = bt.id;
  vi.mocked(docNguoiDungPhien).mockReset().mockResolvedValue(nguoiDungGia());
});

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("cùng một tài khoản san-pham:sua KHÔNG xem giá vốn", () => {
  beforeEach(() => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(SUA_KHONG_GIA_VON);
  });

  it("sửa ngưỡng tồn ⇒ OK + NGUONG_TON_SUA (một dòng cấp sản phẩm, chỉ có số dòng)", async () => {
    const kq = await luuGiaVonVaNguongSanPham(loNguong(4));
    expect(kq).toEqual({ ok: true, data: { soMaDoiGiaVon: 0, soMaDoiNguong: 1, dong: [{ variantId, lowStockThreshold: 4 }] } });

    expect((await bienThe()).lowStockThreshold).toBe(4);
    expect(await nhatKy("NGUONG_TON_SUA")).toEqual([
      expect.objectContaining({ ketQua: "OK", actorId: SUA_KHONG_GIA_VON.id, doiTuongLoai: "Product", doiTuongId: productId, ghiChu: { soDong: 1 } }),
    ]);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
  });

  it("lô có giá vốn ⇒ KHONG_CO_QUYEN + TU_CHOI_QUYEN, giá vốn không đổi và kết quả không lộ giá đang có", async () => {
    const r = await luuGiaVonVaNguongSanPham(loGiaVon(99_000));

    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(JSON.stringify(r)).not.toContain(String(GIA_GOC));
    expect((await bienThe()).costPrice).toBe(GIA_GOC);
    expect(await nhatKy("TU_CHOI_QUYEN")).toEqual([
      expect.objectContaining({ ketQua: "LOI", actorId: SUA_KHONG_GIA_VON.id, ghiChu: { quyenThieu: "gia-von-loi-nhuan:xem" } }),
    ]);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
  });

  it("lô lẫn giá vốn + ngưỡng ⇒ từ chối CẢ lô (ngưỡng lẻ cũng không được lưu)", async () => {
    const r = await luuGiaVonVaNguongSanPham({
      productId,
      dong: [{ variantId, costPrice: 99_000, costPriceGoc: GIA_GOC, lowStockThreshold: 7, lowStockThresholdGoc: null }],
    });

    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    const b = await bienThe();
    expect(b.costPrice).toBe(GIA_GOC);
    expect(b.lowStockThreshold).toBeNull();
    expect(await nhatKy("NGUONG_TON_SUA")).toEqual([]);
  });

  it("giá vốn sai hình dạng (chuỗi, âm) vẫn nhận KHONG_CO_QUYEN + một dòng nhật ký từ chối, không lọt xuống lỗi hình dạng", async () => {
    const r = await luuGiaVonVaNguongSanPham({ productId, dong: [{ variantId, costPrice: "abc", costPriceGoc: GIA_GOC }] } as never);

    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await nhatKy("TU_CHOI_QUYEN")).toHaveLength(1);
  });

  it.each([
    ["importCostPrices", () => importCostPrices([{ sku: "SKU-GV-QUYEN", costPrice: 99_000, lowStockThreshold: null }])],
    ["previewCostImport", () => previewCostImport([{ sku: "SKU-GV-QUYEN", costPrice: 99_000, lowStockThreshold: null }])],
  ] as const)("%s ⇒ KHONG_CO_QUYEN + TU_CHOI_QUYEN (thiếu xem giá vốn), giá vốn không đổi", async (_ten, goi) => {
    const r = await goi();

    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    // Bước xem trước KHÔNG được lộ giá vốn đang có qua bảng so sánh.
    expect(JSON.stringify(r)).not.toContain(String(GIA_GOC));
    expect((await bienThe()).costPrice).toBe(GIA_GOC);
    expect(await nhatKy("TU_CHOI_QUYEN")).toEqual([
      expect.objectContaining({ ketQua: "LOI", actorId: SUA_KHONG_GIA_VON.id, ghiChu: { quyenThieu: "gia-von-loi-nhuan:xem" } }),
    ]);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
  });
});

it("xem được giá vốn mà KHÔNG san-pham:sua ⇒ cả sửa giá vốn lẫn sửa ngưỡng bị từ chối vì thiếu san-pham:sua", async () => {
  vi.mocked(docNguoiDungPhien).mockResolvedValue(GIA_VON_KHONG_SUA);

  expect(await luuGiaVonVaNguongSanPham(loGiaVon(99_000))).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
  expect(await luuGiaVonVaNguongSanPham(loNguong(3))).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });

  const b = await bienThe();
  expect(b.costPrice).toBe(GIA_GOC);
  expect(b.lowStockThreshold).toBeNull();
  expect((await nhatKy("TU_CHOI_QUYEN")).map((d) => d.ghiChu)).toEqual([
    { quyenThieu: "san-pham:sua" },
    { quyenThieu: "san-pham:sua" },
  ]);
});

describe("đủ cả hai quyền ⇒ sửa + nhật ký đúng mã", () => {
  beforeEach(() => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(DU_HAI_QUYEN);
  });

  it("sửa giá vốn một lô, rồi import file ⇒ GIA_VON_SUA ×1 (cấp sản phẩm) + GIA_VON_IMPORT", async () => {
    const kq = await luuGiaVonVaNguongSanPham(loGiaVon(61_000));
    expect(kq).toMatchObject({ ok: true, data: { soMaDoiGiaVon: 1, soMaDoiNguong: 0 } });
    expect((await bienThe()).costPrice).toBe(61_000);

    const imp = await importCostPrices([{ sku: "SKU-GV-QUYEN", costPrice: 63_000, lowStockThreshold: null }]);
    expect(imp.ok && imp.data.updatedVariants).toBe(1);

    expect((await bienThe()).costPrice).toBe(63_000);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([
      expect.objectContaining({ actorId: DU_HAI_QUYEN.id, doiTuongLoai: "Product", doiTuongId: productId, ghiChu: { soDong: 1 } }),
    ]);
    expect(await nhatKy("GIA_VON_IMPORT")).toEqual([expect.objectContaining({ ketQua: "OK", ghiChu: { soDong: 1 } })]);
  });

  it("mảng import vượt trần 5000 dòng ⇒ báo lỗi validate, không ghi gì", async () => {
    const quaTran = Array.from({ length: 5001 }, (_, i) => ({ sku: `SKU-TRAN-${i}`, costPrice: 1_000, lowStockThreshold: null }));

    expect(await previewCostImport(quaTran)).toMatchObject({ ok: false, error: "Dữ liệu import không hợp lệ" });
    expect(await importCostPrices(quaTran)).toMatchObject({ ok: false, error: "Dữ liệu import không hợp lệ" });
    expect((await bienThe()).costPrice).toBe(GIA_GOC);
    expect(await nhatKy("GIA_VON_IMPORT")).toEqual([]);
  });

  it("mã không thuộc sản phẩm (sản phẩm lạ / biến thể lạ) ⇒ báo lỗi, KHÔNG có dòng nhật ký 'đã sửa'", async () => {
    const spLa = await luuGiaVonVaNguongSanPham({ productId: "khong-ton-tai", dong: [{ variantId, costPrice: 1_000, costPriceGoc: GIA_GOC }] });
    const maLa = await luuGiaVonVaNguongSanPham({ productId, dong: [{ variantId: "khong-ton-tai", costPrice: 1_000, costPriceGoc: GIA_GOC }] });

    expect(spLa.ok).toBe(false);
    expect(maLa).toMatchObject({ ok: false, error: "Có mã không thuộc sản phẩm này — chưa lưu gì, tải lại trang" });
    expect((await bienThe()).costPrice).toBe(GIA_GOC);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
  });

  it("mã không tồn tại ⇒ cùng câu 'không thuộc sản phẩm' cho cả giá vốn lẫn ngưỡng (không đội lốt lỗi hệ thống)", async () => {
    const cau = { ok: false, error: "Có mã không thuộc sản phẩm này — chưa lưu gì, tải lại trang" };
    expect(await luuGiaVonVaNguongSanPham({ productId, dong: [{ variantId: "khong-ton-tai", costPrice: 1_000, costPriceGoc: 0 }] })).toEqual(cau);
    expect(await luuGiaVonVaNguongSanPham({ productId, dong: [{ variantId: "khong-ton-tai", lowStockThreshold: 2, lowStockThresholdGoc: null }] })).toEqual(cau);
  });

  it("lỗi hệ thống KHÁC (nhật ký hỏng) ⇒ KHÔNG đội lốt 'không thuộc sản phẩm', có log server, không ghi gì", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(ghiNhatKy).mockRejectedValueOnce(new Error("nhat-ky-hong"));
    try {
      const gia = await luuGiaVonVaNguongSanPham(loGiaVon(70_000));

      expect(gia).toEqual({ ok: false, error: "Không lưu được giá vốn/ngưỡng — lỗi hệ thống, thử lại sau." });
      expect(log).toHaveBeenCalledTimes(1);
      expect((await bienThe()).costPrice).toBe(GIA_GOC);
    } finally {
      log.mockRestore();
    }
  });

  it("nhật ký ném ⇒ giá vốn không đổi (cùng transaction), cả đường sửa tay lẫn import", async () => {
    vi.mocked(ghiNhatKy).mockRejectedValueOnce(new Error("nhat-ky-hong")).mockRejectedValueOnce(new Error("nhat-ky-hong"));

    expect((await luuGiaVonVaNguongSanPham(loGiaVon(70_000))).ok).toBe(false);
    expect((await importCostPrices([{ sku: "SKU-GV-QUYEN", costPrice: 71_000, lowStockThreshold: null }])).ok).toBe(false);

    expect((await bienThe()).costPrice).toBe(GIA_GOC);
  });
});
