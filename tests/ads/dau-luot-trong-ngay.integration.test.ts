import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.INGEST_SECRET = "test-ingest-secret";

import { POST as adsPost } from "@/app/api/ingest/ads/route";
import { POST as loiPost } from "@/app/api/ingest/loi-luot-n8n/route";
import { POST as rawPost } from "@/app/api/ingest/raw/route";
import { docTinhTrangAdsTrongNgay } from "@/lib/ads/tinh-trang-ads-trong-ngay";
import { prisma } from "@/lib/prisma";
import { docNhatKyDongBoGanNhat, getLoiDongBoGanNhat, getLoiLuotN8nGanNhat, getRecentDataErrorKinds } from "@/lib/queries/sync-health";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/** Dấu `stats.lich` của lượt trong ngày: tắt băng đỏ của CHÍNH nó, không bao giờ tắt băng đỏ của lượt đêm. */

const goi = (post: (r: Request) => Promise<Response>, body: unknown) =>
  post(
    new Request("http://t/api", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-ingest-secret" },
      body: JSON.stringify(body),
    }),
  );
const HOM_NAY = khoaNgayVn(new Date());
const dong = (spendExVat: number) => ({ date: HOM_NAY, campaignId: "C1", campaignName: "CD", spendExVat, vatRate: 0.1 });
const trongNgay = (spend: number) => goi(adsPost, { source: "META", lich: "trong-ngay", rows: [dong(spend)] });
const dem = (spend: number) => goi(adsPost, { source: "META", rows: [dong(spend)] });
/** Làm hỏng ĐÚNG lượt ghi kế tiếp, không có cảnh báo nào ⇒ nhánh 500 của `withSyncLog`. */
const hongGhi = () => vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("DB hỏng"));

beforeAll(seedReference);
beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.syncLog.deleteMany();
  await prisma.rawMetaAdsReport.deleteMany();
});
afterAll(async () => {
  await truncateBusinessTables();
  await prisma.syncLog.deleteMany();
  await prisma.rawMetaAdsReport.deleteMany();
  await prisma.$disconnect();
});

describe("tiền", () => {
  it("nhiều lượt trong ngày rồi lượt đêm: một dòng duy nhất, bằng đúng số lượt đêm", async () => {
    for (const s of [100_000, 250_000, 300_000]) expect((await trongNgay(s)).status).toBe(200);
    expect((await dem(280_000)).status).toBe(200);
    const so = await prisma.expense.findMany({ where: { source: "ADS_API" } });
    expect(so.map((e) => e.amount)).toEqual([308_000]);
  });

  it("dấu lượt lạ ⇒ 400, không ghi đồng nào", async () => {
    expect((await goi(adsPost, { source: "META", lich: "khac", rows: [dong(1000)] })).status).toBe(400);
    expect(await prisma.expense.count()).toBe(0);
  });
});

describe("băng đỏ", () => {
  it("lượt trong ngày hỏng (500, báo lỗi từ n8n, treo do khởi động lại) ⇒ cả ba hàm đọc lỗi đều im", async () => {
    hongGhi();
    expect((await trongNgay(1000)).status).toBe(500);
    await goi(loiPost, { kind: "META_ADS", workflow: "meta-ads-trong-ngay", lich: "trong-ngay", loi: "sàn nghẽn" });
    await prisma.syncLog.create({
      data: { kind: "META_ADS", status: "RUNNING", startedAt: new Date(Date.now() - 20 * 60_000), stats: { lich: "trong-ngay" } },
    });
    await trongNgay(1000); // dọn dòng treo thành ERROR
    expect(await prisma.syncLog.count({ where: { status: "ERROR" } })).toBe(3);
    expect(await getRecentDataErrorKinds()).toEqual([]);
    expect((await getLoiLuotN8nGanNhat()).size).toBe(0);
    expect((await getLoiDongBoGanNhat()).size).toBe(0);
  });

  it("lượt ĐÊM trả 500, `stats` rỗng, nằm giữa các lỗi trong ngày ⇒ băng đỏ VẪN bật, câu lỗi là của lượt đêm", async () => {
    hongGhi();
    expect((await dem(1000)).status).toBe(500);
    const [d] = await prisma.syncLog.findMany();
    expect(d.stats).toBeNull();
    await goi(loiPost, { kind: "META_ADS", workflow: "meta-ads-trong-ngay", lich: "trong-ngay", loi: "sàn nghẽn" });
    expect(await getRecentDataErrorKinds()).toEqual(["META_ADS"]);
    expect((await getLoiDongBoGanNhat()).get("META_ADS")).toMatchObject({ caLuot: null, dong: { error: "DB hỏng" } });
  });

  it("dấu lượt chỉ hai luồng quảng cáo được mang: luồng khác mượn dấu ⇒ 400", async () => {
    expect((await goi(loiPost, { kind: "PANCAKE", workflow: "x", lich: "trong-ngay", loi: "a" })).status).toBe(400);
    expect((await goi(rawPost, { stream: "orders", shopId: "1", payload: "{}", lich: "trong-ngay" })).status).toBe(400);
    expect((await goi(rawPost, { stream: "meta/report", shopId: "act_1", payload: "{}", lich: "khac" })).status).toBe(400);
    expect(await prisma.syncLog.count()).toBe(0);
  });
});

describe("nhật ký và nhãn", () => {
  it("lưu bản thô trong ngày mang dấu; bảng nhật ký Cài đặt bỏ lượt trong ngày, giữ dòng `stats` rỗng", async () => {
    const payload = JSON.stringify({
      data: [{ campaign_id: "C1", date_start: HOM_NAY, date_stop: HOM_NAY, spend: "1000", account_currency: "VND" }],
    });
    const res = await goi(rawPost, { stream: "meta/report", shopId: "act_1", payload, lich: "trong-ngay", chupLuc: new Date().toISOString() });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(await prisma.rawMetaAdsReport.count()).toBe(1);
    await prisma.syncLog.create({ data: { kind: "BACKUP", status: "OK" } });
    expect((await docNhatKyDongBoGanNhat()).map((d) => d.kind)).toEqual(["BACKUP"]);
  });

  it("nhãn đọc đúng lượt ghi sổ trong ngày, không nhận lượt đêm", async () => {
    await dem(1000);
    expect(await docTinhTrangAdsTrongNgay()).toBeNull();
    await goi(adsPost, { source: "META", lich: "trong-ngay", rows: [] });
    expect((await docTinhTrangAdsTrongNgay())?.canhBao).toBe(false);
  });
});
