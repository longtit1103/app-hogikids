import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// INGEST_SECRET phải set TRƯỚC khi import route (requireIngestSecret đọc process.env lúc chạy).
const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/raw/route";
import { clearBronzeBacklog, hasBronzeBacklog } from "@/lib/bronze/bronze-only";
import { loiBanLapTiktok } from "@/lib/bronze/go-ban-lap-tiktok-khoi-silver";
import { dungLaiGiaoDichTuKhoTho } from "@/lib/bronze/rebuild";
import { transformFromRaw } from "@/lib/bronze/transform-from-raw";
import { prisma } from "@/lib/prisma";

import {
  donTienTiktok,
  gieoGiaoDichTho,
  gieoQuangCaoTho,
  gieoSaoKeTho,
  luotDem,
  SHOP_TIEN_TIKTOK,
} from "../helpers/gieo-tien-tiktok-tho";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Sao kê / khoản quảng cáo TikTok gửi lại dưới mã mới không được vào Silver: "Tiền đã về", "Còn ở ví" và Sổ quỹ đọc
 * thẳng các bảng này. Kiểm cả đường dựng lại toàn bảng lẫn đường ingest từng trang (chỉ thấy mã vừa nạp).
 */

const MOC = 1_765_411_200;
const TAO = 1_765_000_000;
const CU = luotDem(-60); // lượt kéo từ lâu, luôn trước mọi dòng route nạp "bây giờ"

const post = (stream: string, khoa: string, items: object[]) =>
  POST(
    new Request("http://localhost/api/ingest/raw", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ stream, shopId: SHOP_TIEN_TIKTOK, payload: JSON.stringify({ code: 0, data: { [khoa]: items } }) }),
    }),
  );
const nhatKy = () => prisma.syncLog.findFirstOrThrow({ orderBy: { startedAt: "desc" } });
const saoKe = async () => (await prisma.tiktokSettlement.findMany({ orderBy: { statementId: "asc" } })).map((r) => r.statementId);
const quangCao = async () =>
  (await prisma.tiktokAdsSettlement.findMany({ orderBy: { transactionId: "asc" } })).map((r) => r.transactionId);
const phanTuSaoKe = (id: string, rong: number, doanhThu: number) => ({
  id,
  statement_time: MOC,
  payment_status: "SETTLED",
  settlement_amount: String(rong),
  revenue_amount: String(doanhThu),
});

beforeAll(seedReference, 60_000);
beforeEach(async () => {
  await truncateBusinessTables();
  await donTienTiktok();
  await prisma.syncLog.deleteMany();
  await clearBronzeBacklog();
});
afterAll(async () => {
  await donTienTiktok();
  await clearBronzeBacklog();
  await prisma.$disconnect();
});

describe("sao kê gửi lại dưới mã mới", () => {
  it("dựng toàn bảng ⇒ chỉ bản gốc vào Silver, đếm riêng, không tính là hỏng", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90, doanhThu: 100 });
    const w: string[] = [];
    const t = await transformFromRaw("tiktok/statements", w);
    expect(await saoKe()).toEqual(["SA"]);
    expect(t).toMatchObject({ settlementsUpserted: 1, settlementsBoQuaBanLap: 1, skipped: 0 });
    expect(w.join(" ")).toMatch(/Bỏ qua 1 sao kê TikTok gửi lại dưới mã mới \(tổng 90/);
    expect(w.join(" ")).not.toMatch(/SA|SB/);
  });

  it("bản lặp ĐÃ nằm trong Silver ⇒ dựng lại gỡ đúng nó, bản gốc giữ nguyên syncedAt; dựng nữa không đổi", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90, doanhThu: 100 });
    await transformFromRaw("tiktok/statements", []);
    const truoc = await prisma.tiktokSettlement.findFirstOrThrow();
    await prisma.tiktokSettlement.create({
      data: { statementId: "SB", shopId: SHOP_TIEN_TIKTOK, statementTime: truoc.statementTime, paymentStatus: "SETTLED", settlementAmount: 90, revenueAmount: 100, feeAmount: 0, adjustmentAmount: 0, netSalesAmount: 0, shippingCostAmount: 0 },
    });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90, doanhThu: 100 });
    for (let i = 0; i < 2; i++) {
      await transformFromRaw("tiktok/statements", []);
      const sau = await prisma.tiktokSettlement.findMany();
      expect(sau.map((r) => [r.statementId, r.syncedAt.getTime()])).toEqual([["SA", truoc.syncedAt.getTime()]]);
    }
  });

  it("dựng lại từ kho thô trên bảng tiền rỗng (sau khi xoá dữ liệu) ⇒ bản lặp không quay lại", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(6), tao: TAO, rong: -143_000 });
    const t = await dungLaiGiaoDichTuKhoTho([]);
    expect(await saoKe()).toEqual(["SA"]);
    expect(await quangCao()).toEqual(["Q1"]);
    expect(t.settlementsBoQuaBanLap).toBe(1);
  });

  it("lượt đêm nhận bản lặp ⇒ 200, nhật ký OK, KHÔNG bật cờ backlog", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: CU, moc: MOC, rong: 90, doanhThu: 100 });
    await transformFromRaw("tiktok/statements", []);
    const res = await post("tiktok/statements", "statements", [phanTuSaoKe("SB", 90, 100), phanTuSaoKe("SC", 7, 8)]);
    expect(res.status).toBe(200);
    expect(await saoKe()).toEqual(["SA", "SC"]);
    expect((await nhatKy()).status).toBe("OK");
    expect(await hasBronzeBacklog()).toBe(false);
  });
});

describe("bản gốc chưa từng vào Silver (lượt trước chết giữa bước nạp và bước dựng)", () => {
  it("lượt đêm chỉ nạp bản lặp ⇒ dựng luôn bản gốc, không mất cả hai", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: CU, moc: MOC, rong: 90, doanhThu: 100 });
    await gieoQuangCaoTho({ ma: "Q1", luc: CU, tao: TAO, rong: -143_000 });
    await post("tiktok/statements", "statements", [phanTuSaoKe("SB", 90, 100)]);
    await post("tiktok/statement_transactions", "transactions", [
      { id: "Q2", type: "GMV_PAYMENT_FOR_TIKTOK_ADS", order_create_time: TAO, settlement_amount: "-143000", revenue_amount: "0" },
    ]);
    expect(await saoKe()).toEqual(["SA"]);
    expect(await quangCao()).toEqual(["Q1"]);
    expect(await hasBronzeBacklog()).toBe(false);
  });
});

describe("khoản quảng cáo trừ ví gửi lại dưới mã mới", () => {
  it("bản gốc vào kho THIẾU type (không dựng được là quảng cáo) ⇒ bản mới phải được ghi, Sổ quỹ không mất khoản này", async () => {
    await gieoGiaoDichTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000, doanhThu: 0, them: { type: null } });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(2), tao: TAO, rong: -143_000 });
    await transformFromRaw("tiktok/statement_transactions", []);
    expect(await quangCao()).toEqual(["Q2"]);
  });

  it("khoản điều chỉnh loại khác, trùng giờ trùng tiền ⇒ không che khoản quảng cáo thật", async () => {
    await gieoGiaoDichTho({ ma: "DC", luc: luotDem(1), tao: TAO, rong: -143_000, doanhThu: 0, loai: "LOGISTICS" });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(2), tao: TAO, rong: -143_000 });
    await transformFromRaw("tiktok/statement_transactions", []);
    expect(await quangCao()).toEqual(["Q2"]);
  });

  it("gửi lại cả loạt sao kê chỉ có quảng cáo ⇒ Sổ quỹ đúng; dòng sao kê chưa nhận được thì phải BÁO, không im", async () => {
    for (let i = 0; i < 3; i++) {
      for (const [ban, dem] of [["A", 1], ["B", 6]] as const) {
        await gieoSaoKeTho({ ma: `S${ban}${i}`, luc: luotDem(dem), moc: MOC, rong: -143_000, doanhThu: 0 });
        await gieoQuangCaoTho({ ma: `Q${ban}${i}`, luc: luotDem(dem), tao: TAO + i, rong: -143_000 });
      }
    }
    await dungLaiGiaoDichTuKhoTho([]);
    expect(await quangCao()).toEqual(["QA0", "QA1", "QA2"]);
    expect(await saoKe()).toHaveLength(6);
    expect(await loiBanLapTiktok([])).toMatch(/LỆCH.*KHÔNG|KHÔNG phải lỗi token.*LỆCH/);
  });

  it("trang chỉ có bản lặp, bản gốc nạp từ lượt cũ ⇒ Silver vẫn một dòng", async () => {
    await gieoQuangCaoTho({ ma: "Q1", luc: CU, tao: TAO, rong: -143_000 });
    await transformFromRaw("tiktok/statement_transactions", []);
    const res = await post("tiktok/statement_transactions", "transactions", [
      { id: "Q2", type: "GMV_PAYMENT_FOR_TIKTOK_ADS", order_create_time: TAO, settlement_amount: "-143000", revenue_amount: "0" },
      { id: "Q3", type: "GMV_PAYMENT_FOR_TIKTOK_ADS", order_create_time: TAO + 60, settlement_amount: "-143000", revenue_amount: "0" },
    ]);
    expect(res.status).toBe(200);
    expect(await quangCao()).toEqual(["Q1", "Q3"]); // Q3 cùng tiền, khác giờ tạo = khoản thật
  });

  it("Sổ quỹ đang đếm đôi khoản quảng cáo ⇒ câu lỗi chỉ đúng việc phải làm: dựng lại, không phải script gỡ", async () => {
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(6), tao: TAO, rong: -143_000 });
    for (const transactionId of ["Q1", "Q2"]) {
      await prisma.tiktokAdsSettlement.create({
        data: { transactionId, shopId: SHOP_TIEN_TIKTOK, orderCreateTime: new Date(TAO * 1000), settlementAmount: -143_000 },
      });
    }
    const loi = await loiBanLapTiktok([]);
    expect(loi).toMatch(/Sổ quỹ đang đếm đôi 1 khoản quảng cáo.*Dựng lại từ kho thô/);
    expect(loi).not.toMatch(/ra-sao-ke-tiktok-lap/);
    await transformFromRaw("tiktok/statement_transactions", []);
    expect(await quangCao()).toEqual(["Q1"]);
  });

  it("bản lặp đã nằm trong Silver ⇒ dựng lại gỡ đúng nó", async () => {
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(6), tao: TAO, rong: -143_000 });
    await prisma.tiktokAdsSettlement.create({
      data: { transactionId: "Q2", shopId: SHOP_TIEN_TIKTOK, orderCreateTime: new Date(TAO * 1000), settlementAmount: -143_000 },
    });
    const w: string[] = [];
    const t = await transformFromRaw("tiktok/statement_transactions", w);
    // Bản lặp không được ghi dù chỉ thoáng qua rồi gỡ: giữa hai câu đó Sổ quỹ đọc ra số sai.
    expect(t.adsUpserted).toBe(1);
    expect(await quangCao()).toEqual(["Q1"]);
    expect(w.join(" ")).toMatch(/gỡ 1 dòng/);
  });
});

describe("đối chiếu hai cấp ở cuối lượt kéo", () => {
  const cuoiLuot = () => post("tiktok/payments", "payments", []);

  it("hai cấp khớp ⇒ nhật ký OK", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoGiaoDichTho({ ma: "A1", luc: luotDem(1), don: "D", tao: TAO, rong: 90, doanhThu: 100 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(6), don: "D", tao: TAO, rong: 90, doanhThu: 100 });
    expect((await cuoiLuot()).status).toBe(200);
    expect(await nhatKy()).toMatchObject({ status: "OK", error: null });
  });

  it("hai cấp lệch ⇒ 200, nhật ký ERROR kèm hai số tiền, KHÔNG bật cờ backlog", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90_000, doanhThu: 100_000 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90_000, doanhThu: 100_000 });
    expect((await cuoiLuot()).status).toBe(200);
    const n = await nhatKy();
    expect(n.status).toBe("ERROR");
    expect(n.error).toMatch(/1 sao kê \(90\.000.*0 giao dịch \(0/);
    expect(await hasBronzeBacklog()).toBe(false);
  });

  it("kho thô khớp nhưng Silver còn dòng ghi đôi (chưa chạy script gỡ) ⇒ vẫn ERROR", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90_000, doanhThu: 100_000 });
    await transformFromRaw("tiktok/statements", []);
    const goc = await prisma.tiktokSettlement.findFirstOrThrow();
    await prisma.tiktokSettlement.create({ data: { ...goc, id: undefined, raw: undefined, statementId: "SB" } });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90_000, doanhThu: 100_000 });
    await gieoGiaoDichTho({ ma: "A1", luc: luotDem(1), don: "D", tao: TAO, rong: 90_000, doanhThu: 100_000 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(6), don: "D", tao: TAO, rong: 90_000, doanhThu: 100_000 });
    await cuoiLuot();
    const n = await nhatKy();
    expect(n.status).toBe("ERROR");
    expect(n.error).toMatch(/đếm đôi 1 sao kê \(90\.000/);
    expect(n.error).not.toMatch(/LỆCH/);
  });

  it("phép đối chiếu tự hỏng ⇒ chỉ cảnh báo, lượt vẫn OK", async () => {
    const w: string[] = [];
    const spy = vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("mất kết nối"));
    expect(await loiBanLapTiktok(w)).toBeNull();
    spy.mockRestore();
    expect(w.join(" ")).toContain("mất kết nối");
  });
});
