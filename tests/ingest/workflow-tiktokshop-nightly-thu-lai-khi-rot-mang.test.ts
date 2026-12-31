import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Lượt TikTok Shop 02:00 gặp rớt mạng (DNS máy chủ không trả lời trong chốc lát) thì chờ rồi thử lại request ĐỌC. Chạy
 * THẬT cả node Code với `httpRequest` giả và đồng hồ giả. Bốn điều phải giữ:
 *  - hết lượt thử thì vẫn ĐỎ và vẫn báo về app, phần đã kéo được vẫn vào kho;
 *  - thời gian mất vì rớt mạng có trần cho CẢ LƯỢT, để không lấn sang lượt chỉ số 02:30; 429/5xx không tính vào trần;
 *  - lời gọi GIA HẠN TOKEN không bao giờ tự bắn lại: TikTok có thể đã xoay refresh_token trước khi mạng đứt;
 *  - POST về app và lỗi tham số thì dừng ngay như trước.
 */

type YeuCau = {
  method: string;
  url: string;
  qs?: Record<string, unknown>;
  body?: { stream?: string; payload?: string; loi?: string; xong?: boolean; };
};
type Hong = (r: YeuCau, lan: number) => void | Promise<void>;

const APP = "http://app.test";
const KHO_TOKEN = `${APP}/api/ingest/tiktok-token`;
const GIA_HAN = "/api/v2/token/refresh";
const STATEMENTS = "/finance/202309/statements";
const PAYMENTS = "/finance/202605/payments";
const giaoDich = (id: string) => `/finance/202501/statements/${id}/statement_transactions`;
const SID = ["7000000000000000001", "7000000000000000002", "7000000000000000003"];
const BAT_DAU = new Date("2026-12-29T02:00:00+07:00");
const GIAY = BAT_DAU.getTime() / 1000;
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
  config: { headers: { "x-tts-access-token": "token-truy-cap-gia" } },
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
  JSON.parse(readFileSync(path.resolve(process.cwd(), "n8n/tiktokshop-nightly.json"), "utf8")) as {
    nodes: { type: string; parameters: { jsCode?: string } }[];
  }
).nodes.find((n) => n.type === "n8n-nodes-base.code")!.parameters.jsCode!;

const la = (r: YeuCau, duoi: string) => r.url.endsWith(duoi);

async function chayLuot(hong: Hong, tuyChon: { conGio?: number; statement?: string[] } = {}) {
  const { conGio = 6 * 24, statement = SID } = tuyChon;
  vi.useFakeTimers({ now: BAT_DAU });
  vi.spyOn(console, "log").mockImplementation(() => {});
  const traLoi = (r: YeuCau): unknown => {
    if (r.url === KHO_TOKEN) {
      return {
        accessToken: "token-truy-cap-gia",
        refreshToken: "token-gia-han-gia",
        accessTokenExpireAt: GIAY + conGio * 3600,
        savedAt: GIAY,
      };
    }
    if (la(r, GIA_HAN)) {
      return {
        code: 0,
        data: {
          access_token: "token-truy-cap-moi",
          refresh_token: "token-gia-han-moi",
          access_token_expire_in: GIAY + 7 * 86_400,
          refresh_token_expire_in: GIAY + 300 * 86_400,
        },
      };
    }
    if (r.url.startsWith(APP)) return { ok: true, stats: { landed: 1 } };
    const ds = la(r, STATEMENTS) ? statement.map((id) => `{"id":"${id}"}`).join(",") : "";
    return `{"code":0,"message":"Success","data":{"next_page_token":"","ds":[${ds}]}}`;
  };
  const yeuCau: YeuCau[] = [];
  const httpRequest = async (r: YeuCau) => {
    yeuCau.push(r);
    await hong(r, yeuCau.filter((x) => x.url === r.url && x.method === r.method).length);
    return traLoi(r);
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  let xongLuc = 0;
  const ket = (
    new AsyncFunction("$input", "$execution", "require", JS).call(
      { helpers: { httpRequest } },
      { all: () => Object.entries(KHOA).map(([key, value]) => ({ json: { key, value } })) },
      { mode: "production", id: "1" },
      (ten: string) => process.getBuiltinModule(ten),
    ) as Promise<{ json: { logs: { message: string }[] } }[]>
  )
    .then(
      ([{ json }]) => ({ loi: null as string | null, logs: json.logs.map((l) => l.message) }),
      (e: Error) => ({ loi: e.message as string | null, logs: [] as string[] }),
    )
    .finally(() => {
      xongLuc = Date.now();
    });
  await vi.runAllTimersAsync();
  const { loi, logs } = await ket;
  return {
    loi,
    logs,
    yeuCau,
    matMs: xongLuc - BAT_DAU.getTime(),
    dem: (duoi: string, method?: string) => yeuCau.filter((r) => la(r, duoi) && (!method || r.method === method)).length,
    daLand: (stream: string) => yeuCau.filter((r) => la(r, "/api/ingest/raw") && r.body?.stream === stream).length,
    baoApp: yeuCau.filter((r) => la(r, "/api/ingest/loi-luot-n8n") && r.body?.xong !== true).map((r) => String(r.body?.loi)),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("tiktokshop-nightly: rớt mạng thì thử lại", () => {
  it.each([
    ["kỳ đối soát", STATEMENTS],
    ["giao dịch của một kỳ", giaoDich(SID[1])],
    ["lệnh rút", PAYMENTS],
  ])("%s: DNS hỏng hai lần rồi lên lại ⇒ lượt xanh, không báo lỗi về app, có ghi vết", async (_ten, duoi) => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, duoi) && lan <= 2) throw loiDns();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(duoi)).toBe(3);
    expect(kq.baoApp).toHaveLength(0);
    const vet = kq.logs.filter((m) => m.includes("rớt mạng"));
    expect(vet).toHaveLength(2);
    expect(vet[0]).toContain("chờ 5s rồi thử lại (lần 1/5)");
    expect(vet[1]).toContain("chờ 15s rồi thử lại (lần 2/5)");
    // Chữ ký TikTok gắn với giờ gửi: gọi lại phải ký lại, bắn nguyên chữ ký cũ là bị từ chối.
    const goi = kq.yeuCau.filter((r) => la(r, duoi)).map((r) => r.qs!);
    expect(new Set(goi.map((q) => q.timestamp)).size).toBe(3);
    expect(new Set(goi.map((q) => q.sign)).size).toBe(3);
  });

  it.each([
    ["đứt kết nối", () => loiN8n("socket hang up", "ECONNRESET")],
    ["quá giờ", () => loiN8n("timeout of 300000ms exceeded", "ECONNABORTED")],
    ["từ chối kết nối", () => loiN8n("connect ECONNREFUSED 1.2.3.4:443", "ECONNREFUSED")],
  ])("nhận ra lỗi mạng: %s", async (_ten, tao) => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, STATEMENTS) && lan === 1) throw tao();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(STATEMENTS)).toBe(2);
  });

  it("mạng hỏng suốt ⇒ thử lại đúng 5 lần rồi ĐỎ, báo về app một lần kèm lỗi gốc, không lộ token", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, STATEMENTS)) throw loiDns();
    });
    expect(kq.dem(STATEMENTS)).toBe(6);
    expect(kq.loi).toContain(DNS);
    expect(kq.loi).toContain("đã thử lại 5 lần");
    expect(kq.baoApp).toHaveLength(1);
    expect(kq.baoApp[0]).toContain(DNS);
    expect(kq.baoApp[0]).not.toContain("token-truy-cap-gia");
    expect(kq.matMs).toBeLessThan(10 * PHUT);
  });

  it("nhiều kỳ cùng hỏng ⇒ trần 10 phút tính cho cả lượt; lệnh rút vẫn vào kho rồi mới ĐỎ", async () => {
    const kq = await chayLuot((r) => {
      if (r.url.endsWith("/statement_transactions")) throw loiDns();
    });
    // Kỳ đầu dùng hết 485 giây chờ; kỳ hai chỉ còn chỗ cho 5 + 15 + 45; kỳ ba còn 5 + 15 (tổng 590 giây).
    expect(SID.map((id) => kq.dem(giaoDich(id)))).toEqual([6, 4, 3]);
    expect(kq.loi).toContain("3/4 phần KHÔNG kéo được");
    expect(kq.loi).toContain("đã thử lại 2 lần, cả lượt hết 10 phút dành cho rớt mạng");
    expect(kq.daLand("tiktok/payments")).toBe(1);
    expect(kq.baoApp).toHaveLength(1);
    expect(kq.matMs).toBeLessThan(11 * PHUT);
  });

  it("request treo lâu rồi mới hỏng ⇒ giờ treo cũng trừ vào trần", async () => {
    const kq = await chayLuot(async (r) => {
      if (!la(r, STATEMENTS)) return;
      await new Promise((xong) => setTimeout(xong, 5 * PHUT));
      throw loiN8n("timeout of 300000ms exceeded", "ECONNABORTED");
    });
    // 5 phút treo + chờ 5 giây + 5 phút treo = quá trần ⇒ dừng sau một lần thử lại.
    expect(kq.dem(STATEMENTS)).toBe(2);
    expect(kq.loi).toContain("cả lượt hết 10 phút dành cho rớt mạng");
    expect(kq.baoApp).toHaveLength(1);
  });
});

describe("tiktokshop-nightly: lời gọi gia hạn token không bao giờ tự bắn lại", () => {
  it("rớt mạng lúc gia hạn đầu lượt ⇒ gọi đúng MỘT lần, ĐỎ ngay, không kéo dữ liệu", async () => {
    const kq = await chayLuot(
      (r) => {
        if (la(r, GIA_HAN)) throw loiN8n("socket hang up", "ECONNRESET");
      },
      { conGio: 10 },
    );
    expect(kq.dem(GIA_HAN)).toBe(1);
    expect(kq.dem(STATEMENTS)).toBe(0);
    expect(kq.loi).toContain("REFRESH TOKEN LỖI");
    expect(kq.matMs).toBe(0);
    expect(kq.baoApp).toHaveLength(1);
  });

  it("TikTok trả 401 rồi rớt mạng lúc gia hạn ⇒ vẫn đúng MỘT lần gia hạn", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, STATEMENTS)) throw loiHttp(401);
      if (la(r, GIA_HAN)) throw loiDns();
    });
    expect(kq.dem(GIA_HAN)).toBe(1);
    expect(kq.dem(STATEMENTS)).toBe(1);
    expect(kq.loi).toContain("REFRESH TOKEN LỖI");
  });

  it.each([
    ["rớt mạng lúc gia hạn", (r: YeuCau) => la(r, GIA_HAN)],
    ["lưu token mới hỏng", (r: YeuCau) => r.url === KHO_TOKEN && r.method === "POST"],
  ])("mọi kỳ đối soát đều 401 và %s ⇒ cả lượt chỉ MỘT lần gia hạn, vẫn ĐỎ", async (_ten, hongO) => {
    const kq = await chayLuot((r) => {
      if (r.url.endsWith("/statement_transactions") || la(r, PAYMENTS)) throw loiHttp(401);
      if (hongO(r)) throw loiDns();
    });
    expect(kq.dem(GIA_HAN)).toBe(1);
    expect(kq.loi).toContain("4/4 phần KHÔNG kéo được");
    expect(kq.loi).toContain("KHÔNG gia hạn token lại");
    expect(kq.baoApp).toHaveLength(1);
  });

  it("rớt mạng SAU khi đã gia hạn ⇒ chỉ request đọc được thử lại, token không gia hạn lần hai", async () => {
    const kq = await chayLuot((r, lan) => {
      if (la(r, STATEMENTS) && lan === 1) throw loiHttp(401);
      if (la(r, STATEMENTS) && lan <= 3) throw loiDns();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(GIA_HAN)).toBe(1);
    expect(kq.dem(STATEMENTS)).toBe(4);
  });

  it("lưu token mới về app hỏng vì mạng ⇒ không tự gửi lại, ĐỎ ngay", async () => {
    const kq = await chayLuot(
      (r) => {
        if (r.url === KHO_TOKEN && r.method === "POST") throw loiN8n("connect ECONNREFUSED", "ECONNREFUSED");
      },
      { conGio: 10 },
    );
    expect(kq.dem("/api/ingest/tiktok-token", "POST")).toBe(1);
    expect(kq.dem(STATEMENTS)).toBe(0);
    expect(kq.loi).toContain("LƯU TOKEN MỚI VỀ APP THẤT BẠI");
  });
});

describe("tiktokshop-nightly: các lỗi khác giữ luật cũ", () => {
  it.each([429, 503])("TikTok nghẽn (HTTP %i) suốt ⇒ đủ 5 bậc 5s/15s/45s/2m/5m rồi mới chịu thua", async (ma) => {
    const kq = await chayLuot((r) => {
      if (la(r, STATEMENTS)) throw loiHttp(ma);
    });
    expect(kq.dem(STATEMENTS)).toBe(6);
    expect(kq.matMs).toBe(485_000);
    expect(kq.loi).toContain(`status code ${ma}`);
  });

  it("giờ chờ vì 429 không ăn vào trần của rớt mạng và không bị trần đó chặn", async () => {
    const kq = await chayLuot((r, lan) => {
      if ((la(r, giaoDich(SID[0])) || la(r, giaoDich(SID[1]))) && lan <= 5) throw loiHttp(429);
      if (la(r, PAYMENTS)) throw loiDns();
    });
    // Hai kỳ chờ 429 tổng 970 giây, quá 10 phút: cả hai vẫn qua, và lệnh rút vẫn còn đủ 5 lần thử lại.
    expect(kq.dem(giaoDich(SID[0]))).toBe(6);
    expect(kq.dem(giaoDich(SID[1]))).toBe(6);
    expect(kq.dem(PAYMENTS)).toBe(6);
    expect(kq.loi).toContain("1/4 phần KHÔNG kéo được");
    expect(kq.loi).toContain("đã thử lại 5 lần)");
  });

  it.each([
    ["sai tham số (400)", STATEMENTS, () => loiHttp(400)],
    // Câu chữ dựng riêng để khoá nhánh `status`: đã có mã HTTP thì không bao giờ là rớt mạng.
    ["có mã HTTP dù câu lỗi giống lỗi mạng", STATEMENTS, () => loiN8n("ETIMEDOUT", "ERR_BAD_REQUEST", 400)],
    ["không gửi được về app (request GHI)", "/api/ingest/raw", () => loiN8n("connect ECONNREFUSED", "ECONNREFUSED")],
  ])("%s ⇒ dừng ngay, không thử lại", async (_ten, duoi, tao) => {
    const kq = await chayLuot(
      (r) => {
        if (la(r, duoi)) throw tao();
      },
      { statement: [] },
    );
    expect(kq.loi).not.toBeNull();
    expect(kq.dem(duoi)).toBe(1);
    expect(kq.baoApp).toHaveLength(1);
  });
});
