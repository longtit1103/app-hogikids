/**
 * `luuGiaVonVaNguongSanPham` — thứ tự cổng (soi đầu vào thô + quyền giá vốn TRƯỚC zod), đường "bận" khi chờ khoá
 * hoặc deadlock, và câu khoá dòng (qua `khoaDongTienCoHan`, chỉ chọn cột giá vốn khi lô có giá vốn).
 *
 * Lỗi giả dựng bằng runtime + adapter Prisma THẬT trên pool `pg` giả (`taoPrismaClientGiaLap`) nên đúng hình dạng
 * app nhận được (P2010 câu raw, P2034 câu ORM, `DriverAdapterError` trần lúc COMMIT) — không tự đoán hình lỗi.
 * Không có ca chờ khoá thật 10 giây: hết hạn chờ khoá đã có test riêng ở `anh-xa-loi-khoa-dong-tien-ban`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("../helpers/nguoi-dung-gia");
  return { ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()), docNguoiDungPhien: vi.fn(async () => nguoiDungGia()) };
});
vi.mock("@/lib/backup/kiem-khong-phuc-hoi-trong-tx", async (goc) => {
  const that = await goc<typeof import("@/lib/backup/kiem-khong-phuc-hoi-trong-tx")>();
  return { ...that, kiemKhongPhucHoiTrongTx: vi.fn(that.kiemKhongPhucHoiTrongTx) };
});
vi.mock("@/lib/so-quy/khoa-dong-tien-co-han", async (goc) => {
  const that = await goc<typeof import("@/lib/so-quy/khoa-dong-tien-co-han")>();
  return { ...that, khoaDongTienCoHan: vi.fn(that.khoaDongTienCoHan) };
});

import { revalidatePath } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { luuGiaVonVaNguongSanPham, type DauVaoLuuGiaVonNguong } from "@/lib/actions/luu-gia-von-nguong-san-pham";
import { kiemKhongPhucHoiTrongTx } from "@/lib/backup/kiem-khong-phuc-hoi-trong-tx";
import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { khoaDongTienCoHan, THONG_BAO_KHOA_DONG_TIEN_BAN } from "@/lib/so-quy/khoa-dong-tien-co-han";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { batLoi, loiPostgres, taoPrismaClientGiaLap } from "../helpers/prisma-client-gia-lap-loi-driver";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const staff = (id: string, quyen: Quyen[]) => nguoiDungGia({ id, role: "STAFF", quyen: new Set(quyen) });
const DU_QUYEN = staff("staff-du-quyen", ["san-pham:xem", "san-pham:sua", "gia-von-loi-nhuan:xem"]);
const KHONG_XEM_GIA_VON = staff("staff-khong-xem-gia-von", ["san-pham:xem", "san-pham:sua"]);

const GIA_A = 41_317;
const GIA_B = 52_903;
const BAN = THONG_BAO_KHOA_DONG_TIEN_BAN;
const LOI_HE_THONG = "Không lưu được giá vốn/ngưỡng — lỗi hệ thống, thử lại sau.";

let pid = "";
let a = "";
let b = "";

const bt = (id: string) => prisma.variant.findUniqueOrThrow({ where: { id } });
const soNhatKy = (hanhDong: string) => prisma.auditLog.count({ where: { hanhDong } });
const luu = (dong: DauVaoLuuGiaVonNguong["dong"]) => luuGiaVonVaNguongSanPham({ productId: pid, dong });
const luuTho = (dauVao: unknown) => luuGiaVonVaNguongSanPham(dauVao as DauVaoLuuGiaVonNguong);

async function khongDoiGi() {
  expect(await bt(a)).toMatchObject({ costPrice: GIA_A, lowStockThreshold: null });
  expect(await bt(b)).toMatchObject({ costPrice: GIA_B, lowStockThreshold: 4 });
  expect(await soNhatKy("GIA_VON_SUA")).toBe(0);
  expect(await soNhatKy("NGUONG_TON_SUA")).toBe(0);
}

/** Lỗi đúng hình runtime ném ra, lấy từ pool giả: câu raw chứa `FOR UPDATE`, câu ORM `UPDATE`, hoặc COMMIT. */
let loiChoKhoa55P03: unknown;
let loiChoKhoa40P01: unknown;
let loiOrm40P01: unknown;
let loiCommit40P01: unknown;

beforeAll(async () => {
  await seedReference();
  const raw = (ma: string, thongDiep: string) => async () =>
    batLoi(() => taoPrismaClientGiaLap({ loiChoCau: (sql) => (sql.includes("FOR UPDATE") ? loiPostgres(ma, thongDiep) : undefined) }).$queryRaw`SELECT 1 FOR UPDATE`);
  loiChoKhoa55P03 = await raw("55P03", "canceling statement due to lock timeout")();
  loiChoKhoa40P01 = await raw("40P01", "deadlock detected")();
  const c1 = taoPrismaClientGiaLap({ loiChoCau: (sql) => (sql.startsWith("UPDATE") ? loiPostgres("40P01", "deadlock detected") : undefined) });
  loiOrm40P01 = await batLoi(() => c1.$transaction((tx) => tx.variant.update({ where: { id: "x" }, data: { stock: 1 } })));
  const c2 = taoPrismaClientGiaLap({ loiChoCau: (sql) => (sql === "COMMIT" ? loiPostgres("40P01", "deadlock detected") : undefined) });
  loiCommit40P01 = await batLoi(() =>
    c2.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1`;
    }),
  );
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  vi.mocked(revalidatePath).mockClear();
  const sp = await prisma.product.create({
    data: {
      pancakeId: "p-luu-gv-cong",
      name: "Áo thử",
      syncedAt: new Date(),
      variants: {
        create: [
          { pancakeId: "v-cong-a", sku: "CK-A", label: "S", costPrice: GIA_A, syncedAt: new Date() },
          { pancakeId: "v-cong-b", sku: "CK-B", label: "M", costPrice: GIA_B, lowStockThreshold: 4, syncedAt: new Date() },
        ],
      },
    },
    include: { variants: { orderBy: { sku: "asc" } } },
  });
  pid = sp.id;
  [a, b] = sp.variants.map((v) => v.id);
  vi.mocked(docNguoiDungPhien).mockReset().mockResolvedValue(DU_QUYEN);
  vi.mocked(kiemKhongPhucHoiTrongTx).mockClear();
  vi.mocked(khoaDongTienCoHan).mockClear();
});

afterAll(async () => {
  vi.restoreAllMocks();
  await truncateBusinessTables();
  await prisma.auditLog.deleteMany();
  await prisma.$disconnect();
});

describe("thứ tự cổng: soi đầu vào thô + quyền giá vốn đứng TRƯỚC zod", () => {
  beforeEach(() => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(KHONG_XEM_GIA_VON);
  });

  it.each([
    ["chuỗi", "abc"],
    ["số âm", -5],
    ["null", null],
    ["chuỗi rỗng", ""],
    ["số thập phân", 1.5],
    ["object", {}],
    ["vượt trần", 2_000_000_000],
  ])("thiếu quyền xem giá vốn + costPrice sai hình dạng (%s) ⇒ KHONG_CO_QUYEN + đúng một dòng nhật ký từ chối, không lỗi zod", async (_ten, rac) => {
    const r = await luuTho({ productId: pid, dong: [{ variantId: a, costPrice: rac, costPriceGoc: GIA_A }] });

    expect(r).toEqual({ ok: false, error: "Bạn không có quyền xem giá vốn", code: "KHONG_CO_QUYEN" });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(1);
    await khongDoiGi();
  });

  it("costPrice nằm ở dòng thứ hai của lô vẫn bị soi", async () => {
    const r = await luuTho({
      productId: pid,
      dong: [
        { variantId: a, lowStockThreshold: 3, lowStockThresholdGoc: null },
        { variantId: b, costPrice: "rác" },
      ],
    });
    expect(r).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(1);
    await khongDoiGi();
  });

  it("thiếu quyền + lô CHỈ ngưỡng ⇒ vẫn lưu được, không nhật ký từ chối", async () => {
    const r = await luu([{ variantId: a, lowStockThreshold: 8, lowStockThresholdGoc: null }]);

    expect(r).toMatchObject({ ok: true, data: { soMaDoiGiaVon: 0, soMaDoiNguong: 1 } });
    expect((await bt(a)).lowStockThreshold).toBe(8);
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
  });

  it("thiếu quyền + costPrice: undefined tường minh (= không gửi) ⇒ không bị coi là sửa giá vốn", async () => {
    const r = await luuTho({ productId: pid, dong: [{ variantId: a, costPrice: undefined, lowStockThreshold: 8, lowStockThresholdGoc: null }] });
    expect(r).toMatchObject({ ok: true });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
  });

  it("thiếu quyền + chỉ có costPriceGoc (không có costPrice) ⇒ không tính là sửa giá vốn; rác ở costPriceGoc vẫn là lỗi zod", async () => {
    const r = await luuTho({ productId: pid, dong: [{ variantId: a, costPriceGoc: "rác" }] });
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.code).not.toBe("KHONG_CO_QUYEN");
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
  });

  it("đầu vào thô không phải object / dong không phải mảng / phần tử không phải object ⇒ không ném, rơi xuống lỗi zod", async () => {
    for (const rac of [null, undefined, "x", 5, [], { productId: pid }, { productId: pid, dong: "costPrice" }, { productId: pid, dong: [null, "costPrice", 7, ["costPrice"]] }]) {
      const r = await luuTho(rac);
      expect(r, JSON.stringify(rac)).toMatchObject({ ok: false });
      expect(r.ok === false && r.code).not.toBe("KHONG_CO_QUYEN");
    }
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
  });

  /** Dòng mà `costPrice` đọc lần ĐẦU ra `undefined` (lúc soi thô), các lần sau ra số — lớp soi thô bị qua mặt. */
  const loGetterDoiGiaTri = () => {
    let soLanDoc = 0;
    const dongLa = { variantId: a, costPriceGoc: GIA_A } as Record<string, unknown>;
    Object.defineProperty(dongLa, "costPrice", { enumerable: true, get: () => (++soLanDoc === 1 ? undefined : 73_719) });
    return { lo: { productId: pid, dong: [dongLa] }, soLanDoc: () => soLanDoc };
  };

  it("thiếu quyền + costPrice chỉ lộ SAU lớp soi thô (getter đổi giá trị giữa hai lần đọc) ⇒ lớp kiểm quyền sau zod chặn: KHONG_CO_QUYEN, đúng một dòng nhật ký, không ghi dòng nào", async () => {
    const { lo, soLanDoc } = loGetterDoiGiaTri();
    const r = await luuTho(lo);

    expect(soLanDoc()).toBeGreaterThan(1); // zod đã đọc ra số ⇒ ca này thật sự đi qua lớp soi thô
    expect(r).toEqual({ ok: false, error: "Bạn không có quyền xem giá vốn", code: "KHONG_CO_QUYEN" });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(1);
    await khongDoiGi();
  });

  it("đối chứng: cùng đầu vào getter nhưng ĐỦ quyền ⇒ lưu được (lớp sau zod không chặn nhầm người có quyền)", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(DU_QUYEN);
    const r = await luuTho(loGetterDoiGiaTri().lo);

    expect(r).toMatchObject({ ok: true, data: { soMaDoiGiaVon: 1 } });
    expect((await bt(a)).costPrice).toBe(73_719);
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
  });

  it("lô giá vốn thường thiếu quyền ⇒ chỉ MỘT dòng từ chối dù đi qua cả hai lớp (không đếm đôi)", async () => {
    await luuTho({ productId: pid, dong: [{ variantId: a, costPrice: 73_719, costPriceGoc: GIA_A }] });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(1);
  });

  it("ĐỦ quyền + costPrice rác ⇒ lỗi zod (không phải từ chối quyền), không nhật ký từ chối", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(DU_QUYEN);
    const r = await luuTho({ productId: pid, dong: [{ variantId: a, costPrice: "abc", costPriceGoc: GIA_A }] });

    expect(r).toMatchObject({ ok: false, error: "Giá vốn phải là số nguyên từ 0 đến 1.000.000.000 (để trống ô nếu không muốn đổi)", field: "dong" });
    expect(await soNhatKy("TU_CHOI_QUYEN")).toBe(0);
    await khongDoiGi();
  });
});

describe("đường 'bận': chờ khoá quá hạn hoặc deadlock ⇒ câu bận, transaction cuộn trọn", () => {
  const loDoiCaHai = () => [
    { variantId: a, costPrice: 73_719, costPriceGoc: GIA_A, lowStockThreshold: 7, lowStockThresholdGoc: null },
    { variantId: b, costPrice: 88_211, costPriceGoc: GIA_B },
  ];

  it("chờ khoá quá hạn (55P03 ở câu FOR UPDATE) ⇒ câu bận, không ghi dòng nào, không nhật ký, không làm mới màn hình", async () => {
    vi.mocked(khoaDongTienCoHan).mockImplementationOnce(async (tx, _cau, han) => {
      const that = await vi.importActual<typeof import("@/lib/so-quy/khoa-dong-tien-co-han")>("@/lib/so-quy/khoa-dong-tien-co-han");
      // Chạy ĐÚNG helper thật với một câu khoá nổ 55P03 — kiểm cả chỗ helper đổi 55P03 thành LoiKhoaDongTienBan.
      return that.khoaDongTienCoHan(
        tx,
        [
          async () => {
            throw loiChoKhoa55P03;
          },
        ],
        han,
      );
    });

    expect(await luu(loDoiCaHai())).toEqual({ ok: false, error: BAN });

    await khongDoiGi();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("deadlock 40P01 ở câu khoá dòng (P2010) ⇒ câu bận, không ghi, không nhật ký", async () => {
    vi.mocked(khoaDongTienCoHan).mockImplementationOnce(async (_tx, cau) => {
      await cau[0](); // chạy câu khoá thật rồi để deadlock nổ SAU nó, như ingest giữ dòng theo thứ tự khác
      throw loiChoKhoa40P01;
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await luu(loDoiCaHai())).toEqual({ ok: false, error: BAN });
      expect(log).not.toHaveBeenCalled(); // không phải "lỗi hệ thống"
    } finally {
      log.mockRestore();
    }
    await khongDoiGi();
  });

  it.each([
    ["P2034 trên câu UPDATE thứ nhất", () => loiOrm40P01, 2],
    ["DriverAdapterError trần lúc COMMIT (cuộn lại sau khi đã UPDATE + ghi nhật ký)", () => loiCommit40P01, 4],
  ])("deadlock %s ⇒ câu bận, DB không đổi", async (_ten, layLoi, lanGoi) => {
    let dem = 0;
    vi.mocked(kiemKhongPhucHoiTrongTx).mockImplementation(() => {
      if (++dem === lanGoi) throw layLoi();
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await luu(loDoiCaHai())).toEqual({ ok: false, error: BAN });
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
      vi.mocked(kiemKhongPhucHoiTrongTx).mockReset();
    }
    await khongDoiGi();
  });

  it.each([
    [
      "chờ khoá quá hạn (55P03)",
      "55P03",
      () =>
        vi.mocked(khoaDongTienCoHan).mockImplementationOnce(async (tx, _cau, han) => {
          const that = await vi.importActual<typeof import("@/lib/so-quy/khoa-dong-tien-co-han")>("@/lib/so-quy/khoa-dong-tien-co-han");
          return that.khoaDongTienCoHan(
            tx,
            [
              async () => {
                throw loiChoKhoa55P03;
              },
            ],
            han,
          );
        }),
    ],
    [
      "deadlock 40P01 ở câu khoá dòng",
      "40P01",
      () =>
        vi.mocked(khoaDongTienCoHan).mockImplementationOnce(async (_tx, cau) => {
          await cau[0]();
          throw loiChoKhoa40P01;
        }),
    ],
    [
      "xung đột ghi P2034 trên câu UPDATE",
      "P2034",
      () => {
        let dem = 0;
        vi.mocked(kiemKhongPhucHoiTrongTx).mockImplementation(() => {
          if (++dem === 2) throw loiOrm40P01;
        });
      },
    ],
    [
      "deadlock 40P01 trần lúc COMMIT",
      "40P01",
      () => {
        let dem = 0;
        vi.mocked(kiemKhongPhucHoiTrongTx).mockImplementation(() => {
          if (++dem === 4) throw loiCommit40P01;
        });
      },
    ],
  ])("%s ⇒ đúng một dòng log cảnh báo: tên action + mã lỗi, KHÔNG mã sản phẩm/biến thể/số tiền", async (_ten, maLoi, caiLoi) => {
    caiLoi();
    const canhBao = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await luu(loDoiCaHai())).toEqual({ ok: false, error: BAN });
      expect(canhBao).toHaveBeenCalledTimes(1);
      const dong = canhBao.mock.calls[0].map(String).join(" ");
      // Đúng khuôn: tên action + mã lỗi, không gì khác (không thông điệp lỗi — nó có thể mang id/giá trị).
      expect(dong).toBe(`luuGiaVonVaNguongSanPham bận: ${maLoi}`);
      for (const cam of [pid, a, b, "73719", "73.719", "88211", "88.211", String(GIA_A), String(GIA_B)]) {
        expect(dong, `log không được chứa "${cam}"`).not.toContain(cam);
      }
      expect(log).not.toHaveBeenCalled(); // vẫn không phải "lỗi hệ thống"
    } finally {
      canhBao.mockRestore();
      log.mockRestore();
      vi.mocked(kiemKhongPhucHoiTrongTx).mockReset();
    }
    await khongDoiGi();
  });

  it("lỗi lạ (không phải khoá/deadlock) vẫn là 'lỗi hệ thống', không bị gộp nhầm vào câu bận", async () => {
    vi.mocked(khoaDongTienCoHan).mockImplementationOnce(async () => {
      throw new Error("chi-tiet-ha-tang-bi-mat");
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const r = await luu(loDoiCaHai());
      expect(r).toEqual({ ok: false, error: LOI_HE_THONG });
      expect(JSON.stringify(r)).not.toContain("chi-tiet-ha-tang-bi-mat");
    } finally {
      log.mockRestore();
    }
    await khongDoiGi();
  });
});

describe("câu khoá dòng", () => {
  /** Ghi lại mọi câu `$queryRaw` chứa `FOR UPDATE` mà transaction của action chạy. */
  function ghiCauKhoa(): string[] {
    const cau: string[] = [];
    const goc = prisma.$transaction.bind(prisma) as (fn: (tx: Prisma.TransactionClient) => Promise<unknown>, opts?: unknown) => Promise<unknown>;
    vi.spyOn(prisma, "$transaction").mockImplementation(((fn: (tx: Prisma.TransactionClient) => Promise<unknown>, opts?: unknown) =>
      goc(async (tx) => {
        const boc = new Proxy(tx, {
          get(dich, ten) {
            const v = Reflect.get(dich, ten) as unknown;
            if (typeof v !== "function") return v;
            if (ten !== "$queryRaw") return v.bind(dich);
            return (...args: unknown[]) => {
              const dau = args[0] as { sql?: string; text?: string } | undefined;
              const chu = String(dau?.sql ?? dau?.text ?? "");
              if (chu.includes("FOR UPDATE")) cau.push(chu);
              return (v as (...a: unknown[]) => unknown).apply(dich, args);
            };
          },
        });
        return fn(boc);
      }, opts)) as never);
    return cau;
  }

  it("lô CHỈ ngưỡng ⇒ câu khoá không đụng cột costPrice (người thiếu quyền không bao giờ đọc giá vốn)", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(KHONG_XEM_GIA_VON);
    const cau = ghiCauKhoa();
    try {
      expect(await luu([{ variantId: a, lowStockThreshold: 8, lowStockThresholdGoc: null }])).toMatchObject({ ok: true });
    } finally {
      vi.mocked(prisma.$transaction).mockRestore();
    }

    expect(cau).toHaveLength(1);
    expect(cau[0]).toContain(`"lowStockThreshold"`);
    expect(cau[0]).not.toContain("costPrice");
  });

  it("lô có giá vốn ⇒ câu khoá có đọc costPrice (để so giá trị gốc)", async () => {
    const cau = ghiCauKhoa();
    try {
      expect(await luu([{ variantId: a, costPrice: 73_719, costPriceGoc: GIA_A }])).toMatchObject({ ok: true });
    } finally {
      vi.mocked(prisma.$transaction).mockRestore();
    }
    expect(cau).toHaveLength(1);
    expect(cau[0]).toContain(`"costPrice"`);
  });

  it("khoá dòng đi qua khoaDongTienCoHan (hạn chờ 10 giây), đúng một lần với một câu khoá — không FOR UPDATE trần", async () => {
    const cau = ghiCauKhoa();
    try {
      expect(await luu([{ variantId: a, lowStockThreshold: 8, lowStockThresholdGoc: null }])).toMatchObject({ ok: true });
    } finally {
      vi.mocked(prisma.$transaction).mockRestore();
    }

    expect(khoaDongTienCoHan).toHaveBeenCalledTimes(1);
    const [, cacCauKhoa] = vi.mocked(khoaDongTienCoHan).mock.calls[0];
    expect(cacCauKhoa).toHaveLength(1);
    expect(cau).toHaveLength(1); // chỉ câu khoá nằm trong khoaDongTienCoHan, không có câu FOR UPDATE nào khác
  });
});

describe("làm mới màn hình", () => {
  it("chỉ đổi ngưỡng ⇒ làm mới đủ ba đường dẫn (sản phẩm, tồn kho, đơn hàng)", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(KHONG_XEM_GIA_VON);

    expect(await luu([{ variantId: a, lowStockThreshold: 8, lowStockThresholdGoc: null }])).toMatchObject({ ok: true });

    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0]).sort()).toEqual(["/don-hang", "/san-pham", "/ton-kho"]);
  });

  it("chỉ đổi giá vốn ⇒ cũng đủ ba đường dẫn", async () => {
    expect(await luu([{ variantId: a, costPrice: 73_719, costPriceGoc: GIA_A }])).toMatchObject({ ok: true });
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0]).sort()).toEqual(["/don-hang", "/san-pham", "/ton-kho"]);
  });
});
