import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Cơ chế ghép tay với NHÓM ĐƠN CŨ + lượt dựng lại hẹp. Dữ liệu ở đây là HƯ CẤU, thay cho bảng thật bằng `vi.mock`: bản
 * public mang danh sách rỗng nên phép kiểm không được dựa vào nội dung bảng thật.
 */
vi.mock("@/lib/ingest/ghep-variant-don-tao-truoc-lien-ket-ma", () => {
  const AO_90 = {
    variantPancakeId: "uuid-ao-90",
    sanPhamPancakeId: "uuid-san-pham-ao",
    nhanBienThe: "Áo Mẫu / 90",
    variantDetail: "Áo Mẫu, 90",
    skuKho: "AOMAU90",
  };
  const AO_100 = {
    variantPancakeId: "uuid-ao-100",
    sanPhamPancakeId: "uuid-san-pham-ao",
    nhanBienThe: "Áo Mẫu / 100",
    variantDetail: "Áo Mẫu, 100",
    skuKho: "AOMAU100",
  };
  return {
    NHOM_GHEP_DON_CU: [
      { bienThe: AO_90, productName: "MAU-1 - Áo mẫu mở bán", don: ["580000000000001001", "580000000000001002"] },
      { bienThe: AO_100, productName: "MAU-1 - Áo mẫu mở bán", don: ["580000000000001002"] },
    ],
  };
});

import { biChanGhi, dungLaiDonGhepTay, khaoSatDonGhepTay } from "@/lib/bronze/dung-lai-don-ghep-tay";
import { transformFromRaw } from "@/lib/bronze/transform-from-raw";
import { GHEP_DON_CU, ghepVariantThuCong } from "@/lib/ingest/ghep-variant-thu-cong";
import { prisma } from "@/lib/prisma";
import { calcPnl } from "@/lib/reports/pnl";

import { SHOP_TIKTOK } from "../helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const DON_1 = "580000000000001001";
const DON_2 = "580000000000001002";
const DON_NGOAI_BANG = "580000000000001003";
const TEN = "MAU-1 - Áo mẫu mở bán";
const KY = { from: new Date("2026-10-01T00:00:00+07:00"), to: new Date("2026-12-31T00:00:00+07:00") };

type Dong = { ten?: string; phanLoai: string; soLuong?: number; displayId?: string };

const dongPayload = (d: Dong) => ({
  quantity: d.soLuong ?? 1,
  discount_each_product: 0,
  variation_id: null,
  variation_info: { display_id: d.displayId ?? null, name: d.ten ?? TEN, detail: d.phanLoai, retail_price: 400000 },
});

/** Đơn TikTok hư cấu đúng hình dạng "Thêm nhanh": hai khoá biến thể đều null. */
function don(id: string, ngay: string, dong: Dong[], them: Record<string, unknown> = {}) {
  const tong = dong.reduce((t, d) => t + 400000 * (d.soLuong ?? 1), 0);
  return {
    id,
    shop_id: Number(SHOP_TIKTOK),
    status: 3,
    inserted_at: `${ngay}T03:00:00.000000`,
    updated_at: `${ngay}T04:00:00.000000`,
    order_sources_name: "Tiktok",
    marketplace_id: "-9",
    total_price: tong,
    total_discount: 0,
    fee_marketplace: 40000,
    items: dong.map(dongPayload),
    ...them,
  };
}

async function land(payload: ReturnType<typeof don>) {
  await prisma.rawPancakeOrder.create({
    data: { shopId: SHOP_TIKTOK, externalId: payload.id, payload: payload as never, payloadHash: `bam-${payload.id}-${Math.random()}` },
  });
}

async function taoBienThe(doi: { nhan90?: string; sanPham?: string } = {}) {
  const syncedAt = new Date();
  const p = await prisma.product.create({
    data: { pancakeId: doi.sanPham ?? "uuid-san-pham-ao", name: "Áo mẫu", syncedAt },
  });
  const tao = (pancakeId: string, sku: string, label: string, costPrice: number) =>
    prisma.variant.create({
      data: { productId: p.id, pancakeId, sku, label, sellPrice: 400000, stock: 7, costPrice, syncedAt },
    });
  return {
    ao90: await tao("uuid-ao-90", "AOMAU90", doi.nhan90 ?? "Áo Mẫu / 90", 150000),
    ao100: await tao("uuid-ao-100", "AOMAU100", "Áo Mẫu / 100", 170000),
  };
}

/** Trạng thái đang chữa: đơn đã vào Sổ lúc bảng chưa ghép được (biến thể kho chưa có), rồi biến thể xuất hiện. */
async function dungTrangThaiTruocKhiNoi(doi: Parameters<typeof taoBienThe>[0] = {}) {
  await land(don(DON_1, "2026-10-20", [{ phanLoai: "Áo Mẫu, 90", soLuong: 2 }]));
  await land(don(DON_2, "2026-12-05", [{ phanLoai: "Áo Mẫu, 90" }, { phanLoai: "Áo Mẫu, 100" }]));
  await land(don(DON_NGOAI_BANG, "2026-12-06", [{ phanLoai: "Áo Mẫu, 90" }]));
  await transformFromRaw("orders", []);
  return taoBienThe(doi);
}

const dongCua = (id: string) =>
  prisma.orderItem.findMany({
    where: { order: { pancakeId: id } },
    select: { id: true, variantId: true, sku: true, variant: { select: { costPrice: true } } },
    orderBy: { sku: "asc" },
  });

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.rawPancakeOrder.deleteMany();
});

afterAll(async () => {
  await prisma.rawPancakeOrder.deleteMany();
});

describe("ghepVariantThuCong tra cả nhóm đơn cũ, vẫn so khớp bằng nhau tuyệt đối", () => {
  it("khớp đủ ba phần thì trả đúng biến thể của phân loại đó", () => {
    expect(GHEP_DON_CU).toHaveLength(3);
    expect(
      ghepVariantThuCong({ pancakeId: DON_2, productName: TEN, variantDetail: "Áo Mẫu, 100" })?.variantPancakeId,
    ).toBe("uuid-ao-100");
  });

  it.each([
    ["đơn khác cùng tên hàng", { pancakeId: DON_NGOAI_BANG }],
    ["phân loại chỉ khai cho đơn khác", { variantDetail: "Áo Mẫu, 100" }],
    ["tên thừa khoảng trắng", { productName: `${TEN} ` }],
    ["phân loại thiếu khoảng trắng sau dấu phẩy", { variantDetail: "Áo Mẫu,90" }],
  ])("KHÔNG khớp khi %s", (_ten, doi) => {
    const goc = { pancakeId: DON_1, productName: TEN, variantDetail: "Áo Mẫu, 90" };
    expect(ghepVariantThuCong(goc)).toBeDefined();
    expect(ghepVariantThuCong({ ...goc, ...doi })).toBeUndefined();
  });
});

describe("lượt thử (chỉ đọc)", () => {
  it("đếm dòng, cái, giá vốn theo tháng và KHÔNG ghi gì", async () => {
    await dungTrangThaiTruocKhiNoi();
    const truoc = await dongCua(DON_1);

    const ks = await khaoSatDonGhepTay();

    expect(ks).toMatchObject({
      soDongBang: 3,
      soDonBang: 2,
      theoThang: [
        { thang: "2026-10", soDong: 1, soCai: 2, giaVonTang: 300000 },
        { thang: "2026-12", soDong: 2, soCai: 2, giaVonTang: 320000 },
      ],
      soDongDonHetHieuLuc: 0,
      soDongBienTheChuaCoGiaVon: 0,
      soDongDaNoi: 0,
      khongNoi: [],
      doiThuKhac: { soDon: 0, truong: [] },
    });
    expect(ks.donCanGhi.sort()).toEqual([DON_1, DON_2]);
    expect(biChanGhi(ks)).toBe(false);
    expect(await dongCua(DON_1)).toEqual(truoc);
  });

  it("đơn đã hoàn: vẫn nối nhưng không cộng vào giá vốn", async () => {
    await dungTrangThaiTruocKhiNoi();
    await prisma.rawPancakeOrder.deleteMany({ where: { externalId: DON_1 } });
    await prisma.order.deleteMany({ where: { pancakeId: DON_1 } });
    await prisma.variant.updateMany({ where: { pancakeId: "uuid-ao-90" }, data: { label: "tạm" } });
    await land(don(DON_1, "2026-10-20", [{ phanLoai: "Áo Mẫu, 90" }], { status: 5 }));
    await transformFromRaw("orders", [], { externalIds: [DON_1] });
    await prisma.variant.updateMany({ where: { pancakeId: "uuid-ao-90" }, data: { label: "Áo Mẫu / 90" } });
    expect((await prisma.order.findUniqueOrThrow({ where: { pancakeId: DON_1 } })).status).toBe("RETURNED");

    const ks = await khaoSatDonGhepTay();
    expect(ks.soDongDonHetHieuLuc).toBe(1);
    expect(ks.theoThang.map((t) => t.thang)).toEqual(["2026-12"]);
  });
});

describe("lượt ghi", () => {
  it("nối mã: giá vốn tăng đúng, doanh thu + phí + tồn kho + đơn ngoài bảng không đổi; chạy lại không ghi gì", async () => {
    const { ao90, ao100 } = await dungTrangThaiTruocKhiNoi();
    const pnlTruoc = await calcPnl(KY);
    const ngoaiBangTruoc = await dongCua(DON_NGOAI_BANG);
    const donTruoc = await prisma.order.findMany({ omit: { raw: true, syncedAt: true }, orderBy: { pancakeId: "asc" } });

    expect(await dungLaiDonGhepTay([])).toEqual({ soDonDaGhi: 2, soDongDaNoi: 3 });

    expect(await dongCua(DON_1)).toMatchObject([
      { variantId: ao90.id, sku: "AOMAU90", variant: { costPrice: 150000 } },
    ]);
    expect((await dongCua(DON_2)).map((d) => d.variantId).sort()).toEqual([ao90.id, ao100.id].sort());

    const pnlSau = await calcPnl(KY);
    expect(pnlSau.cogs - pnlTruoc.cogs).toBe(620000);
    expect(pnlTruoc.netProfit - pnlSau.netProfit).toBe(620000);
    expect(pnlSau.revenue).toBe(pnlTruoc.revenue);
    expect(
      await prisma.order.findMany({ omit: { raw: true, syncedAt: true }, orderBy: { pancakeId: "asc" } }),
    ).toEqual(donTruoc);
    expect(await dongCua(DON_NGOAI_BANG)).toEqual(ngoaiBangTruoc);
    expect(ngoaiBangTruoc[0].variantId).toBeNull();
    expect((await prisma.variant.findMany()).map((v) => v.stock)).toEqual([7, 7]);

    const sauLan1 = await dongCua(DON_1);
    expect(await dungLaiDonGhepTay([])).toEqual({ soDonDaGhi: 0, soDongDaNoi: 3 });
    // Cùng `OrderItem.id` ⇒ lượt hai không xoá-tạo lại dòng nào.
    expect(await dongCua(DON_1)).toEqual(sauLan1);
  });

  const tuChoiGhi = async () => {
    const ks = await khaoSatDonGhepTay();
    expect(biChanGhi(ks)).toBe(true);
    await expect(dungLaiDonGhepTay([])).rejects.toThrow("KHÔNG ghi gì");
    const daNoi = await prisma.orderItem.count({ where: { variantId: { not: null } } });
    expect(daNoi).toBe(0);
    return ks;
  };

  it("nhãn biến thể kho lệch bảng ⇒ từ chối cả lượt", async () => {
    await dungTrangThaiTruocKhiNoi({ nhan90: "Áo Khác / 90" });
    expect((await tuChoiGhi()).khongNoi).toEqual([{ lyDo: "LECH_DOI_CHUNG", soDong: 2 }]);
  });

  it("sản phẩm chứa biến thể lệch bảng (nhãn vẫn khớp) ⇒ từ chối cả lượt", async () => {
    await dungTrangThaiTruocKhiNoi({ sanPham: "uuid-san-pham-khac" });
    expect((await tuChoiGhi()).khongNoi).toEqual([{ lyDo: "LECH_DOI_CHUNG", soDong: 3 }]);
  });

  it("biến thể kho không còn ⇒ từ chối cả lượt", async () => {
    await dungTrangThaiTruocKhiNoi();
    await prisma.variant.deleteMany({ where: { pancakeId: "uuid-ao-100" } });
    expect((await tuChoiGhi()).khongNoi).toEqual([{ lyDo: "THIEU_BIEN_THE", soDong: 1 }]);
  });

  it("số tiền trong Sổ khác bản kho thô ⇒ nêu tên trường, từ chối cả lượt", async () => {
    await dungTrangThaiTruocKhiNoi();
    await prisma.order.update({ where: { pancakeId: DON_1 }, data: { platformFeeEst: 1 } });
    await prisma.orderItem.updateMany({ where: { order: { pancakeId: DON_2 } }, data: { unitPrice: 1 } });
    expect((await tuChoiGhi()).doiThuKhac).toEqual({ soDon: 2, truong: ["dòng hàng.sku", "dòng hàng.unitPrice", "dòng hàng.variantId", "platformFeeEst"] });
  });

  it("dòng NGOÀI bảng của cùng đơn sẽ đổi mã ⇒ từ chối cả lượt", async () => {
    await land(don(DON_1, "2026-10-20", [{ phanLoai: "Áo Mẫu, 90" }, { ten: "Hàng khác", phanLoai: "L", displayId: "AOMAU100" }]));
    await land(don(DON_2, "2026-12-05", [{ phanLoai: "Áo Mẫu, 90" }, { phanLoai: "Áo Mẫu, 100" }]));
    await transformFromRaw("orders", []);
    await taoBienThe();
    expect((await tuChoiGhi()).doiThuKhac).toEqual({ soDon: 1, truong: ["dòng hàng.variantId"] });
  });

  it("đơn chủ shop đã xoá (DISCARDED) và đơn không có trong Sổ ⇒ từ chối, không hồi sinh", async () => {
    await dungTrangThaiTruocKhiNoi();
    await prisma.rawPancakeOrder.updateMany({ where: { externalId: DON_1 }, data: { silverOutcome: "DISCARDED" } });
    await prisma.order.deleteMany({ where: { pancakeId: { in: [DON_1, DON_2] } } });
    expect((await tuChoiGhi()).khongNoi).toEqual([
      { lyDo: "KET_CUC_KHAC", soDong: 1 },
      { lyDo: "KHONG_CO_TRONG_SO", soDong: 2 },
    ]);
    expect(await prisma.order.count({ where: { pancakeId: { in: [DON_1, DON_2] } } })).toBe(0);
  });
});
