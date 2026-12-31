import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";

/**
 * Ba lượt đêm `tiktokshop-nightly`, `tiktokshop-analytics-nightly`, `pancake-nightly` báo lượt HỎNG về app
 * (`POST /api/ingest/loi-luot-n8n`) rồi NÉM TIẾP. Lỗi phía nguồn (token chết, TikTok/Pancake từ chối, thiếu khoá) không
 * chạm route ingest nào nên trước đây app im, chỉ n8n đỏ.
 *
 * Chạy THẬT cả node Code với `httpRequest` giả. Điểm phải khoá chặt nhất: câu lỗi hiện ở Cài đặt và nằm trong SyncLog,
 * nên không khoá nào được lọt vào, trong khi execution n8n vẫn phải giữ cặp token TikTok khi lưu về app thất bại
 * (bản duy nhất còn lại).
 */

type YeuCau = { method: string; url: string; qs?: Record<string, unknown>; body?: Record<string, unknown> };
type TraLoi = (r: YeuCau) => unknown;

const APP = "http://app.test";
const BAY_GIO = new Date("2026-12-26T02:00:00+07:00");
const GIAY = BAY_GIO.getTime() / 1000;

const KHOA_BI_MAT = {
  n8nIngestSecret: "bi-mat-ingest-0001",
  n8nTokenVaultSecret: "bi-mat-kho-token-0002",
  tiktokShopAppKey: "app-key-tiktok-0003",
  tiktokShopAppSecret: "app-secret-tiktok-0004",
  tiktokShopCipher: "cipher-tiktok-0005",
  pancakeApiKeyKho: "api-key-kho-0006",
  pancakeApiKeyShopee: "api-key-shopee-0007",
  pancakeApiKeyTiktok: "api-key-tiktok-0008",
};
const TOKEN_CU = { accessToken: "token-truy-cap-cu-0009", refreshToken: "token-gia-han-cu-0010" };
const TOKEN_MOI = { accessToken: "token-truy-cap-moi-0011", refreshToken: "token-gia-han-moi-0012" };

const KHOA_TIKTOK = {
  n8nAppUrl: APP,
  n8nIngestSecret: KHOA_BI_MAT.n8nIngestSecret,
  n8nTokenVaultSecret: KHOA_BI_MAT.n8nTokenVaultSecret,
  tiktokShopAppKey: KHOA_BI_MAT.tiktokShopAppKey,
  tiktokShopAppSecret: KHOA_BI_MAT.tiktokShopAppSecret,
  tiktokShopCipher: KHOA_BI_MAT.tiktokShopCipher,
  tiktokShopShopId: SHOP_TIKTOK_SHOP,
};
const KHOA_PANCAKE = {
  n8nAppUrl: APP,
  n8nIngestSecret: KHOA_BI_MAT.n8nIngestSecret,
  pancakeApiKeyKho: KHOA_BI_MAT.pancakeApiKeyKho,
  pancakeApiKeyShopee: KHOA_BI_MAT.pancakeApiKeyShopee,
  pancakeApiKeyTiktok: KHOA_BI_MAT.pancakeApiKeyTiktok,
  pancakeShopIdKho: "1",
  pancakeShopIdShopee: "2",
  pancakeShopIdTiktok: "3",
};

const jsCua = (tep: string) =>
  (
    JSON.parse(readFileSync(path.resolve(process.cwd(), `n8n/${tep}.json`), "utf8")) as {
      nodes: { type: string; parameters: { jsCode?: string } }[];
    }
  ).nodes.find((n) => n.type === "n8n-nodes-base.code")!.parameters.jsCode!;

async function chayNode(
  tep: string,
  khoa: Record<string, string>,
  traLoi: TraLoi,
  id: string | undefined = "214706",
  bayGio: Date = BAY_GIO,
) {
  vi.useFakeTimers({ now: bayGio });
  vi.spyOn(console, "log").mockImplementation(() => {});
  const yeuCau: YeuCau[] = [];
  const httpRequest = async (r: YeuCau) => {
    yeuCau.push(r);
    return traLoi(r);
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const ket = (
    new AsyncFunction("$input", "$execution", "require", jsCua(tep)).call(
      { helpers: { httpRequest } },
      { all: () => Object.entries(khoa).map(([key, value]) => ({ json: { key, value } })) },
      { mode: "production", id },
      (ten: string) => process.getBuiltinModule(ten),
    ) as Promise<unknown>
  ).then(
    () => null,
    (e: unknown) => String((e as Error).message ?? e),
  );
  await vi.runAllTimersAsync();
  const loi = await ket;
  const veApp = yeuCau.filter((r) => r.url === `${APP}/api/ingest/loi-luot-n8n`);
  const bao = veApp.filter((r) => r.body?.xong !== true);
  const xong = veApp.filter((r) => r.body?.xong === true);
  return { loi, bao, xong, yeuCau, cauBao: bao.map((b) => String(b.body?.loi)) };
}

const TOKEN_CON_HAN = { ...TOKEN_CU, accessTokenExpireAt: GIAY + 6 * 86400, savedAt: GIAY };

/** TikTok không có bản ghi nào trong cửa sổ — lượt sạch. */
const tiktokSach: TraLoi = (r) => {
  if (r.url === `${APP}/api/ingest/tiktok-token`) return TOKEN_CON_HAN;
  if (r.url.startsWith(APP)) return { ok: true, stats: { landed: 0 } };
  if (r.url.endsWith("/shop/performance")) {
    return '{"code":0,"message":"Success","data":{"latest_available_date":"2026-12-24","performance":{"intervals":[]}}}';
  }
  return '{"code":0,"message":"Success","data":{"next_page_token":"","total_count":0,"latest_available_date":"2026-12-24"}}';
};
const pancakeSach: TraLoi = (r) =>
  r.url.startsWith(APP) ? { ok: true, stats: { landed: 0 } } : '{"data":[],"total_pages":1,"success":true}';

const LUOT = [
  { tep: "tiktokshop-nightly", kind: "TIKTOK_SHOP", khoa: KHOA_TIKTOK, thieu: "tiktokShopCipher", sach: tiktokSach, phu: 7 },
  { tep: "tiktokshop-analytics-nightly", kind: "TIKTOK_SHOP_ANALYTICS", khoa: KHOA_TIKTOK, thieu: "tiktokShopCipher", sach: tiktokSach, phu: 3 },
  { tep: "pancake-nightly", kind: "PANCAKE", khoa: KHOA_PANCAKE, thieu: "pancakeApiKeyKho", sach: pancakeSach, phu: 3 },
] as const;

const boKhoa = (khoa: Record<string, string>, ten: string) =>
  Object.fromEntries(Object.entries(khoa).filter(([k]) => k !== ten));

/** Không một khoá nào (kể cả token cũ/mới) xuất hiện trong chuỗi. */
function khongLoKhoa(chuoi: string) {
  for (const k of [...Object.values(KHOA_BI_MAT), ...Object.values(TOKEN_CU), ...Object.values(TOKEN_MOI)]) {
    expect(chuoi).not.toContain(k);
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.each(LUOT)("$tep — lượt hỏng thì app biết", ({ tep, kind, khoa, thieu, sach, phu }) => {
  it("lượt sạch ⇒ xanh, không báo lỗi, báo XONG đúng một lần và là lời gọi CUỐI CÙNG", async () => {
    const { loi, bao, xong, yeuCau } = await chayNode(tep, khoa, sach);
    expect(loi).toBeNull();
    expect(bao).toHaveLength(0);
    expect(xong).toHaveLength(1);
    expect(xong[0]).toMatchObject({ headers: { Authorization: `Bearer ${KHOA_BI_MAT.n8nIngestSecret}` } });
    expect(xong[0].body).toEqual({ kind, workflow: tep, luotId: "214706", xong: true, phuNgay: phu });
    expect(yeuCau.at(-1)).toBe(xong[0]);
  });

  it("lượt hỏng ⇒ KHÔNG báo xong (báo là tắt oan băng đỏ)", async () => {
    const { loi, bao, xong } = await chayNode(tep, khoa, (r) => {
      if (r.url.startsWith(APP)) return sach(r);
      throw new Error("nguồn từ chối");
    });
    expect(loi).not.toBeNull();
    expect(bao).toHaveLength(1);
    expect(xong).toHaveLength(0);
  });

  it("app không nhận lời báo xong ⇒ lượt vẫn xanh, không biến thành lỗi", async () => {
    const { loi, bao } = await chayNode(tep, khoa, (r) => {
      if (r.url.endsWith("/loi-luot-n8n")) throw new Error("400 app cũ");
      return sach(r);
    });
    expect(loi).toBeNull();
    expect(bao).toHaveLength(0);
  });

  it("thiếu khoá trong Setting ⇒ một lời báo đúng kind, tên lượt, mã lượt; execution vẫn đỏ đúng lỗi gốc", async () => {
    const { loi, bao, cauBao } = await chayNode(tep, boKhoa(khoa, thieu), sach);
    expect(loi).toMatch(new RegExp(`THIẾU KHOÁ.*${thieu}`));
    expect(bao).toHaveLength(1);
    expect(bao[0]).toMatchObject({
      method: "POST",
      headers: { Authorization: `Bearer ${KHOA_BI_MAT.n8nIngestSecret}` },
      body: { kind, workflow: tep, luotId: "214706" },
    });
    expect(cauBao[0]).toMatch(new RegExp(`THIẾU KHOÁ.*${thieu}`));
  });

  it("câu báo mở đầu bằng lời dễ hiểu: số nào thiếu, có tự bù không", async () => {
    const { cauBao } = await chayNode(tep, boKhoa(khoa, thieu), sach);
    const dongDau = cauBao[0].split("\n")[0];
    expect(dongDau).toMatch(/Lượt đêm sau/);
    expect(dongDau).not.toMatch(/THIẾU KHOÁ/);
  });

  it("không có id execution ⇒ không gửi khoá luotId", async () => {
    const { bao } = await chayNode(tep, boKhoa(khoa, thieu), sach, "");
    expect(bao[0].body).not.toHaveProperty("luotId");
  });

  it("app không nhận lời báo ⇒ vẫn ném ĐÚNG lỗi gốc", async () => {
    const { loi } = await chayNode(tep, boKhoa(khoa, thieu), (r) => {
      if (r.url.endsWith("/loi-luot-n8n")) throw new Error("503 đang phục hồi");
      return sach(r);
    });
    expect(loi).toMatch(/THIẾU KHOÁ/);
  });

  it("câu lỗi chép lại khoá và dài quá trần ⇒ che hết khoá, cắt trong 4000 ký tự app nhận", async () => {
    // Chỉ khoá lượt này CẦM: khoá của luồng khác không bao giờ tới tay nó.
    const lo = Object.values(khoa).filter((v) => (Object.values(KHOA_BI_MAT) as string[]).includes(v)).join(" ");
    // Khoá nằm vắt qua mép cắt: cắt trước rồi mới che là hở nửa đầu khoá.
    const { loi, bao, cauBao } = await chayNode(tep, khoa, (r) => {
      if (r.url.startsWith(APP)) return sach(r);
      throw new Error(`hỏng ${lo} api_key=khoa-la-0013 ${`${KHOA_BI_MAT.n8nIngestSecret} `.repeat(2000)}`);
    });
    expect(loi).not.toBeNull();
    expect(bao).toHaveLength(1);
    expect(cauBao[0].length).toBeLessThanOrEqual(4000);
    khongLoKhoa(cauBao[0]);
    expect(cauBao[0]).not.toContain("khoa-la-0013");
    expect(cauBao[0]).not.toContain(KHOA_BI_MAT.n8nIngestSecret.slice(0, 12));
    expect(cauBao[0]).toMatch(/xem đủ trong n8n/);
  });
});

describe("số ngày phủ đi kèm lời báo", () => {
  const CHU_NHAT = new Date("2026-12-27T03:00:00+07:00");

  it("Pancake Chủ nhật sạch ⇒ báo xong phủ 45 ngày", async () => {
    const { xong } = await chayNode("pancake-nightly", KHOA_PANCAKE, pancakeSach, "1", CHU_NHAT);
    expect(xong.map((x) => x.body?.phuNgay)).toEqual([45]);
  });

  it("Pancake Chủ nhật hỏng lưới 45 ngày ⇒ báo hỏng phủ 45; chỉ hỏng phần khác ⇒ 3", async () => {
    const luoi = await chayNode("pancake-nightly", KHOA_PANCAKE, (r) => {
      if (r.url.includes("/orders") && !r.url.startsWith(APP) && !JSON.stringify(r).includes("updated_at")) throw new Error("500");
      return pancakeSach(r);
    }, "1", CHU_NHAT);
    expect(luoi.bao.map((x) => x.body?.phuNgay)).toEqual([45]);
    const khac = await chayNode("pancake-nightly", KHOA_PANCAKE, (r) => {
      if (r.url.includes("/customers") && !r.url.startsWith(APP)) throw new Error("500");
      return pancakeSach(r);
    }, "1", CHU_NHAT);
    expect(khac.bao.map((x) => x.body?.phuNgay)).toEqual([3]);
    const thieuKhoa = await chayNode("pancake-nightly", boKhoa(KHOA_PANCAKE, "pancakeApiKeyKho"), pancakeSach, "1", CHU_NHAT);
    expect(thieuKhoa.bao.map((x) => x.body?.phuNgay)).toEqual([45]);
  });

  it("chỉ số TikTok: sàn chốt số chậm 3 ngày ⇒ lượt chỉ kéo một ngày, không gối đêm trước ⇒ không báo xong", async () => {
    const { loi, xong } = await chayNode("tiktokshop-analytics-nightly", KHOA_TIKTOK, (r) => {
      const t = tiktokSach(r);
      return typeof t === "string" ? t.replaceAll("2026-12-24", "2026-12-23") : t;
    });
    expect(loi).toBeNull();
    expect(xong).toHaveLength(0);
  });
});

describe("lượt chạy tay kéo ÍT ngày hơn lượt đêm ⇒ không báo xong", () => {
  it.each([
    ["tiktokshop-nightly", "tiktokShopManualDays", "2", 0],
    ["tiktokshop-nightly", "tiktokShopManualDays", "7", 1],
    ["tiktokshop-analytics-nightly", "tiktokShopAnalyticsManualDays", "1", 0],
    ["tiktokshop-analytics-nightly", "tiktokShopAffiliateManualDays", "5", 0],
  ])("%s với %s=%s ⇒ %i lời báo xong", async (tep, key, ngay, soLan) => {
    const { loi, xong } = await chayNode(tep, { ...KHOA_TIKTOK, [key]: ngay }, tiktokSach);
    expect(loi).toBeNull();
    expect(xong).toHaveLength(soLan);
  });
});

describe.each(LUOT)("$tep — n8n ném object thường, không phải Error", ({ tep, khoa, sach }) => {
  it("chỉ lấy câu message, không chép `config` (mang nguyên query string và bearer)", async () => {
    const loiN8n = {
      message: "Request failed with status code 400",
      status: 400,
      config: { headers: { Authorization: `Bearer ${KHOA_BI_MAT.n8nIngestSecret}` }, qs: { ...KHOA_BI_MAT } },
    };
    const { cauBao } = await chayNode(tep, khoa, (r) => {
      if (r.url.startsWith(APP)) return sach(r);
      throw loiN8n;
    });
    expect(cauBao).toHaveLength(1);
    expect(cauBao[0]).toContain("Request failed with status code 400");
    khongLoKhoa(cauBao[0]);
  });
});

describe("tiktokshop-nightly — token mới không lưu được về app", () => {
  /** Token sắp hết hạn, TikTok đổi token xong thì app từ chối lưu. */
  const luuTokenHong =
    (hanCon: number): TraLoi =>
    (r) => {
      if (r.url === `${APP}/api/ingest/tiktok-token`) {
        if (r.method === "POST") throw new Error("Request failed with status code 500");
        return { ...TOKEN_CU, accessTokenExpireAt: GIAY + hanCon, savedAt: GIAY };
      }
      if (r.url.includes("/api/v2/token/refresh")) {
        return {
          code: 0,
          data: { access_token: TOKEN_MOI.accessToken, refresh_token: TOKEN_MOI.refreshToken, access_token_expire_in: GIAY + 7 * 86400 },
        };
      }
      return tiktokSach(r);
    };

  it("execution n8n giữ NGUYÊN cặp token để cứu; câu về app che cả hai và chỉ chỗ lấy", async () => {
    const { loi, cauBao } = await chayNode("tiktokshop-nightly", KHOA_TIKTOK, luuTokenHong(3600));
    expect(loi).toContain(`access_token=${TOKEN_MOI.accessToken}`);
    expect(loi).toContain(`refresh_token=${TOKEN_MOI.refreshToken}`);
    expect(cauBao).toHaveLength(1);
    khongLoKhoa(cauBao[0]);
    expect(cauBao[0]).toMatch(/LƯU TOKEN MỚI VỀ APP THẤT BẠI/);
    expect(cauBao[0]).toMatch(/refresh_token=\(đã che, xem trong n8n\)/);
  });

  it("hỏng GIỮA lượt (TikTok trả 401 ở lệnh rút, lỗi bị gom chung) ⇒ câu gom cũng không lộ token", async () => {
    const goc = luuTokenHong(6 * 86400);
    const { loi, cauBao } = await chayNode("tiktokshop-nightly", KHOA_TIKTOK, (r) => {
      if (r.url.endsWith("/payments")) throw new Error("Request failed with status code 401");
      return goc(r);
    });
    expect(loi).toContain(TOKEN_MOI.refreshToken);
    expect(cauBao).toHaveLength(1);
    expect(cauBao[0]).toMatch(/payments/);
    khongLoKhoa(cauBao[0]);
  });
});

describe("tiktokshop-nightly — TikTok chép lại token trong câu từ chối", () => {
  it("token CŨ đã bị thay giữa lượt cũng không lọt về app", async () => {
    const { cauBao } = await chayNode("tiktokshop-nightly", KHOA_TIKTOK, (r) => {
      if (r.url === `${APP}/api/ingest/tiktok-token` && r.method === "POST") throw new Error("Request failed with status code 500");
      if (r.url.includes("/api/v2/token/refresh")) {
        return {
          code: 0,
          data: { access_token: TOKEN_MOI.accessToken, refresh_token: TOKEN_MOI.refreshToken, access_token_expire_in: GIAY + 7 * 86400 },
        };
      }
      if (r.url.endsWith("/statements")) return `{"code":105002,"message":"access token ${TOKEN_CU.accessToken} is expired"}`;
      return tiktokSach(r);
    });
    expect(cauBao).toHaveLength(1);
    expect(cauBao[0]).toMatch(/105002/);
    khongLoKhoa(cauBao[0]);
  });
});

describe("câu báo nói đúng số nào có thể sai", () => {
  const cauDau = async (tep: string, khoa: Record<string, string>, thieu: string, sach: TraLoi) =>
    (await chayNode(tep, boKhoa(khoa, thieu), sach)).cauBao[0].split("\n")[0];

  it("TikTok Shop: nợ thẻ trừ phần ví Shop trả theo quyết toán của lượt này ⇒ phải nhắc nợ thẻ; Lãi/Lỗ không đọc", async () => {
    const cau = await cauDau("tiktokshop-nightly", KHOA_TIKTOK, "tiktokShopCipher", tiktokSach);
    expect(cau).toMatch(/dư nợ thẻ có thể cao hơn thật/);
    expect(cau).toMatch(/Lãi\/Lỗ không đổi/);
  });

  it("chỉ số TikTok: sản phẩm và video chỉ về được hai ngày mỗi đêm ⇒ hỏng hai đêm phải kéo bù tay", async () => {
    expect(await cauDau("tiktokshop-analytics-nightly", KHOA_TIKTOK, "tiktokShopCipher", tiktokSach)).toMatch(/hai đêm liền.*kéo bù tay/);
  });

  it("Pancake: phí thật và đơn hoàn về qua lượt này ⇒ phải nhắc Lãi/Lỗ có thể lệch", async () => {
    expect(await cauDau("pancake-nightly", KHOA_PANCAKE, "pancakeApiKeyKho", pancakeSach)).toMatch(/phí sàn, đơn hoàn.*Lãi\/Lỗ có thể lệch/);
  });
});

describe("pancake-nightly — chỉ báo khi mất dữ liệu", () => {
  it("key Shopee bị từ chối ⇒ câu báo nêu đúng shop, đơn hai shop kia vẫn kéo", async () => {
    const { bao, cauBao, yeuCau } = await chayNode("pancake-nightly", KHOA_PANCAKE, (r) => {
      if (r.url.includes("/shops/2/")) throw new Error("Request failed with status code 401");
      return pancakeSach(r);
    });
    expect(bao).toHaveLength(1);
    expect(cauBao[0]).toMatch(/products\/shopee/);
    expect(yeuCau.some((r) => r.url.endsWith("/shops/3/orders"))).toBe(true);
  });

  it("một trang lẻ hỏng (lượt sau tự bù) ⇒ lượt vẫn xanh như cũ, không bật băng đỏ", async () => {
    const { loi, bao } = await chayNode("pancake-nightly", KHOA_PANCAKE, (r) => {
      if (r.url.endsWith("/shops/1/customers")) {
        if (r.qs?.page === 2) throw new Error("Request failed with status code 429");
        return '{"data":[],"total_pages":3,"success":true}';
      }
      return pancakeSach(r);
    });
    expect(loi).toBeNull();
    expect(bao).toHaveLength(0);
  });
});
