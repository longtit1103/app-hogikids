import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Đơn affiliate của lượt 02:30: khi tổng số dòng chia hết cho page_size (20), TikTok vẫn phát `next_page_token` ở trang
 * đầy cuối cùng, và trang kế tiếp KHÔNG còn đơn nào, mất hẳn khoá `orders` (suy từ ba đêm hỏng 14/12, 16/12/2026 và
 * 01/01/2027: 68, 73, 104 trang đầy). Chưa thấy nội dung thật của trang đó nên test phủ mọi dạng rỗng có thể gặp.
 *
 * Chạy THẬT cả node Code với `httpRequest` giả. Hai điều phải giữ cùng lúc:
 *  - đã nhận ĐÚNG BẰNG `total_count` của trang 1 thì trang rỗng là hết dữ liệu: lượt xanh, không gửi trang rỗng sang app;
 *  - chưa khớp thì vẫn ĐỎ và nêu đúng hai con số, vì coi trang rỗng là "hết" lúc đó chính là cắt cụt trong im lặng.
 */

type YeuCau = {
  url: string;
  qs?: { page_token?: string };
  body?: { stream?: string; payload?: string; loi?: string; xong?: boolean };
};
type Log = { level: string; message: string };
type Don = { id: string; create_time: number; skus: { sku_id: string }[] };

const APP = "http://app.test";
const BAT_DAU = new Date("2027-01-01T02:30:00+07:00");
const KHOA = {
  n8nAppUrl: APP,
  n8nIngestSecret: "bi-mat-ingest",
  n8nTokenVaultSecret: "bi-mat-kho-token",
  tiktokShopAppKey: "app-key-gia",
  tiktokShopAppSecret: "app-secret-gia",
  tiktokShopCipher: "cipher-gia",
  tiktokShopShopId: "1",
};

const JS = (
  JSON.parse(readFileSync(path.resolve(process.cwd(), "n8n/tiktokshop-analytics-nightly.json"), "utf8")) as {
    nodes: { type: string; parameters: { jsCode?: string } }[];
  }
).nodes.find((n) => n.type === "n8n-nodes-base.code")!.parameters.jsCode!;

const phanHoi = (data: Record<string, unknown>) => JSON.stringify({ code: 0, data, message: "Success" });

/** `soDong` đơn giả liên tiếp, mỗi đơn một dòng SKU. */
const dsDon = (tuSo: number, soDong: number): Don[] =>
  Array.from({ length: soDong }, (_, i) => ({
    id: `don-gia-${tuSo + i}`,
    create_time: BAT_DAU.getTime() / 1000 - 5 * 86_400,
    skus: [{ sku_id: `sku-gia-${tuSo + i}` }],
  }));

/** Trang đầy 20 dòng thứ `so` (từ 1), luôn kèm token trang kế. */
const trangDay = (so: number, tong: number) =>
  phanHoi({ orders: dsDon((so - 1) * 20, 20), total_count: tong, next_page_token: `token-trang-${so + 1}` });

/** Chạy cả node với các trang affiliate cho trước (một lát 60 ngày). Hỏi quá số trang đã khai thì ném lỗi. */
async function chayLuot(trangAffiliate: string[]) {
  vi.useFakeTimers({ now: BAT_DAU });
  vi.spyOn(console, "log").mockImplementation(() => {});
  const daLand: string[] = [];
  const tokenDaHoi: (string | undefined)[] = [];
  const baoApp: NonNullable<YeuCau["body"]>[] = [];

  const httpRequest = async (r: YeuCau) => {
    if (r.url === `${APP}/api/ingest/tiktok-token`) {
      return { accessToken: "token-gia", accessTokenExpireAt: BAT_DAU.getTime() / 1000 + 86_400 };
    }
    if (r.url === `${APP}/api/ingest/loi-luot-n8n`) {
      baoApp.push(r.body!);
      return { ok: true };
    }
    if (r.url.startsWith(APP)) {
      if (r.body?.stream !== "tiktok/affiliate_orders") return { stats: { landed: 0, seen: 0, skippedNoId: 0 } };
      daLand.push(r.body.payload!);
      const { orders } = (JSON.parse(r.body.payload!) as { data: { orders: { _don_id: string; sku_id: string }[] } }).data;
      const seen = new Set(orders.map((d) => `${d._don_id}:${d.sku_id}`)).size; // app đếm khoá PHÂN BIỆT
      return { stats: { landed: seen, seen, skippedNoId: 0 } };
    }
    if (r.url.endsWith("/affiliate_seller/202410/orders/search")) {
      const trang = trangAffiliate[tokenDaHoi.length];
      tokenDaHoi.push(r.qs?.page_token);
      if (trang === undefined) throw new Error(`hỏi thừa trang ${tokenDaHoi.length}`);
      return trang;
    }
    if (r.url.endsWith("/shop/performance")) {
      return phanHoi({ latest_available_date: "2099-01-01", performance: { intervals: [] } });
    }
    return phanHoi({ next_page_token: "", total_count: 0, latest_available_date: "2099-01-01" });
  };

  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const ket = (
    new AsyncFunction("$input", "$execution", "require", JS).call(
      { helpers: { httpRequest } },
      { all: () => Object.entries(KHOA).map(([key, value]) => ({ json: { key, value } })) },
      { mode: "trigger", id: "1" },
      (ten: string) => process.getBuiltinModule(ten),
    ) as Promise<{ json: { logs: Log[]; affiliate: { dongSku: number } } }[]>
  ).then(
    ([{ json }]) => ({ loi: null as string | null, logs: json.logs, dongSku: json.affiliate.dongSku }),
    (e: Error) => ({ loi: e.message as string | null, logs: [] as Log[], dongSku: null }),
  );
  await vi.runAllTimersAsync();
  return {
    ...(await ket),
    daLand,
    tokenDaHoi,
    baoXong: baoApp.filter((b) => b.xong === true).length,
    baoLoi: baoApp.filter((b) => b.xong !== true).map((b) => String(b.loi)),
  };
}

const vetTrangRong = (logs: Log[]) => logs.filter((l) => l.message.includes("tiktok/affiliate_orders") && l.message.includes("trang 3"));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Mọi dạng "trang không còn đơn nào" có thể gặp; `tong` là total_count của trang 1. */
const DANG_RONG: [string, (tong: number) => Record<string, unknown>][] = [
  ["vắng orders, total_count bằng tổng", (tong) => ({ total_count: tong })],
  ["vắng orders, total_count = 0", () => ({ total_count: 0 })],
  ["vắng orders, vắng total_count", () => ({})],
  ["orders = []", (tong) => ({ orders: [], total_count: tong })],
  ["orders = [], total_count = 0", () => ({ orders: [], total_count: 0 })],
  ["orders = null", (tong) => ({ orders: null, total_count: tong })],
  ["vẫn kèm next_page_token mới", (tong) => ({ total_count: tong, next_page_token: "token-thua" })],
  ["lặp lại đúng next_page_token vừa dùng", (tong) => ({ total_count: tong, next_page_token: "token-trang-3" })],
];

describe("đơn affiliate: trang rỗng sau trang đầy cuối cùng", () => {
  it.each(DANG_RONG)("đã nhận đủ 40/40 dòng, trang 3 %s ⇒ lượt xanh, chỉ gửi 2 trang, có ghi vết", async (_ten, rong) => {
    const kq = await chayLuot([trangDay(1, 40), trangDay(2, 40), phanHoi(rong(40))]);
    expect(kq.loi).toBeNull();
    expect(kq.tokenDaHoi).toEqual([undefined, "token-trang-2", "token-trang-3"]);
    expect(kq.daLand).toHaveLength(2);
    expect(kq.dongSku).toBe(40);
    expect(kq.baoXong).toBe(1);
    expect(kq.baoLoi).toHaveLength(0);
    expect(vetTrangRong(kq.logs)).toEqual([{ level: "INFO", message: expect.stringContaining("40") }]);
  });

  it.each(DANG_RONG)("mới nhận 40/60 dòng, trang 3 %s ⇒ ĐỎ, nêu đúng hai con số và số trang", async (_ten, rong) => {
    const kq = await chayLuot([trangDay(1, 60), trangDay(2, 60), phanHoi(rong(60))]);
    expect(kq.loi).toMatch(/TRANG 3 .*đã nhận 40 dòng SKU.*total_count=60/);
    expect(kq.loi, "chưa biết vì sao trang rỗng thì không được đổ cho API").not.toMatch(/hợp đồng API|đã đổi/);
    expect(kq.daLand).toHaveLength(2);
    expect(kq.tokenDaHoi, "không đi tiếp theo token của trang rỗng").toHaveLength(3);
    expect(kq.baoXong).toBe(0);
    expect(kq.baoLoi).toHaveLength(1);
  });

  it("đã nhận đủ 40/40 nhưng chính trang rỗng báo tổng 60 ⇒ ĐỎ: sàn tự nói còn dữ liệu", async () => {
    const kq = await chayLuot([trangDay(1, 40), trangDay(2, 40), phanHoi({ total_count: 60, next_page_token: "token-trang-4" })]);
    expect(kq.loi).toMatch(/TRANG 3 .*đã nhận 40 dòng SKU, trang 1 báo total_count=40, trang rỗng báo total_count=60/);
    expect(kq.tokenDaHoi).toHaveLength(3);
    expect(kq.baoXong).toBe(0);
  });

  it("trang 2 đã rỗng khi mới nhận 20/40 dòng ⇒ ĐỎ", async () => {
    const kq = await chayLuot([trangDay(1, 40), phanHoi({ total_count: 40 })]);
    expect(kq.loi).toMatch(/TRANG 2 .*đã nhận 20 dòng SKU.*total_count=40/);
    expect(kq.daLand).toHaveLength(1);
  });

  it("một dòng lặp ở hai đầu cùng trang làm app chỉ thấy 39/40 ⇒ trang rỗng không che được, vẫn ĐỎ", async () => {
    const don = dsDon(20, 20);
    don[19] = don[0];
    const kq = await chayLuot([
      trangDay(1, 40),
      phanHoi({ orders: don, total_count: 40, next_page_token: "token-trang-3" }),
      phanHoi({ total_count: 40 }),
    ]);
    expect(kq.loi).toMatch(/đã nhận 39 dòng SKU.*total_count=40/);
  });
});

describe("đơn affiliate: những trang KHÔNG được coi là rỗng", () => {
  it.each([
    ["object", { orders: { a: 1 }, total_count: 40 }],
    ["chuỗi", { orders: "khong-phai-mang", total_count: 40 }],
    ["chuỗi rỗng", { orders: "", total_count: 40 }],
    ["object, total_count = 0", { orders: {}, total_count: 0 }],
  ])("đã nhận đủ 40/40 nhưng orders sai kiểu (%s) ⇒ ĐỎ", async (_ten, data) => {
    const kq = await chayLuot([trangDay(1, 40), trangDay(2, 40), phanHoi(data)]);
    expect(kq.loi).toContain("KHÔNG có mảng 'data.orders'");
    expect(kq.daLand).toHaveLength(2);
    expect(kq.baoXong).toBe(0);
  });

  it("đã nhận đủ 40/40 mà trang 3 báo total_count = 0 nhưng vẫn CÓ đơn ⇒ ĐỎ, không bỏ đơn trong im lặng", async () => {
    const kq = await chayLuot([trangDay(1, 40), trangDay(2, 40), phanHoi({ orders: dsDon(40, 1), total_count: 0 })]);
    expect(kq.loi).toMatch(/total_count=0 xuất hiện Ở TRANG 3/);
    expect(kq.daLand).toHaveLength(2);
  });

  it("trang cuối lẻ (45 dòng) ⇒ như cũ: 3 trang, 3 lần gửi, không ghi vết trang rỗng", async () => {
    const kq = await chayLuot([
      trangDay(1, 45),
      trangDay(2, 45),
      phanHoi({ orders: dsDon(40, 5), total_count: 45, next_page_token: "" }),
    ]);
    expect(kq.loi).toBeNull();
    expect(kq.daLand).toHaveLength(3);
    expect(kq.dongSku).toBe(45);
    expect(kq.baoXong).toBe(1);
    expect(vetTrangRong(kq.logs)).toHaveLength(0);
  });

  it.each([
    ["total_count > 0 mà vắng orders", { total_count: 5 }, "KHÔNG có mảng 'data.orders'"],
    ["total_count > 0 mà orders = null", { orders: null, total_count: 5 }, "KHÔNG có mảng 'data.orders'"],
    ["total_count > 0 mà orders = []", { orders: [], total_count: 5 }, "app nhận 0 dòng SKU nhưng sàn báo total_count=5"],
    ["vắng total_count", { orders: dsDon(0, 1) }, "không đọc được 'total_count'"],
  ])("trang 1 %s ⇒ vẫn ĐỎ như cũ", async (_ten, data, cau) => {
    const kq = await chayLuot([phanHoi(data)]);
    expect(kq.loi).toContain(cau);
    expect(kq.baoXong).toBe(0);
  });
});
