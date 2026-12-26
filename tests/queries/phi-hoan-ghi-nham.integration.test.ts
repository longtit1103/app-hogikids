import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { getOrderDetail } from "@/lib/queries/orders";
import { doiSoatTienVe } from "@/lib/reports/doi-soat-tien-ve";
import { phiHoanGhiNhamCuaDon, phiHoanGhiNhamTrongKy } from "@/lib/reports/phi-hoan-ghi-nham";
import { calcPnl } from "@/lib/reports/pnl";

import { donTienTiktok, gieoGiaoDichTho, luotDem } from "../helpers/gieo-tien-tiktok-tho";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

const THANG_11 = { from: new Date(2026, 10, 1), to: new Date(2026, 10, 30) };

beforeAll(async () => {
  await seedReference();
}, 60_000);
beforeEach(async () => {
  await truncateBusinessTables();
  await donTienTiktok();
});
afterAll(async () => {
  await donTienTiktok();
  await prisma.$disconnect();
});

async function don(ma: string, phiHoan: number, o: { status?: string; kenh?: string; luc?: Date } = {}): Promise<string> {
  const d = await prisma.order.create({
    data: {
      pancakeId: ma, code: ma, channelId: o.kenh ?? "tiktok", status: (o.status ?? "RETURNED") as never,
      orderedAt: o.luc ?? new Date(2026, 10, 10, 9), syncedAt: new Date(), itemsTotal: 400_000, returnedFee: phiHoan,
    },
  });
  return d.id;
}
/** Bán 400.000 (ròng 340.000) rồi hoàn hết, ròng trừ lại 352.000 ⇒ TikTok thật ra giữ 12.000. */
async function banRoiHoanHet(ma: string): Promise<void> {
  await gieoGiaoDichTho({ ma: `${ma}-ban`, luc: luotDem(1), don: ma, tao: 1, rong: 340_000, doanhThu: 400_000 });
  await gieoGiaoDichTho({ ma: `${ma}-hoan`, luc: luotDem(5), don: ma, tao: 1, rong: -352_000, doanhThu: -400_000 });
}

describe("phí đơn hoàn Pancake ghi nhầm", () => {
  it("phí bằng đúng tiền ròng của giao dịch hoàn ⇒ báo, kèm phí thật và số trừ thừa", async () => {
    const id = await don("A", 352_000);
    await banRoiHoanHet("A");
    expect(await phiHoanGhiNhamTrongKy(THANG_11)).toEqual([
      { id, code: "A", pancakeId: "A", phiApp: 352_000, phiThat: 12_000, truThua: 340_000 },
    ]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["phí đúng bằng phí TikTok giữ", async () => { await don("B", 12_000); await banRoiHoanHet("B"); }],
    ["phí cao hơn nhưng không trùng tiền giao dịch hoàn", async () => { await don("B", 50_000); await banRoiHoanHet("B"); }],
    ["phí trùng tiền giao dịch BÁN", async () => { await don("B", 340_000); await banRoiHoanHet("B"); }],
    ["TikTok chưa từng trả tiền: giao dịch hoàn chính là phí thật", async () => {
      await don("B", 12_000);
      await gieoGiaoDichTho({ ma: "B-ban", luc: luotDem(1), don: "B", tao: 1, rong: 0, doanhThu: 400_000 });
      await gieoGiaoDichTho({ ma: "B-hoan", luc: luotDem(5), don: "B", tao: 1, rong: -12_000, doanhThu: -400_000 });
    }],
    ["khách giữ một phần (doanh thu còn lại khác 0)", async () => {
      await don("B", 170_000);
      await gieoGiaoDichTho({ ma: "B-ban", luc: luotDem(1), don: "B", tao: 1, rong: 340_000, doanhThu: 400_000 });
      await gieoGiaoDichTho({ ma: "B-hoan", luc: luotDem(5), don: "B", tao: 1, rong: -170_000, doanhThu: -200_000 });
    }],
    ["đơn còn hiệu lực", async () => { await don("B", 352_000, { status: "COMPLETED" }); await banRoiHoanHet("B"); }],
    ["kênh khác", async () => { await don("B", 352_000, { kenh: "shopee" }); await banRoiHoanHet("B"); }],
    ["ngoài kỳ", async () => { await don("B", 352_000, { luc: new Date(2026, 11, 1) }); await banRoiHoanHet("B"); }],
    ["chưa có giao dịch", async () => { await don("B", 352_000); }],
  ])("không báo: %s", async (_ten, dung) => {
    await dung();
    expect(await phiHoanGhiNhamTrongKy(THANG_11)).toEqual([]);
  });

  it("bản sao kê gửi lại không làm lệch phí thật; đơn cuối ngày 30 vẫn thuộc kỳ", async () => {
    await don("C", 352_000, { luc: new Date(2026, 10, 30, 23, 30) });
    await banRoiHoanHet("C");
    await gieoGiaoDichTho({ ma: "C-hoan-ma-moi", luc: luotDem(9), don: "C", tao: 1, rong: -352_000, doanhThu: -400_000 });
    expect((await phiHoanGhiNhamTrongKy(THANG_11)).map((d) => d.truThua)).toEqual([340_000]);
  });

  it("TikTok trả lại dư (ròng dương) ⇒ phí thật 0, không âm; xếp trừ thừa nhiều trước", async () => {
    await don("D", 330_000);
    await gieoGiaoDichTho({ ma: "D-ban", luc: luotDem(1), don: "D", tao: 1, rong: 340_000, doanhThu: 400_000 });
    await gieoGiaoDichTho({ ma: "D-hoan", luc: luotDem(5), don: "D", tao: 1, rong: -330_000, doanhThu: -400_000 });
    await don("E", 352_000);
    await banRoiHoanHet("E");
    expect((await phiHoanGhiNhamTrongKy(THANG_11)).map((d) => [d.code, d.phiThat, d.truThua])).toEqual([
      ["E", 12_000, 340_000],
      ["D", 0, 330_000],
    ]);
  });

  it("chỉ cảnh báo: Lãi/Lỗ vẫn trừ đúng số Pancake ghi", async () => {
    await don("F", 352_000);
    const truoc = await calcPnl(THANG_11);
    await banRoiHoanHet("F");
    expect(await calcPnl(THANG_11)).toEqual(truoc);
    expect(truoc.netProfit).toBe(-352_000);
  });

  it("chi tiết đơn và đối soát mang cùng con số; đọc hỏng ⇒ chi tiết đơn chỉ ẩn cảnh báo", async () => {
    const id = await don("G", 352_000);
    await banRoiHoanHet("G");
    expect((await getOrderDetail(id, { coQuyenGiaVon: false }))?.phiHoanGhiNham).toEqual({ phiThat: 12_000, truThua: 340_000 });
    expect((await doiSoatTienVe(THANG_11)).phiHoanGhiNham.map((d) => d.truThua)).toEqual([340_000]);
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    const hong = vi.spyOn(prisma.order, "findMany").mockRejectedValue(new Error("mất kết nối"));
    expect(await phiHoanGhiNhamCuaDon({ id, status: "RETURNED", channelId: "tiktok" })).toBeNull();
    hong.mockRestore();
    loi.mockRestore();
  });
});
