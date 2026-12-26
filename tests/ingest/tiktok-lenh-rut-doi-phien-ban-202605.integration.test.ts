import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// INGEST_SECRET phải set TRƯỚC khi import route (requireIngestSecret đọc process.env lúc chạy).
const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/raw/route";
import { prisma } from "@/lib/prisma";
import { computeCashFlow } from "@/lib/reports/cash-flow";
import { docTongNguon } from "@/lib/so-quy/so-quy-queries";

import { SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Đổi nguồn lệnh rút TikTok từ `/finance/202309/payments` sang `/finance/202605/payments`: cùng một lệnh rút về hai
 * lần với payload KHÁC nhau (bản mới không có `reserve_amount`) ⇒ kho thô giữ hai bản, nhưng "Tiền đã về" và Sổ quỹ
 * vẫn phải đếm MỘT lần. Lượt lùi về bản cũ cũng vậy. Điều kiện: hai bản API trả cùng `id` cho cùng lệnh rút.
 */

const ID = "3616084732377269931";
const TRA_LUC = Math.floor(new Date("2026-12-22T10:00:00+07:00").getTime() / 1000);
const KY = { from: new Date(2026, 11, 1), to: new Date(2026, 11, 31) };
const TIEN = 1_800_000;

const tien = (value: number) => ({ value: String(value), currency: "VND" });
const chung = {
  id: ID,
  create_time: TRA_LUC - 3600,
  status: "PAID",
  paid_time: TRA_LUC,
  amount: tien(TIEN),
  settlement_amount: tien(TIEN),
  payment_amount_before_exchange: tien(TIEN),
  bank_account: "********0000",
};
const BAN_202309 = { ...chung, exchange_rate: "1.000000", reserve_amount: tien(0) };
const BAN_202605 = { ...chung, exchange_rate: "" };

async function keo(...payments: object[]) {
  const res = await POST(
    new Request("http://localhost/api/ingest/raw", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({
        stream: "tiktok/payments",
        shopId: SHOP_TIKTOK_SHOP,
        payload: JSON.stringify({ code: 0, message: "Success", data: { next_page_token: "", payments } }),
      }),
    }),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as { stats: Record<string, number>; warnings?: string[]; loiSauKhiGhi?: string };
}

/** Hai con số chủ shop nhìn: "Đã rút về bank" (tab Dòng tiền) và tiền TikTok vào Sổ quỹ. */
async function tienVeBank() {
  const [dongTien, quy] = await Promise.all([
    computeCashFlow(KY),
    docTongNguon(KY.from, KY.to),
  ]);
  return { tienDaVe: dongTien.actualIn.tiktok?.bankPaid ?? 0, soQuy: quy.tiktokVeBank };
}

async function khongBaoDong() {
  const logs = await prisma.syncLog.findMany();
  expect(logs.map((l) => ({ status: l.status, error: l.error }))).toEqual(logs.map(() => ({ status: "OK", error: null })));
  expect(await prisma.setting.findUnique({ where: { key: "bronzeBacklogPending" } })).toBeNull();
}

const donBang = async () => {
  await prisma.rawTiktokShopPayment.deleteMany();
  await prisma.tiktokPayment.deleteMany();
  await prisma.setting.deleteMany({ where: { key: "bronzeBacklogPending" } });
};

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await donBang();
  await prisma.syncLog.deleteMany();
});

afterAll(donBang);

describe("lệnh rút TikTok đổi từ bản 202309 sang 202605", () => {
  it("cùng lệnh rút về lại ở bản mới, rồi lùi về bản cũ ⇒ tiền đếm MỘT lần, không báo động", async () => {
    await keo(BAN_202309);
    const goc = await prisma.tiktokPayment.findUniqueOrThrow({ where: { paymentId: ID } });
    expect(await tienVeBank()).toEqual({ tienDaVe: TIEN, soQuy: TIEN });

    const luotMoi = await keo(BAN_202605);
    expect(luotMoi.stats).toMatchObject({ landed: 1, paymentsUpserted: 1, skipped: 0 });
    expect(await prisma.rawTiktokShopPayment.count()).toBe(2); // kho thô giữ cả hai bản
    const sau = await prisma.tiktokPayment.findMany();
    expect(sau).toHaveLength(1);
    expect(sau[0]).toMatchObject({ paymentId: ID, settlementValue: TIEN, amountValue: TIEN, reserveValue: 0 });
    // `syncedAt` = lần ĐẦU thấy: đổi phiên bản không được biến lệnh rút cũ thành "dòng về muộn".
    expect(sau[0].syncedAt).toEqual(goc.syncedAt);
    expect(await tienVeBank()).toEqual({ tienDaVe: TIEN, soQuy: TIEN });

    const luotLui = await keo(BAN_202309);
    expect(luotLui.stats).toMatchObject({ landed: 0, skipped: 0 }); // nội dung cũ đã có sẵn trong kho thô
    expect(await prisma.tiktokPayment.count()).toBe(1);
    expect(await tienVeBank()).toEqual({ tienDaVe: TIEN, soQuy: TIEN });
    await khongBaoDong();
  });

  it("đang xử lý (paid_time 0) chưa vào quỹ; trả xong thì vào đúng một lần", async () => {
    await keo({ ...BAN_202605, status: "PROCESSING", paid_time: 0 });
    expect(await prisma.tiktokPayment.findUniqueOrThrow({ where: { paymentId: ID } })).toMatchObject({ paidTime: null });
    expect(await tienVeBank()).toEqual({ tienDaVe: 0, soQuy: 0 });

    await keo(BAN_202605);
    expect(await prisma.tiktokPayment.count()).toBe(1);
    expect(await tienVeBank()).toEqual({ tienDaVe: TIEN, soQuy: TIEN });
    await khongBaoDong();
  });

  it("tuần không có lệnh rút (mảng rỗng) ⇒ lượt vẫn xanh", async () => {
    expect((await keo()).stats).toMatchObject({ landed: 0, skipped: 0 });
    await khongBaoDong();
  });
});
