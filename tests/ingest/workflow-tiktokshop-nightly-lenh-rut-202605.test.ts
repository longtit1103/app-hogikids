import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";

/**
 * Khối "(3) PAYMENTS" của workflow `tiktokshop-nightly`: lệnh rút tiền TikTok về ngân hàng (nguồn "Tiền đã về" và Sổ
 * quỹ) phải kéo từ bản 202605 — bản 202309 TikTok ghi ngừng hỗ trợ sau 15/08/2026.
 *
 * Chạy THẬT cả node Code với `httpRequest` giả, không dò chuỗi: phiên bản nằm trong đường dẫn ĐƯỢC KÝ, nên phải thấy
 * đúng đường dẫn đi ra ngoài và đúng trang thô đi vào app.
 */

type YeuCau = { method: string; url: string; qs?: Record<string, unknown>; body?: { stream: string; shopId: string; payload: string } };

const JS = (
  JSON.parse(readFileSync(path.resolve(process.cwd(), "n8n/tiktokshop-nightly.json"), "utf8")) as {
    nodes: { type: string; parameters: { jsCode?: string } }[];
  }
).nodes.find((n) => n.type === "n8n-nodes-base.code")!.parameters.jsCode!;

const BAY_GIO = new Date("2026-12-26T02:00:00+07:00");
const GIAY = BAY_GIO.getTime() / 1000;
const APP = "http://app.test";
const TIKTOK = "https://open-api.tiktokglobalshop.com";

const KHOA = {
  n8nAppUrl: APP,
  n8nIngestSecret: "ingest",
  n8nTokenVaultSecret: "vault",
  tiktokShopAppKey: "key",
  tiktokShopAppSecret: "secret",
  tiktokShopCipher: "cipher",
  tiktokShopShopId: SHOP_TIKTOK_SHOP,
};

/** Trang 202605 nguyên văn: id 19 chữ số, không có `reserve_amount`. */
const trangLenhRut = (id: string, tokenSau: string) =>
  `{"code":0,"message":"Success","data":{"next_page_token":"${tokenSau}","payments":[{"id":"${id}","status":"PAID",` +
  `"create_time":1798000000,"paid_time":1798003600,"amount":{"value":"1800000","currency":"VND"},` +
  `"settlement_amount":{"value":"1800000","currency":"VND"},"bank_account":"********0000"}]}}`;

const TRANG_RONG = `{"code":0,"message":"Success","data":{"next_page_token":"","statements":[]}}`;

async function chayNode(traLenhRut: (qs: Record<string, unknown>) => string) {
  vi.useFakeTimers({ now: BAY_GIO });
  const yeuCau: YeuCau[] = [];
  const httpRequest = async (r: YeuCau) => {
    yeuCau.push(r);
    if (r.url === `${APP}/api/ingest/tiktok-token`) {
      expect(r.method, "token còn hạn ⇒ không được ghi/gia hạn").toBe("GET");
      return { accessToken: "a", refreshToken: "r", accessTokenExpireAt: GIAY + 6 * 86400, savedAt: GIAY };
    }
    if (r.url === `${APP}/api/ingest/raw`) return { stats: { landed: 1 } };
    if (r.url.endsWith("/payments")) return traLenhRut(r.qs!);
    if (r.url === `${TIKTOK}/finance/202309/statements`) return TRANG_RONG;
    throw new Error(`gọi ngoài dự kiến: ${r.url}`);
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const chay = new AsyncFunction("$input", "$execution", "require", JS).call(
    { helpers: { httpRequest } },
    { all: () => Object.entries(KHOA).map(([key, value]) => ({ json: { key, value } })) },
    { mode: "production", id: "1" },
    (ten: string) => process.getBuiltinModule(ten),
  ) as Promise<unknown>;
  const ket = chay.then(
    () => null,
    (e: Error) => e,
  );
  await vi.runAllTimersAsync();
  return { loi: await ket, yeuCau };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("tiktokshop-nightly — kéo lệnh rút bản 202605", () => {
  it("gọi đúng một phiên bản 202605, giữ cửa sổ 7 ngày + cách lọc cũ, đi hết trang, gửi trang thô nguyên văn", async () => {
    const trang1 = trangLenhRut("3616084732377269931", "trang-2");
    const trang2 = trangLenhRut("3616084732377269932", "");
    const { loi, yeuCau } = await chayNode((qs) => (qs.page_token === "trang-2" ? trang2 : trang1));

    expect(loi).toBeNull();
    const goi = yeuCau.filter((r) => r.url.includes("payments"));
    expect(goi.map((r) => r.url)).toEqual([
      `${TIKTOK}/finance/202605/payments`,
      `${TIKTOK}/finance/202605/payments`,
    ]);
    expect(goi[0].qs).toMatchObject({
      sort_field: "create_time",
      create_time_ge: GIAY - 7 * 86400,
      create_time_lt: GIAY,
      page_size: 50,
      shop_cipher: "cipher",
    });
    expect(goi.map((r) => r.qs!.page_token)).toEqual([undefined, "trang-2"]);

    const land = yeuCau.filter((r) => r.body?.stream === "tiktok/payments");
    expect(land.map((r) => r.body!.payload)).toEqual([trang1, trang2]);
    expect(land.every((r) => r.body!.shopId === KHOA.tiktokShopShopId)).toBe(true);
  });

  it("TikTok từ chối bản mới ⇒ lượt ĐỎ, nêu rõ phần payments, không land gì cho lệnh rút", async () => {
    const { loi, yeuCau } = await chayNode(() => `{"code":36009003,"message":"Internal error"}`);

    expect(loi?.message).toMatch(/payments: .*\/finance\/202605\/payments: code=36009003/);
    expect(yeuCau.some((r) => r.body?.stream === "tiktok/payments")).toBe(false);
  });
});
