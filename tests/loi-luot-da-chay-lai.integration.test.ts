import { afterAll, beforeEach, describe, expect, it } from "vitest";

const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/loi-luot-n8n/route";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getLoiDongBoGanNhat, getRecentDataErrorKinds } from "@/lib/queries/sync-health";

/**
 * Băng đỏ đồng bộ tắt NGAY khi lượt sau của cùng workflow chạy trọn, thay vì treo đủ 48 giờ. Nửa còn lại quan trọng hơn:
 * mọi ca chưa chắc dữ liệu đã đủ thì băng PHẢI còn đỏ.
 */

const WF = "tiktokshop-analytics-nightly";
const KIND = "TIKTOK_SHOP_ANALYTICS" as const;
const truoc = (gio: number) => new Date(Date.now() - gio * 3_600_000);

type Dong = Partial<Prisma.SyncLogUncheckedCreateInput>;
const ghi = (d: Prisma.SyncLogUncheckedCreateInput) => prisma.syncLog.create({ data: { finishedAt: new Date(), ...d } });
const hong = (gio: number, workflow = WF, them: Dong = {}) =>
  ghi({ kind: KIND, status: "ERROR", error: "rớt mạng", startedAt: truoc(gio), stats: { mode: "loi-luot-n8n", workflow }, ...them });
const xong = (gio: number, workflow = WF, them: Dong = {}) =>
  ghi({ kind: KIND, status: "OK", startedAt: truoc(gio), stats: { mode: "luot-xong-n8n", workflow, phuNgay: 3 }, ...them });
const goi = (body: unknown, secret = SECRET) =>
  POST(
    new Request("http://t/api/ingest/loi-luot-n8n", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify(body),
    }),
  );

beforeEach(async () => {
  await prisma.syncLog.deleteMany({});
});
afterAll(async () => {
  await prisma.syncLog.deleteMany({});
  await prisma.$disconnect();
});

describe("băng đỏ tắt khi lượt sau chạy trọn", () => {
  it("đi qua route thật: báo hỏng ⇒ đỏ, báo xong ⇒ hết đỏ ở cả băng lẫn khối Cài đặt", async () => {
    expect((await goi({ kind: KIND, workflow: WF, luotId: "1", loi: "rớt mạng" })).status).toBe(200);
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
    expect((await getLoiDongBoGanNhat()).get(KIND)?.caLuot?.error).toBe("rớt mạng");

    await new Promise((r) => setTimeout(r, 5));
    expect((await goi({ kind: KIND, workflow: WF, luotId: "2", xong: true, phuNgay: 3 })).status).toBe(200);
    expect(await getRecentDataErrorKinds()).toEqual([]);
    expect((await getLoiDongBoGanNhat()).size).toBe(0);
  });

  it("hỏng lúc đêm, chạy tay lại hỏng rồi mới được, đều trong một ngày ⇒ hết đỏ", async () => {
    await hong(9);
    await hong(3);
    await xong(1);
    expect(await getRecentDataErrorKinds()).toEqual([]);
  });

  it("hỏng hai đêm nhưng ở giữa có lượt trọn ⇒ hết đỏ", async () => {
    await hong(33);
    await xong(20);
    await hong(9);
    await xong(1);
    expect(await getRecentDataErrorKinds()).toEqual([]);
  });
});

it("workflow vừa cài, chưa có dấu xong nào: lỗi cũ nhiều ngày trước không níu băng đỏ của lỗi mới", async () => {
  await hong(90);
  await hong(9);
  await xong(1);
  expect(await getRecentDataErrorKinds()).toEqual([]);
});

describe("chưa chắc dữ liệu đủ ⇒ băng VẪN đỏ", () => {
  it("lượt xong chạy TRƯỚC lần hỏng", async () => {
    await xong(10);
    await hong(9);
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });

  it("lượt sau chỉ có các dòng OK của từng trang (chết giữa chừng), không có dấu xong", async () => {
    await hong(9);
    await ghi({ kind: KIND, status: "OK", startedAt: truoc(1), stats: { mode: "land+transform", stream: "tiktok/analytics_shop" } });
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });

  it("dấu xong của workflow KHÁC", async () => {
    await hong(9);
    await xong(1, "tiktokshop-nightly");
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });

  it("dòng lỗi của một trang (không phải hỏng cả lượt) không được dấu xong xoá", async () => {
    await ghi({ kind: KIND, status: "ERROR", error: "bỏ 1 bản ghi", startedAt: truoc(9), stats: { stream: "tiktok/analytics_shop" } });
    await ghi({ kind: KIND, status: "ERROR", error: "500", startedAt: truoc(8) });
    await xong(1);
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });

  it("dòng báo hỏng thiếu tên workflow", async () => {
    await hong(9, WF, { stats: { mode: "loi-luot-n8n" } });
    await xong(1);
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });

  it("hỏng HAI đêm liền rồi mới chạy trọn, kể cả khi đêm đầu đã ra khỏi cửa sổ 48 giờ", async () => {
    await hong(50);
    await hong(26);
    await xong(2);
    expect(await getRecentDataErrorKinds()).toEqual([KIND]);
  });
});

describe("lượt sau phải phủ ít nhất bằng lượt hỏng", () => {
  const PANCAKE = "pancake-nightly";
  const hongPhu = (gio: number, phuNgay: number) =>
    hong(gio, PANCAKE, { kind: "PANCAKE", stats: { mode: "loi-luot-n8n", workflow: PANCAKE, phuNgay } });
  const xongPhu = (gio: number, phuNgay: number) =>
    xong(gio, PANCAKE, { kind: "PANCAKE", stats: { mode: "luot-xong-n8n", workflow: PANCAKE, phuNgay } });

  it("Chủ nhật hỏng lưới 45 ngày, thứ Hai chỉ kéo 3 ngày ⇒ VẪN đỏ", async () => {
    await hongPhu(25, 45);
    await xongPhu(1, 3);
    expect(await getRecentDataErrorKinds()).toEqual(["PANCAKE"]);
  });

  it("lượt sau phủ bằng hoặc rộng hơn ⇒ hết đỏ", async () => {
    await hongPhu(25, 3);
    await xongPhu(1, 3);
    expect(await getRecentDataErrorKinds()).toEqual([]);
  });

  it("đêm ở giữa chết im lặng (không báo gì) ⇒ VẪN đỏ; lượt trọn ngay đêm trước ⇒ hết đỏ", async () => {
    await xongPhu(72, 3);
    await hongPhu(24, 3);
    await xongPhu(1, 3);
    expect(await getRecentDataErrorKinds()).toEqual(["PANCAKE"]);
    await xongPhu(48, 3);
    expect(await getRecentDataErrorKinds()).toEqual([]);
  });
});

describe("route nhận lời báo xong", () => {
  it("ghi đúng một dòng OK mang dấu, KHÔNG mang `stream`/`lich` để nơi khác không đọc nhầm", async () => {
    await goi({ kind: "TIKTOK_ADS", workflow: "tiktok-business-nightly", luotId: "77", xong: true, phuNgay: 3 });
    const ds = await prisma.syncLog.findMany();
    expect(ds).toHaveLength(1);
    expect(ds[0]).toMatchObject({ kind: "TIKTOK_ADS", status: "OK", error: null });
    expect(ds[0].finishedAt).not.toBeNull();
    expect(ds[0].stats).toEqual({ mode: "luot-xong-n8n", workflow: "tiktok-business-nightly", luotId: "77", phuNgay: 3 });
  });

  it.each([
    ["vừa xong vừa lỗi", { kind: KIND, workflow: WF, xong: true, phuNgay: 3, loi: "x" }],
    ["thiếu số ngày phủ", { kind: KIND, workflow: WF, xong: true }],
    ["xong: false", { kind: KIND, workflow: WF, xong: false }],
    ["kind lạ", { kind: "BACKUP", workflow: WF, xong: true, phuNgay: 3 }],
    ["lượt trong ngày", { kind: "TIKTOK_ADS", workflow: "tiktok-ads-trong-ngay", xong: true, phuNgay: 3, lich: "trong-ngay" }],
  ])("%s ⇒ 400, không ghi gì", async (_ten, body) => {
    expect((await goi(body)).status).toBe(400);
    expect(await prisma.syncLog.count()).toBe(0);
  });

  it("sai khoá ⇒ 401, không ghi gì", async () => {
    expect((await goi({ kind: KIND, workflow: WF, xong: true, phuNgay: 3 }, "sai")).status).toBe(401);
    expect(await prisma.syncLog.count()).toBe(0);
  });
});
