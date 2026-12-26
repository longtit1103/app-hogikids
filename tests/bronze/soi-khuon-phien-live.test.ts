import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/raw/route";
import { soiKhuonPhienLive } from "@/lib/bronze/soi-khuon-phien-live";
import { prisma } from "@/lib/prisma";

import { SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";

/**
 * Stream live không có Silver: TikTok đổi khuôn thì trước đây lượt đêm vẫn XANH mà phiên mới không hiện ở đâu. Lượt có
 * phiên sai khuôn phải ra dòng đồng bộ ĐỎ, vẫn HTTP 200 và vẫn lưu kho thô.
 */
type Env = { data: { live_stream_sessions: Record<string, unknown>[] } };
const env = (ten: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/tiktokshop/analytics", ten), "utf8")) as Env;

async function gui(payload: unknown) {
  const res = await POST(
    new Request("http://localhost/api/ingest/raw", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ stream: "tiktok/analytics_lives", shopId: SHOP_TIKTOK_SHOP, payload: JSON.stringify(payload) }),
    }),
  );
  const log = await prisma.syncLog.findFirstOrThrow({ orderBy: [{ startedAt: "desc" }, { id: "desc" }] });
  await prisma.syncLog.deleteMany();
  return { ma: res.status, log, canhBao: (log.stats as { warnings: string[] }).warnings.join("\n") };
}

beforeEach(async () => {
  await prisma.syncLog.deleteMany();
  await prisma.rawTiktokShopAnalyticsLive.deleteMany();
});

describe("nạp phiên live: soi khuôn", () => {
  it.each(["shop-lives.json", "shop-lives-202609.json"])("%s: xanh, không báo sai giờ", async (ten) => {
    const { ma, log, canhBao } = await gui(env(ten));
    expect([ma, log.status]).toEqual([200, "OK"]);
    expect(canhBao).not.toContain("giờ bắt đầu");
  });

  it("giờ bắt đầu khuôn lạ ⇒ ĐỎ, HTTP 200, vẫn lưu kho thô; gửi lại y hệt vẫn ĐỎ", async () => {
    const e = env("shop-lives-202609.json");
    e.data.live_stream_sessions[0].start_time = "07/12/2026 00:30";
    for (let lan = 0; lan < 2; lan++) {
      const { ma, log } = await gui(e);
      expect([ma, log.status]).toEqual([200, "ERROR"]);
      expect(log.error).toContain("1/3 phiên live có giờ bắt đầu sai khuôn");
      expect(await prisma.rawTiktokShopAnalyticsLive.count()).toBe(3);
    }
  });

  it("vắng giờ bắt đầu (tài liệu cho phép) ⇒ cảnh báo, không đỏ", async () => {
    const e = env("shop-lives-202609.json");
    delete e.data.live_stream_sessions[0].start_time;
    const { log, canhBao } = await gui(e);
    expect(log.status).toBe("OK");
    expect(canhBao).toContain("1/3 phiên live không có giờ bắt đầu");
  });

  it("phiên của shop trả USD ⇒ cảnh báo đúng số phiên trống doanh số, không đỏ", async () => {
    const { log, canhBao } = await gui(env("shop-lives-202609.json"));
    expect(log.status).toBe("OK");
    expect(canhBao).toContain("2/3 phiên live không đọc được doanh số, đơn hoặc khách");
    expect(canhBao, "không có số nào để mượn thì đừng nói là đang mượn").not.toContain("bản khác trong kho");
  });

  it("phiên của shop phải mượn doanh số của bản kéo trước ⇒ không kể là thiếu, nhưng có cảnh báo riêng", async () => {
    const co = env("shop-lives-202609.json");
    for (const p of co.data.live_stream_sessions.slice(0, 2)) p._tong_theo_phut = { gmv: { amount: "5", currency: "VND" } };
    const du = (await gui(co)).canhBao;
    expect(du).not.toMatch(/không đọc được doanh số|bản khác trong kho/);
    const muon = (await gui(env("shop-lives-202609.json"))).canhBao;
    expect(muon).not.toContain("không đọc được doanh số");
    expect(muon).toContain("2/3 phiên live có bản mới nhất không mang doanh số VND");
  });

  it("bản mới hỏng giờ mà kho còn bản đọc được ⇒ phiên vẫn hiện nên chỉ cảnh báo; gửi lại bản tốt cũng không đỏ", async () => {
    const tot = env("shop-lives-202609.json");
    const hong = env("shop-lives-202609.json");
    hong.data.live_stream_sessions[0].start_time = "khuôn lạ";
    for (const e of [tot, hong, tot]) {
      const { log, canhBao } = await gui(e);
      expect(log.status).toBe("OK");
      if (e === hong) expect(canhBao).toContain("1/3 phiên live có bản mới nhất không đọc được giờ bắt đầu");
    }
  });

  it("phép soi hỏng ⇒ chỉ cảnh báo: dữ liệu đã lưu, trả 500 là n8n bỏ các trang sau", async () => {
    const db = { $queryRaw: async () => { throw new Error("mất kết nối"); } } as never;
    expect(await soiKhuonPhienLive(db, { shopId: "1", seenIds: ["1"] })).toEqual({
      loi: null, canhBao: ["Không soi được khuôn phiên live (mất kết nối)"],
    });
  });
});
