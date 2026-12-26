/**
 * `luuGiaVonVaNguongSanPham` — hợp đồng đầu vào (ô trống giữ số cũ, 0 là xoá, rác/null/"" không bao giờ thành 0,
 * trần, kiểu, số dòng) và tranh chấp hai người cùng lưu (so giá trị gốc trong cùng transaction, hai lượt đua nhau).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("../helpers/nguoi-dung-gia");
  return { ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()), docNguoiDungPhien: vi.fn(async () => nguoiDungGia()) };
});

import { luuGiaVonVaNguongSanPham, type DauVaoLuuGiaVonNguong } from "@/lib/actions/luu-gia-von-nguong-san-pham";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const GIA_A = 41_317;
const GIA_B = 52_903;
let pid = "";
let a = "";
let b = "";

const bt = (id: string) => prisma.variant.findUniqueOrThrow({ where: { id } });
const soNhatKy = () => prisma.auditLog.count({ where: { hanhDong: { in: ["GIA_VON_SUA", "NGUONG_TON_SUA"] } } });
const luu = (dong: DauVaoLuuGiaVonNguong["dong"]) => luuGiaVonVaNguongSanPham({ productId: pid, dong });
const luuTho = (dong: unknown[]) => luuGiaVonVaNguongSanPham({ productId: pid, dong } as DauVaoLuuGiaVonNguong);

async function khongDoiGi() {
  expect(await bt(a)).toMatchObject({ costPrice: GIA_A, lowStockThreshold: null });
  expect(await bt(b)).toMatchObject({ costPrice: GIA_B, lowStockThreshold: 4 });
  expect(await soNhatKy()).toBe(0);
}

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  const sp = await prisma.product.create({
    data: {
      pancakeId: "p-luu-gv-dv",
      name: "Áo thử",
      syncedAt: new Date(),
      variants: {
        create: [
          { pancakeId: "v-dv-a", sku: "DV-A", label: "S", costPrice: GIA_A, syncedAt: new Date() },
          { pancakeId: "v-dv-b", sku: "DV-B", label: "M", costPrice: GIA_B, lowStockThreshold: 4, syncedAt: new Date() },
        ],
      },
    },
    include: { variants: { orderBy: { sku: "asc" } } },
  });
  pid = sp.id;
  [a, b] = sp.variants.map((v) => v.id);
  vi.mocked(docNguoiDungPhien).mockReset().mockResolvedValue(nguoiDungGia());
});

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  await prisma.$disconnect();
});

describe("ô giá vốn: trống giữ số cũ, 0 xoá, rác không bao giờ thành 0", () => {
  it("không gửi costPrice (chỉ ngưỡng) ⇒ giá vốn giữ nguyên", async () => {
    expect((await luu([{ variantId: a, lowStockThreshold: 5, lowStockThresholdGoc: null }])).ok).toBe(true);
    expect(await bt(a)).toMatchObject({ costPrice: GIA_A, lowStockThreshold: 5 });
  });

  it("costPrice: undefined tường minh cũng là 'không gửi' ⇒ giữ số cũ", async () => {
    expect((await luu([{ variantId: a, costPrice: undefined, lowStockThreshold: 5, lowStockThresholdGoc: null }])).ok).toBe(true);
    expect((await bt(a)).costPrice).toBe(GIA_A);
  });

  it("gửi 0 ⇒ ghi 0 (xoá giá vốn), nhật ký có dòng", async () => {
    expect(await luu([{ variantId: a, costPrice: 0, costPriceGoc: GIA_A }])).toMatchObject({ ok: true, data: { soMaDoiGiaVon: 1 } });
    expect((await bt(a)).costPrice).toBe(0);
    expect(await prisma.auditLog.count({ where: { hanhDong: "GIA_VON_SUA" } })).toBe(1);
  });

  it.each([
    ["null", null],
    ['"" (chuỗi rỗng)', ""],
    ['"abc"', "abc"],
    ['"100" (số dạng chữ — không coerce)', "100"],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["true", true],
    ["[] / object", {}],
    ["-1", -1],
    ["1.5", 1.5],
    ["vượt trần 1.000.000.001", 1_000_000_001],
  ])("costPrice = %s ⇒ từ chối CẢ lô (kể cả dòng hợp lệ đi cùng), DB không đổi, không nhật ký", async (_ten, giaTri) => {
    const r = await luuTho([
      { variantId: b, costPrice: 1_000, costPriceGoc: GIA_B },
      { variantId: a, costPrice: giaTri, costPriceGoc: GIA_A },
    ]);

    expect(r).toMatchObject({ ok: false });
    await khongDoiGi();
  });

  it("đúng trần 1.000.000.000 được nhận", async () => {
    expect((await luu([{ variantId: a, costPrice: 1_000_000_000, costPriceGoc: GIA_A }])).ok).toBe(true);
    expect((await bt(a)).costPrice).toBe(1_000_000_000);
  });
});

describe("ngưỡng", () => {
  it("null ⇒ về mặc định (ghi NULL); số ⇒ ghi số; không gửi ⇒ giữ", async () => {
    expect((await luu([{ variantId: b, lowStockThreshold: null, lowStockThresholdGoc: 4 }])).ok).toBe(true);
    expect((await bt(b)).lowStockThreshold).toBeNull();
    expect((await luu([{ variantId: b, lowStockThreshold: 0, lowStockThresholdGoc: null }])).ok).toBe(true);
    expect((await bt(b)).lowStockThreshold).toBe(0);
    expect((await luu([{ variantId: b, costPrice: 1_000, costPriceGoc: GIA_B }])).ok).toBe(true);
    expect((await bt(b)).lowStockThreshold).toBe(0);
  });

  it.each([
    ["-1", -1],
    ["1.5", 1.5],
    ['"3"', "3"],
    ['""', ""],
    ["NaN", Number.NaN],
    ["vượt trần 1.000.001", 1_000_001],
  ])("lowStockThreshold = %s ⇒ từ chối cả lô, DB không đổi", async (_ten, giaTri) => {
    const r = await luuTho([
      { variantId: b, costPrice: 1_000, costPriceGoc: GIA_B },
      { variantId: a, lowStockThreshold: giaTri, lowStockThresholdGoc: null },
    ]);
    expect(r).toMatchObject({ ok: false });
    await khongDoiGi();
  });

  it("đúng trần 1.000.000 được nhận", async () => {
    expect((await luu([{ variantId: a, lowStockThreshold: 1_000_000, lowStockThresholdGoc: null }])).ok).toBe(true);
    expect((await bt(a)).lowStockThreshold).toBe(1_000_000);
  });
});

describe("hình dạng lô", () => {
  it("lô rỗng, quá 200 dòng, khoá lạ, không phải object ⇒ từ chối, không ném", async () => {
    expect(await luu([])).toMatchObject({ ok: false });
    const quaTran = Array.from({ length: 201 }, (_, i) => ({ variantId: `v-${i}`, lowStockThreshold: 1, lowStockThresholdGoc: null }));
    expect(await luu(quaTran)).toMatchObject({ ok: false, error: "Tối đa 200 mã mỗi lượt lưu" });
    expect(await luuTho([{ variantId: a, costPrice: 1, costPriceGoc: GIA_A, sku: "SKU-KHAC" }])).toMatchObject({ ok: false });
    expect(await luuTho([{ variantId: a, giaVon: 5 }])).toMatchObject({ ok: false });
    const khoaLaOCap1 = { productId: pid, dong: [{ variantId: a, lowStockThreshold: 3, lowStockThresholdGoc: null }], boQuaGoc: true };
    expect(await luuGiaVonVaNguongSanPham(khoaLaOCap1 as unknown as DauVaoLuuGiaVonNguong)).toMatchObject({ ok: false });
    for (const rac of [null, undefined, "x", 5, { productId: pid }, { productId: "", dong: [] }]) {
      expect(await luuGiaVonVaNguongSanPham(rac as unknown as DauVaoLuuGiaVonNguong)).toMatchObject({ ok: false });
    }
    await khongDoiGi();
  });

  it("đúng 200 dòng qua được bước kiểm đầu vào (mã không thuộc sản phẩm thì bị chặn ở bước sau, không phải vì số dòng)", async () => {
    const hai = Array.from({ length: 200 }, (_, i) => ({ variantId: `v-${i}`, lowStockThreshold: 1, lowStockThresholdGoc: null }));
    const r = await luu(hai);
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.error).not.toMatch(/Tối đa/);
  });
});

describe("hai người cùng lưu: so giá trị gốc trong cùng transaction", () => {
  it("A mở (gốc X), B lưu Y, A lưu Z với gốc X ⇒ từ chối cả lượt, DB giữ Y, chỉ nhật ký của B", async () => {
    expect(await luu([{ variantId: a, costPrice: 150_000, costPriceGoc: GIA_A }])).toMatchObject({ ok: true }); // B
    const r = await luu([
      { variantId: a, costPrice: 120_000, costPriceGoc: GIA_A }, // A, gốc cũ
      { variantId: b, costPrice: 99_000, costPriceGoc: GIA_B }, // dòng hợp lệ đi cùng cũng không được ghi
    ]);

    expect(r).toEqual({ ok: false, error: "Giá vốn đã được người khác sửa, tải lại để xem số mới", code: "DA_NGUOI_KHAC_SUA" });
    expect(await bt(a)).toMatchObject({ costPrice: 150_000 });
    expect(await bt(b)).toMatchObject({ costPrice: GIA_B });
    expect(await prisma.auditLog.count({ where: { hanhDong: "GIA_VON_SUA" } })).toBe(1);
  });

  it("đủ gốc (đã tải lại) ⇒ ghi được", async () => {
    await luu([{ variantId: a, costPrice: 150_000, costPriceGoc: GIA_A }]);
    expect(await luu([{ variantId: a, costPrice: 120_000, costPriceGoc: 150_000 }])).toMatchObject({ ok: true });
    expect((await bt(a)).costPrice).toBe(120_000);
  });

  it("thiếu giá trị gốc cho trường được sửa ⇒ từ chối đúng câu 'thiếu giá trị lúc mở', DB không đổi", async () => {
    const CAU_THIEU_GOC = "Thiếu giá trị lúc mở để so sánh, tải lại rồi lưu lại";
    expect(await luuTho([{ variantId: a, costPrice: 120_000 }])).toEqual({ ok: false, error: CAU_THIEU_GOC, field: "dong" });
    // Ngưỡng: số và null (về mặc định) đều phải kèm gốc; câu lỗi giống hệt, không rơi về câu khác.
    expect(await luuTho([{ variantId: a, lowStockThreshold: 3 }])).toEqual({ ok: false, error: CAU_THIEU_GOC, field: "dong" });
    expect(await luuTho([{ variantId: a, lowStockThreshold: null }])).toEqual({ ok: false, error: CAU_THIEU_GOC, field: "dong" });
    await khongDoiGi();
  });

  it("gốc ngưỡng lệch ⇒ từ chối bằng câu về ngưỡng; null (mặc định) và số là hai gốc khác nhau", async () => {
    // b đang có ngưỡng 4; client tưởng mặc định (null).
    expect(await luu([{ variantId: b, lowStockThreshold: 9, lowStockThresholdGoc: null }])).toEqual({
      ok: false,
      error: "Ngưỡng cảnh báo đã được người khác sửa, tải lại để xem số mới",
      code: "DA_NGUOI_KHAC_SUA",
    });
    // a đang mặc định (null); client tưởng 4.
    expect(await luu([{ variantId: a, lowStockThreshold: 9, lowStockThresholdGoc: 4 }])).toMatchObject({ ok: false, code: "DA_NGUOI_KHAC_SUA" });
    await khongDoiGi();
  });

  it("trường không được sửa không bị so gốc: sửa ngưỡng khi giá vốn đã bị người khác đổi vẫn ghi được", async () => {
    await luu([{ variantId: a, costPrice: 150_000, costPriceGoc: GIA_A }]);
    expect(await luu([{ variantId: a, lowStockThreshold: 2, lowStockThresholdGoc: null }])).toMatchObject({ ok: true });
    expect(await bt(a)).toMatchObject({ costPrice: 150_000, lowStockThreshold: 2 });
  });

  it("hai lượt chạy ĐUA NHAU cùng gốc: đúng một lượt thắng, lượt kia bị từ chối, không mất cập nhật, đúng một dòng nhật ký", async () => {
    for (let vong = 0; vong < 6; vong++) {
      await prisma.variant.update({ where: { id: a }, data: { costPrice: GIA_A } });
      await prisma.auditLog.deleteMany();
      const [r1, r2] = await Promise.all([
        luu([{ variantId: a, costPrice: 111_111, costPriceGoc: GIA_A }]),
        luu([{ variantId: a, costPrice: 222_222, costPriceGoc: GIA_A }]),
      ]);

      const thang = [r1, r2].filter((r) => r.ok);
      const thua = [r1, r2].filter((r) => !r.ok);
      expect(thang, `vòng ${vong}`).toHaveLength(1);
      expect(thua[0]).toMatchObject({ ok: false, code: "DA_NGUOI_KHAC_SUA" });
      const giaCuoi = (await bt(a)).costPrice;
      expect(giaCuoi).toBe(r1.ok ? 111_111 : 222_222);
      expect(await prisma.auditLog.count({ where: { hanhDong: "GIA_VON_SUA" } })).toBe(1);
    }
  });

  it("hai lượt đua nhau trên hai mã theo thứ tự ngược nhau không kẹt khoá chéo", async () => {
    const [r1, r2] = await Promise.all([
      luu([
        { variantId: a, costPrice: 111_111, costPriceGoc: GIA_A },
        { variantId: b, costPrice: 111_112, costPriceGoc: GIA_B },
      ]),
      luu([
        { variantId: b, costPrice: 222_222, costPriceGoc: GIA_B },
        { variantId: a, costPrice: 222_221, costPriceGoc: GIA_A },
      ]),
    ]);
    expect([r1, r2].filter((r) => r.ok)).toHaveLength(1);
    const [ga, gb] = [(await bt(a)).costPrice, (await bt(b)).costPrice];
    expect([ga, gb]).toEqual(r1.ok ? [111_111, 111_112] : [222_221, 222_222]);
  });
});
