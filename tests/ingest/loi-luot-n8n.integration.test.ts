import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

// INGEST_SECRET phải set TRƯỚC khi gọi handler (requireIngestSecret đọc process.env lúc chạy).
const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/loi-luot-n8n/route";
import { thuGiuKhoaPhucHoi } from "@/lib/backup/khoa-bao-tri";
import { prisma } from "@/lib/prisma";
import { getLoiLuotN8nGanNhat, getRecentDataErrorKinds } from "@/lib/queries/sync-health";

import { donKhoaPhucHoi } from "../helpers/khoa-bao-tri-reset";

/**
 * POST /api/ingest/loi-luot-n8n — workflow n8n báo lượt HỎNG về app (DB test `hogikids_test`). Lỗi phía nguồn (token,
 * VAT ngoài dải, advertiser hỏng, tín dụng/hoá đơn hỏng…) trước đây chỉ để lại execution đỏ trong n8n: app không có
 * dòng `SyncLog` nào ⇒ banner đồng bộ im, chủ shop không thấy. Route ghi MỘT dòng ERROR đúng `kind` để banner bật.
 */

const makeReq = (body: unknown, secret: string | null = SECRET) =>
  new Request("http://t/api/ingest/loi-luot-n8n", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(secret ? { authorization: `Bearer ${secret}` } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const HOP_LE = {
  kind: "TIKTOK_ADS",
  workflow: "tiktok-business-nightly",
  luotId: "104563",
  loi: "TIKTOK_BUSINESS: tỉ lệ VAT đo được 25.00% nằm ngoài dải cho phép 3–20% ⇒ DỪNG",
};

beforeEach(async () => {
  await prisma.syncLog.deleteMany({});
});

afterEach(() => {
  donKhoaPhucHoi();
});

afterAll(async () => {
  await prisma.syncLog.deleteMany({});
  await prisma.$disconnect();
});

describe("POST /api/ingest/loi-luot-n8n", () => {
  it("sai bearer ⇒ 401, không ghi dòng nào", async () => {
    const res = await POST(makeReq(HOP_LE, null));
    expect(res.status).toBe(401);
    expect(await prisma.syncLog.count()).toBe(0);
  });

  it("hợp lệ ⇒ MỘT dòng SyncLog ERROR đúng kind, kèm câu lỗi + workflow + mã lượt ⇒ banner đồng bộ bật", async () => {
    const res = await POST(makeReq(HOP_LE));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const dong = await prisma.syncLog.findMany();
    expect(dong).toHaveLength(1);
    expect(dong[0].kind).toBe("TIKTOK_ADS");
    expect(dong[0].status).toBe("ERROR");
    expect(dong[0].finishedAt).not.toBeNull();
    expect(dong[0].error).toBe(HOP_LE.loi);
    expect(dong[0].stats).toEqual({ mode: "loi-luot-n8n", workflow: "tiktok-business-nightly", luotId: "104563" });

    expect(await getRecentDataErrorKinds()).toContain("TIKTOK_ADS");
  });

  it("lượt meta-ads-nightly hỏng ⇒ nhận META_ADS, banner bật và Cài đặt đọc được nguyên câu", async () => {
    const loi = "TOKEN META CHẾT, Meta không nhận token đang lưu nữa.";
    const res = await POST(makeReq({ kind: "META_ADS", workflow: "meta-ads-nightly", luotId: "200123", loi }));
    expect(res.status).toBe(200);
    expect(await getRecentDataErrorKinds()).toEqual(["META_ADS"]);
    expect((await getLoiLuotN8nGanNhat()).get("META_ADS")?.error).toBe(loi);
  });

  it.each([
    ["TIKTOK_SHOP", "tiktokshop-nightly"],
    ["TIKTOK_SHOP_ANALYTICS", "tiktokshop-analytics-nightly"],
    ["PANCAKE", "pancake-nightly"],
  ] as const)("lượt đêm %s hỏng ⇒ nhận, banner bật và Cài đặt đọc được nguyên câu", async (kind, workflow) => {
    const loi = `lượt ${workflow} hỏng`;
    expect((await POST(makeReq({ kind, workflow, luotId: "214706", loi }))).status).toBe(200);
    expect(await getRecentDataErrorKinds()).toEqual([kind]);
    expect((await getLoiLuotN8nGanNhat()).get(kind)?.error).toBe(loi);
  });

  it("Cài đặt đọc được câu lỗi lượt MỚI NHẤT của từng kind (bảng 10 dòng trôi mất trước sáng); dòng ERROR khác không lẫn vào", async () => {
    expect((await POST(makeReq({ ...HOP_LE, loi: "lượt cũ" }))).status).toBe(200);
    await new Promise((r) => setTimeout(r, 5));
    expect((await POST(makeReq({ ...HOP_LE, loi: "lượt mới" }))).status).toBe(200);
    // Trang ingest lỗi thường (không phải lời báo lượt) — mới hơn cả, cùng kind: không được che câu lỗi lượt.
    await prisma.syncLog.create({
      data: { kind: "TIKTOK_ADS", status: "ERROR", finishedAt: new Date(), error: "trang raw hỏng", stats: { stream: "x" } },
    });
    // Lỗi lượt quá cửa sổ 48h ⇒ không hiện.
    await prisma.syncLog.create({
      data: {
        kind: "META_ADS",
        status: "ERROR",
        startedAt: new Date(Date.now() - 49 * 3600 * 1000),
        finishedAt: new Date(),
        error: "cũ quá",
        stats: { mode: "loi-luot-n8n", workflow: "meta-ads-nightly" },
      },
    });
    const loi = await getLoiLuotN8nGanNhat();
    expect([...loi.keys()]).toEqual(["TIKTOK_ADS"]);
    expect(loi.get("TIKTOK_ADS")?.error).toBe("lượt mới");
  });

  it("không có luotId (execution không có id) ⇒ vẫn ghi, stats không mang luotId", async () => {
    const { luotId: _bo, ...khongMa } = HOP_LE;
    expect((await POST(makeReq(khongMa))).status).toBe(200);
    const dong = await prisma.syncLog.findFirstOrThrow();
    expect(dong.stats).toEqual({ mode: "loi-luot-n8n", workflow: "tiktok-business-nightly" });
  });

  it.each([
    ["kind BACKUP (không phải luồng dữ liệu n8n)", { ...HOP_LE, kind: "BACKUP" }],
    ["kind lạ", { ...HOP_LE, kind: "SHOPEE" }],
    ["thiếu câu lỗi", { ...HOP_LE, loi: "" }],
    ["câu lỗi quá dài", { ...HOP_LE, loi: "x".repeat(4001) }],
    ["luotId sai khuôn", { ...HOP_LE, luotId: "undefined lượt" }],
    ["workflow sai khuôn", { ...HOP_LE, workflow: "Tiktok Business!" }],
  ])("%s ⇒ 400, không ghi", async (_ten, body) => {
    const res = await POST(makeReq(body));
    expect(res.status).toBe(400);
    expect(await prisma.syncLog.count()).toBe(0);
  });

  it("body không phải JSON ⇒ 400", async () => {
    expect((await POST(makeReq("{hỏng"))).status).toBe(400);
  });

  it("đang phục hồi ⇒ 503, KHÔNG đẻ dòng (dòng ghi lúc này bị bản lùi xoá mất — n8n vẫn đỏ)", async () => {
    expect(thuGiuKhoaPhucHoi()).not.toBeNull();
    const res = await POST(makeReq(HOP_LE));
    expect(res.status).toBe(503);
    expect(await prisma.syncLog.count()).toBe(0);
  });
});
