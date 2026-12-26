import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { SyncSection } from "@/components/settings/sync-section";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Khối cảnh báo đồng bộ ở Cài đặt: câu đoán "thường do token hết hạn" chỉ được hiện khi app KHÔNG có câu lỗi thật nào.
 * Đoán bên cạnh lỗi thật là dẫn chủ shop đi thay token trong khi nguyên nhân nằm ngay dòng dưới.
 */

const DOAN = /thường do token hết hạn/;

const ghiLoi = (d: Omit<Prisma.SyncLogUncheckedCreateInput, "status">) =>
  prisma.syncLog.create({ data: { finishedAt: new Date(), ...d, status: "ERROR" } });
const ve = async () => renderToStaticMarkup(await SyncSection({ syncLogs: [] }));

beforeEach(async () => {
  await prisma.syncLog.deleteMany({});
});
afterAll(async () => {
  await prisma.syncLog.deleteMany({});
  await prisma.$disconnect();
});

describe("cảnh báo lỗi đồng bộ ở Cài đặt", () => {
  it("có câu lỗi của lượt n8n ⇒ hiện câu đó, KHÔNG đoán token", async () => {
    await ghiLoi({ kind: "TIKTOK_SHOP", error: "TikTok từ chối /payments: code=36009004", stats: { mode: "loi-luot-n8n" } });
    const html = await ve();
    expect(html).toContain("Đồng bộ TikTok Shop (phí/đối soát) có lỗi trong 48 giờ gần đây");
    expect(html).toContain("TikTok từ chối /payments: code=36009004");
    expect(html, "một lỗi thì một dòng, không lặp").not.toContain("Lỗi gần nhất");
    expect(html).not.toMatch(DOAN);
  });

  it("chỉ có dòng nhật ký lỗi thường (trang kéo, bước đếm) ⇒ hiện câu MỚI NHẤT, không đoán", async () => {
    await ghiLoi({ kind: "PANCAKE", error: "lỗi cũ", startedAt: new Date(Date.now() - 3600_000) });
    await ghiLoi({ kind: "PANCAKE", error: "Kéo Pancake lỗi 1 lượt: purchases/kho", stats: { stream: "purchases" } });
    const html = await ve();
    expect(html).toContain("Kéo Pancake lỗi 1 lượt: purchases/kho");
    expect(html).not.toContain("lỗi cũ");
    expect(html).not.toMatch(DOAN);
  });

  it("vừa có lỗi cả lượt vừa có dòng lỗi thường ⇒ hiện CẢ HAI: câu của lượt hay chỉ là 'status code 500', lý do ở dòng kia", async () => {
    await ghiLoi({ kind: "PANCAKE", error: "cả lượt đêm hỏng", stats: { mode: "loi-luot-n8n" }, startedAt: new Date(Date.now() - 60_000) });
    await ghiLoi({ kind: "PANCAKE", error: "một trang hỏng" });
    const html = await ve();
    expect(html).toMatch(/Lượt n8n hỏng gần nhất[^<]*cả lượt đêm hỏng/);
    expect(html).toMatch(/Lỗi gần nhất[^<]*một trang hỏng/);
    expect(html).not.toMatch(DOAN);
  });

  it("dòng lỗi không ghi lý do ⇒ vẫn giữ câu đoán để có hướng mà kiểm", async () => {
    await ghiLoi({ kind: "META_ADS", error: null });
    await ghiLoi({ kind: "META_ADS", error: "" });
    expect(await ve()).toMatch(DOAN);
  });

  it("mỗi luồng xét riêng: luồng có lỗi thật không đoán, luồng không có lý do vẫn đoán", async () => {
    await ghiLoi({ kind: "TIKTOK_ADS", error: "VAT ngoài dải" });
    await ghiLoi({ kind: "META_ADS", error: null });
    const html = await ve();
    expect(html).toContain("VAT ngoài dải");
    expect(html.match(new RegExp(DOAN, "g"))).toHaveLength(1);
  });

  it("lỗi đã quá 48 giờ ⇒ không cảnh báo gì", async () => {
    await ghiLoi({ kind: "TIKTOK_SHOP", error: "cũ quá", startedAt: new Date(Date.now() - 49 * 3600_000) });
    const html = await ve();
    expect(html).not.toContain("cũ quá");
    expect(html).not.toContain("có lỗi trong");
  });
});
