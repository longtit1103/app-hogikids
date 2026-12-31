import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Lượt chỉ số TikTok 02:30 gặp rớt mạng (DNS máy chủ không trả lời trong chốc lát) thì chờ rồi thử lại, thay vì đỏ cả
 * lượt vì một request. Chạy THẬT cả node Code với `httpRequest` giả và đồng hồ giả. Ba điều phải giữ:
 *  - hết lượt thử thì vẫn ĐỎ và vẫn báo về app, không nuốt lỗi;
 *  - thời gian mất vì rớt mạng có trần cho CẢ LƯỢT, để không lấn sang lượt Pancake 03:00; 429/5xx không tính vào trần;
 *  - chỉ thử lại request ĐỌC TikTok; lỗi quyền, lỗi app thì dừng ngay như trước.
 */

type YeuCau = { method: string; url: string; body?: { stream?: string; loi?: string; xong?: boolean; } };
type Log = { level: string; message: string };

const APP = "http://app.test";
const TIKTOK_AFFILIATE = "/affiliate_seller/202410/orders/search";
const TIKTOK_PHEU = "/shop/performance";
const BAT_DAU = new Date("2026-12-29T02:30:00+07:00");
const PHUT = 60_000;
const DNS = "getaddrinfo EAI_AGAIN open-api.tiktokglobalshop.com";

/**
 * Lỗi đúng hình dạng Code node nhận trên n8n 2.14.2 (đo 25/12/2026): object thường, KHÔNG phải `Error`, mã HTTP nằm ở
 * `status`, và `config` mang nguyên token.
 */
const loiN8n = (message: string, code: string, status?: number) => ({
  message,
  name: "AxiosError",
  code,
  config: { headers: { "x-tts-access-token": "token-gia" } },
  ...(status ? { status } : {}),
});
const loiDns = () => loiN8n(DNS, "EAI_AGAIN");
const loiHttp = (status: number) =>
  loiN8n(`Request failed with status code ${status}`, status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", status);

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

const la = (r: YeuCau, duoi: string) => r.url.endsWith(duoi);

/** Câu trả lời của một lượt sạch: TikTok không có bản ghi nào trong cửa sổ. */
function traLoiSach(r: YeuCau): unknown {
  if (la(r, "/api/ingest/tiktok-token")) {
    return { accessToken: "token-gia", accessTokenExpireAt: BAT_DAU.getTime() / 1000 + 86_400 };
  }
  if (r.url.startsWith(APP)) return { ok: true, stats: { landed: 0, seen: 0 } };
  if (la(r, TIKTOK_PHEU)) {
    return '{"code":0,"data":{"latest_available_date":"2099-01-01","performance":{"intervals":[]}}}';
  }
  return '{"code":0,"data":{"next_page_token":"","total_count":0,"latest_available_date":"2099-01-01"}}';
}

/** `hong(r, lan)` ném lỗi thì request hỏng; `lan` = lần thứ mấy URL đó được gọi (từ 1). */
async function chayLuot(hong: (r: YeuCau, lan: number) => void | Promise<void>, khoaThem: Record<string, string> = {}) {
  vi.useFakeTimers({ now: BAT_DAU });
  vi.spyOn(console, "log").mockImplementation(() => {});
  const yeuCau: YeuCau[] = [];
  const httpRequest = async (r: YeuCau) => {
    yeuCau.push(r);
    await hong(r, yeuCau.filter((x) => x.url === r.url).length);
    return traLoiSach(r);
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  let xongLuc = 0;
  const ket = (
    new AsyncFunction("$input", "$execution", "require", JS).call(
      { helpers: { httpRequest } },
      { all: () => Object.entries({ ...KHOA, ...khoaThem }).map(([key, value]) => ({ json: { key, value } })) },
      { mode: "trigger", id: "1" },
      (ten: string) => process.getBuiltinModule(ten),
    ) as Promise<{ json: { logs: Log[] } }[]>
  )
    .then(
      ([{ json }]) => ({ loi: null as string | null, logs: json.logs }),
      (e: Error) => ({ loi: e.message as string | null, logs: [] as Log[] }),
    )
    .finally(() => {
      xongLuc = Date.now();
    });
  await vi.runAllTimersAsync();
  const { loi, logs } = await ket;
  return {
    loi,
    logs,
    matMs: xongLuc - BAT_DAU.getTime(),
    dem: (duoi: string) => yeuCau.filter((r) => la(r, duoi)).length,
    baoApp: yeuCau.filter((r) => la(r, "/api/ingest/loi-luot-n8n") && r.body?.xong !== true).map((r) => String(r.body?.loi)),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("tiktokshop-analytics-nightly: rớt mạng thì thử lại", () => {
  it.each([
    ["đơn affiliate (POST)", TIKTOK_AFFILIATE],
    ["phễu shop (GET)", TIKTOK_PHEU],
  ])("%s: DNS hỏng hai lần rồi lên lại ⇒ lượt xanh, không báo lỗi về app, có ghi vết", async (_ten, duoi) => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, duoi) && lan <= 2) throw loiDns();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(duoi)).toBe(3);
    expect(kq.baoApp).toHaveLength(0);
    const vet = kq.logs.filter((l) => l.message.includes("rớt mạng")).map((l) => l.message);
    expect(vet).toHaveLength(2);
    expect(vet[0]).toContain("chờ 5s rồi thử lại (lần 1/5)");
    expect(vet[1]).toContain("chờ 15s rồi thử lại (lần 2/5)");
  });

  it.each([
    ["đứt kết nối", () => loiN8n("socket hang up", "ECONNRESET")],
    ["quá giờ", () => loiN8n("timeout of 300000ms exceeded", "ECONNABORTED")],
    ["từ chối kết nối", () => loiN8n("connect ECONNREFUSED 1.2.3.4:443", "ECONNREFUSED")],
  ])("nhận ra lỗi mạng: %s", async (_ten, tao) => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, TIKTOK_AFFILIATE) && lan === 1) throw tao();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(2);
  });

  it("mạng hỏng suốt ⇒ thử lại đúng 5 lần rồi ĐỎ, báo về app một lần kèm lỗi gốc", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, TIKTOK_AFFILIATE)) throw loiDns();
    });
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(6);
    expect(kq.loi).toContain(DNS);
    expect(kq.loi).toContain("đã thử lại 5 lần");
    expect(kq.baoApp).toHaveLength(1);
    expect(kq.baoApp[0]).toContain(DNS);
    expect(kq.baoApp[0]).not.toContain("token-gia");
    expect(kq.matMs).toBeLessThan(10 * PHUT);
  });

  it("nhiều request cùng hỏng ⇒ trần 10 phút tính cho cả lượt, không cộng dồn theo từng request", async () => {
    // Phễu hỏng 5 lần rồi qua (hết 485 giây chờ), sau đó affiliate hỏng suốt: chỉ còn chỗ cho 5 + 15 + 45 giây.
    const kq = await chayLuot((r, lan) => {
      if (la(r, TIKTOK_PHEU) && lan <= 5) throw loiDns();
      if (la(r, TIKTOK_AFFILIATE)) throw loiDns();
    });
    expect(kq.dem(TIKTOK_PHEU)).toBe(6);
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(4);
    expect(kq.loi).toContain("đã thử lại 3 lần, cả lượt hết 10 phút dành cho rớt mạng");
    expect(kq.baoApp).toHaveLength(1);
    expect(kq.matMs).toBeLessThan(11 * PHUT);
  });

  it("request treo lâu rồi mới hỏng ⇒ giờ treo cũng trừ vào trần", async () => {
    const kq = await chayLuot(async (r) => {
      if (!la(r, TIKTOK_AFFILIATE)) return;
      await new Promise((xong) => setTimeout(xong, 5 * PHUT));
      throw loiN8n("timeout of 300000ms exceeded", "ECONNABORTED");
    });
    // 5 phút treo + chờ 5 giây + 5 phút treo = quá trần ⇒ dừng sau một lần thử lại.
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(2);
    expect(kq.loi).toContain("cả lượt hết 10 phút dành cho rớt mạng");
    expect(kq.baoApp).toHaveLength(1);
  });

  it.each([429, 503])("TikTok nghẽn (HTTP %i) ⇒ vẫn thử lại như trước, ghi đúng loại", async (ma) => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, TIKTOK_AFFILIATE) && lan === 1) throw loiHttp(ma);
    });
    expect(kq.loi).toBeNull();
    expect(kq.logs.some((l) => l.message.includes("TikTok nghẽn (429/5xx), chờ 5s"))).toBe(true);
  });

  it("kéo bù tay 90 ngày, request nào cũng bị 429 một lần ⇒ chờ quá 10 phút vẫn chạy tới cuối và xanh", async () => {
    let soTiktok = 0;
    const kq = await chayLuot(
      (r) => {
        if (!r.url.startsWith(APP) && ++soTiktok % 2 === 1) throw loiHttp(429);
      },
      { tiktokShopAnalyticsManualDays: "90" },
    );
    expect(kq.loi).toBeNull();
    const choVi429 = kq.logs.filter((l) => l.message.includes("TikTok nghẽn")).length * 5_000;
    expect(choVi429, "phải thật sự chờ quá trần của rớt mạng thì ca này mới có nghĩa").toBeGreaterThan(10 * PHUT);
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(2);
  });

  it("giờ chờ vì 429 không ăn vào trần của rớt mạng", async () => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, TIKTOK_PHEU) && lan <= 5) throw loiHttp(429);
      if (la(r, TIKTOK_AFFILIATE)) throw loiDns();
    });
    expect(kq.dem(TIKTOK_PHEU)).toBe(6);
    expect(kq.dem(TIKTOK_AFFILIATE)).toBe(6);
    expect(kq.loi).toContain("đã thử lại 5 lần)");
  });

  it.each([
    ["TikTok từ chối quyền (401)", TIKTOK_AFFILIATE, () => loiHttp(401)],
    ["sai tham số (400)", TIKTOK_AFFILIATE, () => loiHttp(400)],
    // Câu chữ dựng riêng để khoá nhánh `status`: đã có mã HTTP thì không bao giờ là rớt mạng.
    ["có mã HTTP dù câu lỗi giống lỗi mạng", TIKTOK_AFFILIATE, () => loiN8n("ETIMEDOUT", "ERR_BAD_REQUEST", 400)],
    ["không gửi được về app (request GHI)", "/api/ingest/raw", () => loiN8n("connect ECONNREFUSED", "ECONNREFUSED")],
  ])("%s ⇒ dừng ngay, không thử lại", async (_ten, duoi, tao) => {
    const kq = await chayLuot((r) => {
      if (la(r, duoi)) throw tao();
    });
    expect(kq.loi).not.toBeNull();
    expect(kq.dem(duoi)).toBe(1);
    expect(kq.baoApp).toHaveLength(1);
  });
});
