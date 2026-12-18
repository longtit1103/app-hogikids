/**
 * `luuGiaVonVaNguongSanPham` — quyền, ghi đúng, nhật ký không giá trị, nguyên tử, báo cáo lãi đổi đúng.
 * Phần đầu vào (H3, trần) và tranh chấp hai người ở `luu-gia-von-nguong-san-pham-dau-vao-va-tranh-chap...`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("../helpers/nguoi-dung-gia");
  return { ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()), docNguoiDungPhien: vi.fn(async () => nguoiDungGia()) };
});
vi.mock("@/lib/nhat-ky/ghi-nhat-ky", async (goc) => {
  const that = await goc<typeof import("@/lib/nhat-ky/ghi-nhat-ky")>();
  return { ...that, ghiNhatKy: vi.fn(that.ghiNhatKy) };
});
vi.mock("@/lib/backup/kiem-khong-phuc-hoi-trong-tx", async (goc) => {
  const that = await goc<typeof import("@/lib/backup/kiem-khong-phuc-hoi-trong-tx")>();
  return { ...that, kiemKhongPhucHoiTrongTx: vi.fn(that.kiemKhongPhucHoiTrongTx) };
});

import { revalidatePath } from "next/cache";

import { luuGiaVonVaNguongSanPham, type DauVaoLuuGiaVonNguong } from "@/lib/actions/luu-gia-von-nguong-san-pham";
import { LOI_DANG_PHUC_HOI } from "@/lib/backup/khoa-bao-tri";
import { LoiDangPhucHoiTrongTx, kiemKhongPhucHoiTrongTx } from "@/lib/backup/kiem-khong-phuc-hoi-trong-tx";
import { ghiNhatKy } from "@/lib/nhat-ky/ghi-nhat-ky";
import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { computeProductReport } from "@/lib/reports/product-report";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const staff = (id: string, quyen: Quyen[]) => nguoiDungGia({ id, role: "STAFF", quyen: new Set(quyen) });
const DU_QUYEN = staff("staff-du-quyen", ["san-pham:xem", "san-pham:sua", "gia-von-loi-nhuan:xem"]);
const KHONG_XEM_GIA_VON = staff("staff-khong-xem-gia-von", ["san-pham:xem", "san-pham:sua"]);

// Số lẻ, không trùng số nào khác trong DB test ⇒ dò được "giá trị lọt vào nhật ký/kết quả" bằng tìm chuỗi.
const GIA_A = 41_317;
const GIA_B = 52_903;
const GIA_MOI_A = 73_719;
const GIA_MOI_B = 88_211;

let pid = "";
let a = "";
let b = "";
let pidKhac = "";
let khac = "";

const bt = (id: string) => prisma.variant.findUniqueOrThrow({ where: { id } });
const nhatKy = (hanhDong: string) => prisma.auditLog.findMany({ where: { hanhDong }, orderBy: { thoiDiem: "asc" } });
const luu = (dong: DauVaoLuuGiaVonNguong["dong"], productId = pid) => luuGiaVonVaNguongSanPham({ productId, dong });
/** Gửi dữ liệu SAI kiểu như client độc hại/lỗi có thể gửi — vượt kiểm tra kiểu của TypeScript. */
const luuTho = (dauVao: unknown) => luuGiaVonVaNguongSanPham(dauVao as DauVaoLuuGiaVonNguong);

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  vi.mocked(revalidatePath).mockClear();
  const sp = await prisma.product.create({
    data: {
      pancakeId: "p-luu-gv",
      name: "Áo thử",
      syncedAt: new Date(),
      variants: {
        create: [
          { pancakeId: "v-luu-gv-a", sku: "LGV-A", label: "S", costPrice: GIA_A, sellPrice: 120_000, stock: 9, syncedAt: new Date() },
          { pancakeId: "v-luu-gv-b", sku: "LGV-B", label: "M", costPrice: GIA_B, lowStockThreshold: 4, sellPrice: 130_000, stock: 3, syncedAt: new Date() },
        ],
      },
    },
    include: { variants: { orderBy: { sku: "asc" } } },
  });
  pid = sp.id;
  [a, b] = sp.variants.map((v) => v.id);
  const sp2 = await prisma.product.create({
    data: {
      pancakeId: "p-luu-gv-khac",
      name: "Quần thử",
      syncedAt: new Date(),
      variants: { create: [{ pancakeId: "v-luu-gv-khac", sku: "LGV-X", label: "L", costPrice: 7_777, syncedAt: new Date() }] },
    },
    include: { variants: true },
  });
  pidKhac = sp2.id;
  khac = sp2.variants[0].id;
  vi.mocked(docNguoiDungPhien).mockReset().mockResolvedValue(DU_QUYEN);
  vi.mocked(ghiNhatKy).mockClear();
  vi.mocked(kiemKhongPhucHoiTrongTx).mockClear();
});

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  await prisma.$disconnect();
});

describe("đủ quyền: ghi đúng + nhật ký", () => {
  it("đổi giá vốn cả hai mã và ngưỡng một mã ⇒ DB đúng, hai dòng nhật ký chỉ có số dòng, trả số mới", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A, lowStockThreshold: 6, lowStockThresholdGoc: null },
      { variantId: b, costPrice: GIA_MOI_B, costPriceGoc: GIA_B },
    ]);

    expect(r).toEqual({
      ok: true,
      data: {
        soMaDoiGiaVon: 2,
        soMaDoiNguong: 1,
        dong: [
          { variantId: a, costPrice: GIA_MOI_A, lowStockThreshold: 6 },
          { variantId: b, costPrice: GIA_MOI_B, lowStockThreshold: 4 },
        ],
      },
    });
    expect(await bt(a)).toMatchObject({ costPrice: GIA_MOI_A, lowStockThreshold: 6 });
    expect(await bt(b)).toMatchObject({ costPrice: GIA_MOI_B, lowStockThreshold: 4 });
    expect(await nhatKy("GIA_VON_SUA")).toEqual([
      expect.objectContaining({ ketQua: "OK", actorId: DU_QUYEN.id, doiTuongLoai: "Product", doiTuongId: pid, ghiChu: { soDong: 2 } }),
    ]);
    expect(await nhatKy("NGUONG_TON_SUA")).toEqual([expect.objectContaining({ ketQua: "OK", doiTuongLoai: "Product", doiTuongId: pid, ghiChu: { soDong: 1 } })]);
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0]).sort()).toEqual(["/don-hang", "/san-pham", "/ton-kho"]);
  });

  it("nhật ký KHÔNG chứa giá trị giá vốn/ngưỡng (cả cũ lẫn mới), ở bất kỳ cột nào", async () => {
    await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A, lowStockThreshold: 12_345, lowStockThresholdGoc: null }]);
    const json = JSON.stringify(await prisma.auditLog.findMany());
    for (const so of [GIA_A, GIA_MOI_A, 12_345]) expect(json).not.toContain(String(so));
  });

  it("chỉ ghi đúng cột đổi: mọi cột khác của Variant, Expense, CashMovement giữ nguyên", async () => {
    const [truoc, chiPhi, dongTien] = [await bt(a), await prisma.expense.count(), await prisma.cashMovement.count()];
    await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }]);
    const sau = await bt(a);
    expect({ ...sau, costPrice: truoc.costPrice }).toEqual(truoc);
    expect(sau.costPrice).toBe(GIA_MOI_A);
    expect(await bt(b)).toMatchObject({ costPrice: GIA_B, lowStockThreshold: 4 });
    expect([await prisma.expense.count(), await prisma.cashMovement.count()]).toEqual([chiPhi, dongTien]);
  });

  it("chỉ đổi ngưỡng ⇒ chỉ một dòng NGUONG_TON_SUA, không có GIA_VON_SUA", async () => {
    await luu([{ variantId: b, lowStockThreshold: null, lowStockThresholdGoc: 4 }]);
    expect((await bt(b)).lowStockThreshold).toBeNull();
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
    expect(await nhatKy("NGUONG_TON_SUA")).toHaveLength(1);
  });
});

describe("thiếu quyền xem giá vốn", () => {
  beforeEach(() => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(KHONG_XEM_GIA_VON);
  });

  it("lô có costPrice ⇒ KHONG_CO_QUYEN, DB không đổi (cả ngưỡng đi cùng lô), TU_CHOI_QUYEN, không lộ giá vốn", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A },
      { variantId: b, lowStockThreshold: 9, lowStockThresholdGoc: 4 },
    ]);

    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(JSON.stringify(r)).not.toContain(String(GIA_A));
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A });
    expect(await bt(b)).toMatchObject({ lowStockThreshold: 4 });
    expect(await nhatKy("TU_CHOI_QUYEN")).toEqual([expect.objectContaining({ ketQua: "LOI", ghiChu: { quyenThieu: "gia-von-loi-nhuan:xem" } })]);
    expect(await nhatKy("GIA_VON_SUA")).toEqual([]);
    expect(await nhatKy("NGUONG_TON_SUA")).toEqual([]);
  });

  it("chỉ sửa ngưỡng ⇒ ghi được; kết quả không có số giá vốn nào", async () => {
    const r = await luu([{ variantId: a, lowStockThreshold: 8, lowStockThresholdGoc: null }]);

    expect(r).toEqual({ ok: true, data: { soMaDoiGiaVon: 0, soMaDoiNguong: 1, dong: [{ variantId: a, lowStockThreshold: 8 }] } });
    expect((await bt(a)).lowStockThreshold).toBe(8);
    const json = JSON.stringify(r);
    for (const so of [GIA_A, GIA_B]) expect(json).not.toContain(String(so));
    expect(await nhatKy("NGUONG_TON_SUA")).toHaveLength(1);
  });

  it("không có san-pham:sua ⇒ từ chối dù xem được giá vốn", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(staff("chi-xem", ["san-pham:xem", "gia-von-loi-nhuan:xem"]));
    expect(await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }])).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await luu([{ variantId: a, lowStockThreshold: 3, lowStockThresholdGoc: null }])).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A, lowStockThreshold: null });
  });
});

describe("variantId và dòng không đổi", () => {
  it("mã của sản phẩm khác ⇒ từ chối CẢ lô, không dòng nào đổi, không nhật ký", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A },
      { variantId: khac, costPrice: GIA_MOI_B, costPriceGoc: 7_777 },
    ]);

    expect(r).toMatchObject({ ok: false });
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A });
    expect(await bt(khac)).toMatchObject({ costPrice: 7_777 });
    expect(await prisma.auditLog.count({ where: { hanhDong: { in: ["GIA_VON_SUA", "NGUONG_TON_SUA"] } } })).toBe(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("mã không tồn tại ⇒ từ chối cả lô; productId lạ ⇒ từ chối", async () => {
    expect(await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }, { variantId: "khong-co", costPrice: 1, costPriceGoc: 0 }])).toMatchObject({ ok: false });
    expect(await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }], "san-pham-la")).toMatchObject({ ok: false });
    expect(await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }], pidKhac)).toMatchObject({ ok: false });
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A });
  });

  it("trùng variantId trong lô ⇒ từ chối, DB không đổi", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A },
      { variantId: a, costPrice: GIA_MOI_B, costPriceGoc: GIA_A },
    ]);
    expect(r).toMatchObject({ ok: false, error: "Có mã xuất hiện hai lần trong lượt lưu" });
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A });
  });

  it("dòng giá trị bằng số hiện có không bị ghi: soMaDoi đúng, nhật ký chỉ đếm dòng đổi thật", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_A, costPriceGoc: GIA_A }, // không đổi
      { variantId: b, costPrice: GIA_MOI_B, costPriceGoc: GIA_B, lowStockThreshold: 4, lowStockThresholdGoc: 4 }, // chỉ giá vốn đổi
    ]);

    expect(r).toMatchObject({ ok: true, data: { soMaDoiGiaVon: 1, soMaDoiNguong: 0 } });
    expect(await nhatKy("GIA_VON_SUA")).toEqual([expect.objectContaining({ ghiChu: { soDong: 1 } })]);
    expect(await nhatKy("NGUONG_TON_SUA")).toEqual([]);
  });

  it("lô không đổi gì ⇒ thành công, 0 mã đổi, không nhật ký, không làm mới màn hình", async () => {
    const r = await luu([
      { variantId: a, costPrice: GIA_A, costPriceGoc: GIA_A },
      { variantId: b, lowStockThreshold: 4, lowStockThresholdGoc: 4 },
    ]);

    expect(r).toEqual({
      ok: true,
      data: { soMaDoiGiaVon: 0, soMaDoiNguong: 0, dong: [{ variantId: a, costPrice: GIA_A, lowStockThreshold: null }, { variantId: b, lowStockThreshold: 4 }] },
    });
    expect(await prisma.auditLog.count({ where: { hanhDong: { in: ["GIA_VON_SUA", "NGUONG_TON_SUA"] } } })).toBe(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("nguyên tử và phục hồi", () => {
  const khongDoi = async () => {
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A, lowStockThreshold: null });
    expect(await bt(b)).toMatchObject({ costPrice: GIA_B, lowStockThreshold: 4 });
    expect(await prisma.auditLog.count({ where: { hanhDong: { in: ["GIA_VON_SUA", "NGUONG_TON_SUA"] } } })).toBe(0);
  };
  const loDoiCaHai = () => [
    { variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A, lowStockThreshold: 7, lowStockThresholdGoc: null },
    { variantId: b, costPrice: GIA_MOI_B, costPriceGoc: GIA_B },
  ];

  it("nhật ký ném ở dòng thứ hai (sau khi đã UPDATE) ⇒ không dòng nào đổi, không dòng nhật ký, lỗi chung không lộ chi tiết", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const that = vi.mocked(ghiNhatKy).getMockImplementation();
    vi.mocked(ghiNhatKy).mockImplementationOnce(that!).mockRejectedValueOnce(new Error("chi-tiet-ha-tang-bi-mat"));
    try {
      const r = await luu(loDoiCaHai());
      expect(r).toEqual({ ok: false, error: "Không lưu được giá vốn/ngưỡng — lỗi hệ thống, thử lại sau." });
      expect(JSON.stringify(r)).not.toContain("chi-tiet-ha-tang-bi-mat");
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
    await khongDoi();
  });

  it.each([
    ["ngay sau khoá dòng", 1],
    ["sau lượt UPDATE đầu", 2],
    ["sau lượt UPDATE cuối", 3],
    ["ngay trước COMMIT (đã UPDATE + ghi nhật ký)", 4],
  ])("cờ phục hồi bật %s ⇒ LOI_DANG_PHUC_HOI, cuộn lại hoàn toàn", async (_ten, lanGoi) => {
    let dem = 0;
    vi.mocked(kiemKhongPhucHoiTrongTx).mockImplementation(() => {
      if (++dem === lanGoi) throw new LoiDangPhucHoiTrongTx();
    });
    try {
      expect(await luu(loDoiCaHai())).toEqual({ ok: false, error: LOI_DANG_PHUC_HOI });
    } finally {
      vi.mocked(kiemKhongPhucHoiTrongTx).mockReset();
    }
    await khongDoi();
  });
});

describe("lãi báo cáo đổi đúng theo giá vốn mới", () => {
  it("sau khi lưu, lãi gộp của sản phẩm = doanh thu − số cái × giá vốn mới", async () => {
    const luc = new Date("2026-12-10T05:00:00.000Z");
    await prisma.order.create({
      data: {
        pancakeId: "DH-LAI-1",
        code: "DH-LAI-1",
        channelId: "shopee",
        status: "COMPLETED",
        orderedAt: luc,
        syncedAt: luc,
        itemsTotal: 300_000,
        items: { create: [{ variantId: a, sku: "LGV-A", productName: "Áo thử", quantity: 3, unitPrice: 100_000, lineDiscount: 0 }] },
      },
    });
    const range = { from: new Date("2026-12-01T00:00:00+07:00"), to: new Date("2026-12-18T00:00:00+07:00") };
    const lai = async () => {
      const kq = await computeProductReport(range, undefined, { coQuyenGiaVon: true });
      if (!kq.coQuyenGiaVon) throw new Error("cần quyền giá vốn");
      return kq.rows.find((x) => x.productId === pid)?.grossProfit;
    };
    expect(await lai()).toBe(300_000 - 3 * GIA_A);

    await luu([{ variantId: a, costPrice: GIA_MOI_A, costPriceGoc: GIA_A }]);

    expect(await lai()).toBe(300_000 - 3 * GIA_MOI_A);
  });
});
