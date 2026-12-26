import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { Prisma } from "@/generated/prisma/client";
import { doiChieuBanLap, maGiaoDichLapSql, saoKeLapSql } from "@/lib/bronze/ban-lap-tiktok";
import { prisma } from "@/lib/prisma";

import {
  donTienTiktok,
  gieoGiaoDichTho,
  gieoQuangCaoTho,
  gieoSaoKeTho,
  luotDem,
} from "../helpers/gieo-tien-tiktok-tho";

/**
 * TikTok từng gửi lại sao kê 11–15/12/2026 dưới MÃ MỚI: kho thô khoá theo mã nên giữ cả hai bản, mọi phép cộng đếm đôi.
 * Luật nhận bản lặp theo nội dung, ở hai cấp độc lập (giao dịch, sao kê), giữ bản vào kho trước.
 */

const MOC = 1_765_411_200;
const TAO = 1_765_000_000;

const maLap = async () =>
  (await prisma.$queryRaw<{ externalId: string }[]>`SELECT "externalId" FROM (${maGiaoDichLapSql()}) l ORDER BY 1`).map((r) => r.externalId);
/** Như bộ đọc một đơn: lọc sẵn mọi giao dịch của đơn vào CTE rồi mới tìm bản lặp. */
const maLapCuaDon = async (don: string) =>
  (
    await prisma.$queryRaw<{ externalId: string }[]>`
      WITH cua_don AS (SELECT * FROM "RawTiktokShopTransaction" WHERE payload->>'order_id' = ${don})
      ${maGiaoDichLapSql(Prisma.raw("cua_don"))}`
  ).map((r) => r.externalId);
const skLap = async () =>
  prisma.$queryRaw<{ externalId: string; gocId: string }[]>`SELECT "externalId", "gocId" FROM (${saoKeLapSql()}) l ORDER BY 1`;

beforeEach(donTienTiktok);
afterAll(async () => {
  await donTienTiktok();
  await prisma.$disconnect();
});

describe("bản lặp TikTok — gửi lại dưới mã mới", () => {
  it("bán + phí gửi lại 5 đêm sau, chi tiết phí xếp lại ⇒ bỏ đúng bản sau, hai cấp khớp tiền", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90_000, doanhThu: 100_000, them: { fee_amount: "-10000" } });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 90_000, doanhThu: 100_000, them: { fee_amount: "-9000" } });
    await gieoGiaoDichTho({ ma: "A1", luc: luotDem(1), don: "D1", tao: TAO, rong: 93_000, doanhThu: 100_000 });
    await gieoGiaoDichTho({ ma: "A2", luc: luotDem(1), don: "D2", tao: TAO + 1, rong: -3_000, doanhThu: 0 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(6), don: "D1", tao: TAO, rong: 93_000, doanhThu: 100_000, them: { fee_tax_breakdown: { x: "1" } } });
    await gieoGiaoDichTho({ ma: "B2", luc: luotDem(6), don: "D2", tao: TAO + 1, rong: -3_000, doanhThu: 0 });

    expect(await maLap()).toEqual(["B1", "B2"]);
    expect(await maLapCuaDon("D1")).toEqual(["B1"]);
    expect(await skLap()).toEqual([{ externalId: "SB", gocId: "SA" }]);
    expect(await doiChieuBanLap()).toEqual({ soSaoKe: 1, tienSaoKe: 90_000, soGiaoDich: 2, tienGiaoDich: 90_000, khop: true });
  });

  it("gửi lại lần hai ⇒ cả hai bản sau đều lặp, cùng trỏ về bản đầu", async () => {
    for (const [i, dem] of [1, 6, 9].entries()) {
      await gieoSaoKeTho({ ma: `S${i}`, luc: luotDem(dem), moc: MOC, rong: 50, doanhThu: 60 });
      await gieoGiaoDichTho({ ma: `G${i}`, luc: luotDem(dem), don: "D", tao: TAO, rong: 50, doanhThu: 60 });
    }
    expect(await maLap()).toEqual(["G1", "G2"]);
    expect(await skLap()).toEqual([
      { externalId: "S1", gocId: "S0" },
      { externalId: "S2", gocId: "S0" },
    ]);
    expect((await doiChieuBanLap()).khop).toBe(true);
  });

  it("quảng cáo THẬT về muộn một đêm, cùng mốc sao kê, cùng −143.000 (đã gặp thật) ⇒ giữ cả hai", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: -143_000, doanhThu: 0 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(2), moc: MOC, rong: -143_000, doanhThu: 0 });
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(2), tao: TAO + 3_600, rong: -143_000 });
    expect(await maLap()).toEqual([]);
    expect(await skLap()).toEqual([]);
    expect((await doiChieuBanLap()).khop).toBe(true);
  });

  it("quảng cáo bị gửi lại (cùng giờ tạo) ⇒ bỏ ở cấp giao dịch; cấp sao kê không kết luận ⇒ LỆCH để báo đỏ", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: -143_000, doanhThu: 0 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: -143_000, doanhThu: 0 });
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoQuangCaoTho({ ma: "Q2", luc: luotDem(6), tao: TAO, rong: -143_000 });
    expect(await maLap()).toEqual(["Q2"]);
    expect(await doiChieuBanLap()).toEqual({ soSaoKe: 0, tienSaoKe: 0, soGiaoDich: 1, tienGiaoDich: -143_000, khop: false });
  });

  it("khoản quảng cáo không có trường revenue_amount vẫn nhận được bản lặp", async () => {
    for (const [ma, dem] of [["Q1", 1], ["Q2", 6]] as const) {
      await prisma.rawTiktokShopTransaction.create({
        data: { shopId: "s", externalId: ma, payloadHash: ma, fetchedAt: luotDem(dem), payload: { type: "GMV_PAYMENT_FOR_TIKTOK_ADS", order_create_time: TAO, settlement_amount: "-143000" } },
      });
    }
    expect(await maLap()).toEqual(["Q2"]);
  });

  it("giao dịch của bản cũ chưa từng kéo được ⇒ giữ giao dịch bản mới, hai cấp LỆCH", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 70, doanhThu: 80 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 70, doanhThu: 80 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(6), don: "D", tao: TAO, rong: 70, doanhThu: 80 });
    expect(await maLap()).toEqual([]);
    expect((await doiChieuBanLap()).khop).toBe(false);
  });

  it("giao dịch giữ NGUYÊN mã khi sao kê đổi mã ⇒ không bao giờ bị bỏ", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 70, doanhThu: 80 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 70, doanhThu: 80 });
    await gieoGiaoDichTho({ ma: "G", luc: luotDem(1), don: "D", tao: TAO, rong: 70, doanhThu: 80 });
    await gieoGiaoDichTho({ ma: "G", luc: luotDem(6), don: "D", tao: TAO, rong: 70, doanhThu: 80, them: { v: 2 } });
    expect(await maLap()).toEqual([]);
    expect((await doiChieuBanLap()).khop).toBe(false);
  });

  it("bán rồi hoàn hai lần khác tiền ⇒ giữ hết", async () => {
    await gieoGiaoDichTho({ ma: "G1", luc: luotDem(1), don: "D", tao: TAO, rong: 100, doanhThu: 100 });
    await gieoGiaoDichTho({ ma: "G2", luc: luotDem(3), don: "D", tao: TAO, rong: -50, doanhThu: -50 });
    await gieoGiaoDichTho({ ma: "G3", luc: luotDem(5), don: "D", tao: TAO, rong: -20, doanhThu: -20 });
    expect(await maLap()).toEqual([]);
  });

  it("biên khác lượt: 59:59,999 là cùng lượt (thật), đúng 60 phút là lượt sau (lặp)", async () => {
    await gieoGiaoDichTho({ ma: "A1", luc: luotDem(1), don: "DA", tao: TAO, rong: 5, doanhThu: 5 });
    await gieoGiaoDichTho({ ma: "A2", luc: luotDem(1, 3_599_999), don: "DA", tao: TAO, rong: 5, doanhThu: 5 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(1), don: "DB", tao: TAO, rong: 5, doanhThu: 5 });
    await gieoGiaoDichTho({ ma: "B2", luc: luotDem(1, 3_600_000), don: "DB", tao: TAO, rong: 5, doanhThu: 5 });
    expect(await maLap()).toEqual(["B2"]);
  });

  it("hai shop nội dung giống hệt ⇒ không ghép chéo", async () => {
    for (const [shopId, dem] of [["s1", 1], ["s2", 6]] as const) {
      await gieoSaoKeTho({ ma: `S${shopId}`, luc: luotDem(dem), moc: MOC, rong: 5, doanhThu: 6, shopId });
      await gieoGiaoDichTho({ ma: `G${shopId}`, luc: luotDem(dem), don: "D", tao: TAO, rong: 5, doanhThu: 6, shopId });
    }
    expect(await maLap()).toEqual([]);
    expect(await skLap()).toEqual([]);
  });

  it("tiền xét bản MỚI NHẤT của mỗi mã, thứ tự vào kho xét lần thấy ĐẦU", async () => {
    // G1 vào kho trước với tiền khác, đêm sau mới đổi thành 80; G2 vào kho đêm 6 đã là 80 ⇒ G2 lặp.
    await gieoGiaoDichTho({ ma: "G1", luc: luotDem(1), don: "D", tao: TAO, rong: 1, doanhThu: 90 });
    await gieoGiaoDichTho({ ma: "G1", luc: luotDem(8), don: "D", tao: TAO, rong: 80, doanhThu: 90 });
    await gieoGiaoDichTho({ ma: "G2", luc: luotDem(6), don: "D", tao: TAO, rong: 80, doanhThu: 90 });
    expect(await maLap()).toEqual(["G2"]);
  });

  it("chuỗi tiền sai khuôn không làm hỏng truy vấn và không bao giờ bị coi là lặp", async () => {
    for (const [i, dem] of [1, 6].entries()) {
      await gieoGiaoDichTho({ ma: `G${i}`, luc: luotDem(dem), don: "D", tao: TAO, rong: "1,234", doanhThu: 5 });
      await gieoSaoKeTho({ ma: `S${i}`, luc: luotDem(dem), moc: MOC, rong: "abc", doanhThu: 5 });
    }
    expect(await maLap()).toEqual([]);
    expect(await skLap()).toEqual([]);
    expect((await doiChieuBanLap()).khop).toBe(true);
  });

  it("thiếu order_create_time ⇒ không đủ căn cứ, giữ cả hai", async () => {
    for (const [ma, dem] of [["Q1", 1], ["Q2", 6]] as const) {
      await prisma.rawTiktokShopTransaction.create({
        data: { shopId: "s", externalId: ma, payloadHash: ma, fetchedAt: luotDem(dem), payload: { type: "GMV_PAYMENT_FOR_TIKTOK_ADS", settlement_amount: "-143000" } },
      });
    }
    expect(await maLap()).toEqual([]);
  });

  it("sao kê gốc CHƯA chốt mà bản mới đã chốt ⇒ giữ cả hai sao kê, hai cấp LỆCH để người xem", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 70, doanhThu: 80, trangThai: "PROCESSING" });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 70, doanhThu: 80 });
    await gieoGiaoDichTho({ ma: "A1", luc: luotDem(1), don: "D", tao: TAO, rong: 70, doanhThu: 80 });
    await gieoGiaoDichTho({ ma: "B1", luc: luotDem(6), don: "D", tao: TAO, rong: 70, doanhThu: 80 });
    expect(await skLap()).toEqual([]);
    expect(await maLap()).toEqual(["B1"]);
    expect((await doiChieuBanLap()).khop).toBe(false);
  });

  it("giao dịch và sao kê tiền ròng lẫn doanh thu đều 0 ⇒ bỏ qua", async () => {
    for (const [i, dem] of [1, 6].entries()) {
      await gieoGiaoDichTho({ ma: `G${i}`, luc: luotDem(dem), don: "D", tao: TAO, rong: 0, doanhThu: 0 });
      await gieoSaoKeTho({ ma: `S${i}`, luc: luotDem(dem), moc: MOC, rong: 0, doanhThu: 0 });
    }
    expect(await maLap()).toEqual([]);
    expect(await skLap()).toEqual([]);
  });

  it("sao kê cùng mốc, cùng doanh thu nhưng khác tiền ròng ⇒ chưa đủ căn cứ, giữ cả hai", async () => {
    await gieoSaoKeTho({ ma: "SA", luc: luotDem(1), moc: MOC, rong: 90, doanhThu: 100 });
    await gieoSaoKeTho({ ma: "SB", luc: luotDem(6), moc: MOC, rong: 89, doanhThu: 100 });
    expect(await skLap()).toEqual([]);
  });

  it("order_id vắng ở bản này, chuỗi rỗng ở bản kia ⇒ vẫn là cùng nội dung", async () => {
    await gieoQuangCaoTho({ ma: "Q1", luc: luotDem(1), tao: TAO, rong: -143_000 });
    await gieoGiaoDichTho({ ma: "Q2", luc: luotDem(6), don: "", tao: TAO, rong: -143_000, doanhThu: 0 });
    expect(await maLap()).toEqual(["Q2"]);
  });

  it("kho rỗng ⇒ khớp với số 0", async () => {
    expect(await doiChieuBanLap()).toEqual({ soSaoKe: 0, tienSaoKe: 0, soGiaoDich: 0, tienGiaoDich: 0, khop: true });
  });
});
