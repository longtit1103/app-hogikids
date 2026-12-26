import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { getOrderDetail } from "@/lib/queries/orders";
import { idDonHoanMotPhan, idHoanMotPhanCuaDanhSach, laiChuaTinhHoanMotPhan } from "@/lib/reports/don-hoan-mot-phan";
import { doiSoatTienVe } from "@/lib/reports/doi-soat-tien-ve";
import { calcPnl } from "@/lib/reports/pnl";

import { donTienTiktok, gieoGiaoDichTho, luotDem } from "../helpers/gieo-tien-tiktok-tho";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const THANG_11 = { from: new Date(2026, 10, 1), to: new Date(2026, 10, 30) };
const DAT = new Date(2026, 10, 10, 9);
let bienTheId = "";
let thu = 0;

beforeAll(async () => {
  await seedReference();
}, 60_000);
beforeEach(async () => {
  await truncateBusinessTables();
  await donTienTiktok();
  await prisma.rawPancakeReverseOrder.deleteMany();
  const sp = await prisma.product.create({ data: { pancakeId: "sp", code: "SP", name: "Áo", syncedAt: new Date() } });
  bienTheId = (await prisma.variant.create({ data: { pancakeId: "bt", productId: sp.id, sku: "BT", costPrice: 60_000, label: "S / Đỏ", sellPrice: 200_000, syncedAt: new Date() } })).id;
});
afterAll(async () => {
  await donTienTiktok();
  await prisma.rawPancakeReverseOrder.deleteMany();
  await prisma.$disconnect();
});

/** Đơn hoàn 2 món, tiền hàng 420.000, voucher 20.000 ⇒ thuần 400.000; giá vốn cả đơn 120.000; app đang trừ phí hoàn 5.000. */
async function don(ma: string, o: { status?: string; kenh?: string; luc?: Date; khongGiaVon?: boolean } = {}): Promise<string> {
  const d = await prisma.order.create({
    data: {
      pancakeId: ma, code: ma, channelId: o.kenh ?? "tiktok", status: (o.status ?? "RETURNED") as never, orderedAt: o.luc ?? DAT,
      syncedAt: new Date(), itemsTotal: 420_000, discount: 20_000, returnedFee: 5_000,
      items: { create: [{ sku: "BT", productName: "Áo", quantity: 2, unitPrice: 210_000, variantId: o.khongGiaVon ? null : bienTheId }] },
    },
  });
  return d.id;
}
const phieu = (ma: string, o: { status?: string; type?: string; id?: string; luc?: Date } = {}) =>
  prisma.rawPancakeReverseOrder.create({
    data: {
      shopId: "100975192", externalId: o.id ?? `ph-${ma}`, payloadHash: `h${++thu}`, fetchedAt: o.luc ?? luotDem(1),
      payload: { original_order: ma, status: o.status ?? "completed", type: o.type ?? "return_refund" },
    },
  });
/** Bán 400.000 (ròng 340.000), rồi TikTok trừ lại phần khách trả. */
async function giaoDich(ma: string, truDoanhThu: number, truRong: number): Promise<void> {
  await gieoGiaoDichTho({ ma: `${ma}-ban`, luc: luotDem(1), don: ma, tao: 1, rong: 340_000, doanhThu: 400_000 });
  if (truDoanhThu !== 0) await gieoGiaoDichTho({ ma: `${ma}-tru`, luc: luotDem(3), don: ma, tao: 1, rong: -truRong, doanhThu: -truDoanhThu });
}
const motPhan = async (ma: string) => {
  await phieu(ma);
  await giaoDich(ma, 200_000, 170_000);
};

describe("đơn TikTok hoàn một phần", () => {
  it("phiếu hoàn đã xong và TikTok còn ghi một phần doanh thu ⇒ nhận", async () => {
    const id = await don("A");
    await motPhan("A");
    expect([...(await idDonHoanMotPhan([id]))]).toEqual([id]);
  });

  it.each<[string, () => Promise<string>]>([
    ["hoàn hết (doanh thu về 0)", async () => { const id = await don("B"); await phieu("B"); await giaoDich("B", 400_000, 340_000); return id; }],
    ["TikTok chưa trừ lại đồng nào", async () => { const id = await don("B"); await phieu("B"); await giaoDich("B", 0, 0); return id; }],
    ["không có phiếu hoàn", async () => { const id = await don("B"); await giaoDich("B", 200_000, 170_000); return id; }],
    ["phiếu hoàn chưa xong", async () => { const id = await don("B"); await phieu("B", { status: "processing" }); await giaoDich("B", 200_000, 170_000); return id; }],
    ["phiếu từng xong nhưng bản mới nhất đã đổi", async () => {
      const id = await don("B"); await phieu("B"); await phieu("B", { status: "cancelled", luc: luotDem(5) }); await giaoDich("B", 200_000, 170_000); return id;
    }],
    ["chỉ có yêu cầu hủy đơn", async () => { const id = await don("B"); await phieu("B", { type: "cancel_request" }); await giaoDich("B", 200_000, 170_000); return id; }],
    ["đơn còn hiệu lực", async () => { const id = await don("B", { status: "COMPLETED" }); await motPhan("B"); return id; }],
    ["kênh khác", async () => { const id = await don("B", { kenh: "shopee" }); await motPhan("B"); return id; }],
    ["chưa quyết toán", async () => { const id = await don("B"); await phieu("B"); return id; }],
  ])("không nhận: %s", async (_ten, dung) => {
    const id = await dung();
    expect((await idDonHoanMotPhan([id])).size).toBe(0);
  });

  it("khoản trừ của bản sao kê gửi lại không làm đơn hoàn một phần thành hoàn hết", async () => {
    const id = await don("C");
    await motPhan("C");
    await gieoGiaoDichTho({ ma: "C-tru-ma-moi", luc: luotDem(9), don: "C", tao: 1, rong: -170_000, doanhThu: -200_000 });
    expect((await idDonHoanMotPhan([id])).size).toBe(1);
  });

  it("nhãn danh sách: đọc hỏng ⇒ không nhãn, danh sách đơn vẫn hiện", async () => {
    const id = await don("L");
    const dong = [{ id, status: "RETURNED", channelId: "tiktok" }];
    await motPhan("L");
    expect((await idHoanMotPhanCuaDanhSach(dong)).size).toBe(1);
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    const hong = vi.spyOn(prisma.order, "findMany").mockRejectedValue(new Error("mất kết nối"));
    expect((await idHoanMotPhanCuaDanhSach(dong)).size).toBe(0);
    expect(loi).toHaveBeenCalledOnce();
    hong.mockRestore();
    loi.mockRestore();
  });

  it("số ước tính = ròng TikTok + phí hoàn đang trừ − giá vốn theo tỉ lệ tiền khách giữ", async () => {
    await don("D");
    await motPhan("D");
    // ròng 340.000 − 170.000 = 170.000; + 5.000; giá vốn 120.000 × 200.000/400.000 = 60.000.
    expect(await laiChuaTinhHoanMotPhan(THANG_11)).toEqual({ soDon: 1, soTien: 115_000, soDonThieuGiaVon: 0 });
  });

  it("kỳ theo ngày đặt, gồm trọn ngày cuối; đơn thiếu giá vốn được đếm", async () => {
    await don("E1", { luc: new Date(2026, 10, 30, 23, 30), khongGiaVon: true });
    await motPhan("E1");
    await don("E2", { luc: new Date(2026, 11, 1, 0, 0) });
    await motPhan("E2");
    expect(await laiChuaTinhHoanMotPhan(THANG_11)).toEqual({ soDon: 1, soTien: 175_000, soDonThieuGiaVon: 1 });
  });

  it("Lãi/Lỗ không đổi: đơn vẫn bị loại, chỉ trừ phí hoàn", async () => {
    await don("F");
    const truoc = await calcPnl(THANG_11);
    await motPhan("F");
    expect(await calcPnl(THANG_11)).toEqual(truoc);
    expect(truoc.netProfit).toBe(-5_000);
  });

  it("chi tiết đơn mang cờ; đối soát không coi là việc cần kiểm tra và xếp cuối", async () => {
    const id = await don("G");
    await motPhan("G");
    await don("H");
    await giaoDich("H", 0, 0);
    expect((await getOrderDetail(id, { coQuyenGiaVon: false }))?.hoanMotPhan).toBe(true);
    const r = await doiSoatTienVe(THANG_11);
    expect(r.hoanConTien.map((d) => [d.code, d.hoanMotPhan])).toEqual([["H", false], ["G", true]]);
  });
});
