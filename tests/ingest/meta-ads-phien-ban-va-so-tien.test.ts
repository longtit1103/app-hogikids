import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { setting: { findMany: vi.fn() } },
}));

import { prepareAdsExpenseRow } from "@/lib/ingest/ads-expense-row";
import { mapMetaAdsReport, VAT_META } from "@/lib/ingest/ads-report-mapping";
import { ingestAdsBodySchema } from "@/lib/ingest/ads-schema";
import { kiemTraMeta } from "@/lib/ket-noi/kiem-tra-meta";
import { prisma } from "@/lib/prisma";
import { KEY_META_ACCESS_TOKEN } from "@/lib/tokens/luu-token-meta";
import { doiTokenMetaDaiHan, META_GRAPH_VERSION } from "@/lib/tokens/meta-doi-token-dai-han";

/**
 * Phiên bản Graph API mà app + n8n gọi, và số tiền ra từ một phản hồi Insights.
 *
 * Phiên bản khai ở HAI nơi không import được nhau (jsCode trong JSON của n8n ↔ hằng TypeScript của app) ⇒ test này là
 * thứ duy nhất giữ chúng bằng nhau. Nâng phiên bản lần sau: đổi hai nơi đó + `PHIEN_BAN` dưới đây.
 *
 * Phần workflow chạy THẬT cả node (không cắt hàm): `http` giả trả lời theo đường dẫn, đồng hồ giả đứng ở lượt 01:00.
 */
const PHIEN_BAN = "v27.0";
const goc = (tep: string) => readFileSync(path.join(process.cwd(), tep), "utf8");

type YeuCau = {
  method: string;
  url: string;
  qs?: Record<string, unknown>;
  body?: Record<string, unknown>;
  encoding?: string;
  json?: boolean;
};

/** 01:00 ngày 30/10/2026 giờ VN ⇒ cửa sổ 7 ngày = 23/10 → 29/10. */
const LUC_CHAY = Date.parse("2026-10-29T18:00:00.000Z");

/** Dòng insights đủ 13 trường workflow xin + `date_start`/`date_stop` Meta luôn trả; mọi số là CHUỖI. */
const dong = (id: string, ngay: string, spend: string) => ({
  spend,
  campaign_id: id,
  campaign_name: `Chien dich ${id}`,
  objective: "OUTCOME_SALES",
  impressions: "1200",
  clicks: "34",
  cpc: "2400.5",
  ctr: "2.833333",
  cpm: "68014.166667",
  reach: "1100",
  frequency: "1.090909",
  account_currency: "VND",
  account_id: "1",
  date_start: ngay,
  date_stop: ngay,
});
const TRANG_1 = {
  data: [dong("C1", "2026-10-23", "80255"), dong("C1", "2026-10-24", "0")],
  paging: {
    cursors: { before: "MAZDZD", after: "MjQZD" },
    next: `https://graph.facebook.com/${PHIEN_BAN}/act_1/insights?after=MjQZD`,
  },
};
/** Trang cuối: vẫn có `cursors.after`, KHÔNG có `next` — đúng luật "absence of next" của Graph API. */
const TRANG_2 = {
  data: [dong("C2", "2026-10-29", "150000")],
  paging: { cursors: { before: "MjUZD", after: "MjUZD" } },
};

async function chayNode(traInsights: (qs: Record<string, unknown>) => string) {
  const wf = JSON.parse(goc("n8n/meta-ads-nightly.json")) as {
    nodes: { name: string; parameters: { jsCode?: string } }[];
  };
  const js = wf.nodes.find((n) => n.name === "Kéo spend Meta")?.parameters.jsCode ?? "";
  const goi: YeuCau[] = [];
  const httpRequest = async (o: YeuCau) => {
    goi.push(o);
    if (o.url.endsWith("/api/ingest/meta-token")) {
      const han = LUC_CHAY / 1000 + 40 * 86400;
      return { accessToken: "TOKEN-GIA", expireAt: han, dataAccessExpireAt: han };
    }
    if (o.url.startsWith("https://graph.facebook.com/")) return { statusCode: 200, headers: {}, body: traInsights(o.qs ?? {}) };
    if (o.url.endsWith("/api/ingest/raw")) return { stats: { landed: 1 } };
    if (o.url.endsWith("/api/ingest/ads")) return { stats: { rowsUpserted: (o.body?.rows as unknown[]).length } };
    throw new Error(`lời gọi lạ: ${o.url}`);
  };
  class DateGia extends Date {
    constructor(...a: (number | string)[]) {
      super(a[0] ?? LUC_CHAY);
    }
    static now() {
      return LUC_CHAY;
    }
  }
  const khoa = {
    n8nAppUrl: "http://app:3000",
    n8nIngestSecret: "s",
    n8nTokenVaultSecret: "v",
    metaAdsAccountId: "act_1",
  };
  const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as FunctionConstructor;
  const chay = new AsyncFunction("$input", "$execution", "Date", "console", "setTimeout", js) as unknown as (
    ...a: unknown[]
  ) => Promise<unknown>;
  const ketQua = chay.call(
    { helpers: { httpRequest } },
    { all: () => Object.entries(khoa).map(([key, value]) => ({ json: { key, value } })) },
    { mode: "production" },
    DateGia,
    { log: () => undefined },
    (f: () => void) => queueMicrotask(f), // quãng chờ thử lại chạy ngay
  );
  const loi = await ketQua.then(
    () => null,
    (e: Error) => e,
  );
  return {
    loi,
    insights: goi.filter((g) => g.url.includes("graph.facebook.com")),
    land: goi.filter((g) => g.url.endsWith("/api/ingest/raw")),
    ads: goi.filter((g) => g.url.endsWith("/api/ingest/ads")),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(prisma.setting.findMany).mockReset();
});

describe("phiên bản Graph API", () => {
  it("app và workflow n8n khai CÙNG một phiên bản", () => {
    const khai = goc("n8n/meta-ads-nightly.json").match(/graphVersion:\s*\\"(v[\d.]+)\\"/);
    expect(khai?.[1]).toBe(PHIEN_BAN);
    expect(META_GRAPH_VERSION).toBe(PHIEN_BAN);
  });

  it("đổi token, hỏi hạn và nút Kiểm tra kết nối đều gọi đúng phiên bản", async () => {
    const url: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string | URL) => {
        url.push(String(u).split("?")[0]);
        return { json: async () => ({ access_token: "T", data: { is_valid: true, scopes: ["ads_read"] } }) };
      }),
    );
    vi.mocked(prisma.setting.findMany).mockResolvedValue(
      [
        ["metaAdsAppId", "111"],
        ["metaAdsAppSecret", "SECRET-GIA"],
        [KEY_META_ACCESS_TOKEN, "TOKEN-GIA"],
      ].map(([key, value]) => ({ key, value, updatedAt: new Date() })) as never,
    );

    await doiTokenMetaDaiHan({ tokenTuoi: "T0", appId: "111", appSecret: "SECRET-GIA" });
    await kiemTraMeta();

    const g = `https://graph.facebook.com/${PHIEN_BAN}`;
    expect(url).toEqual([`${g}/oauth/access_token`, `${g}/debug_token`, `${g}/debug_token`]);
  });

  it("script lấy token tay dùng hằng chung, không khai phiên bản riêng", () => {
    const nguon = goc("scripts/meta-ads-lay-token.ts");
    expect(nguon).toContain("https://graph.facebook.com/${META_GRAPH_VERSION}");
    expect(nguon).not.toMatch(/\bv\d+\.\d+\b/);
  });
});

describe("meta-ads-nightly — chạy cả node với phản hồi Insights", () => {
  const tra = (qs: Record<string, unknown>) => JSON.stringify(qs.after ? TRANG_2 : TRANG_1);

  it("gọi đúng phiên bản + tham số, đi hết hai trang", async () => {
    const { loi, insights, land } = await chayNode(tra);
    expect(loi).toBeNull();
    expect(insights.map((g) => g.url)).toEqual(
      Array(2).fill(`https://graph.facebook.com/${PHIEN_BAN}/act_1/insights`),
    );
    expect(insights.map((g) => g.qs?.after)).toEqual([undefined, "MjQZD"]);
    for (const g of insights) {
      // `encoding: "text"` là thứ khiến n8n trả chữ nguyên văn; bỏ nó thì n8n thật trả object và node dừng.
      expect(g).toMatchObject({ method: "GET", encoding: "text", json: false });
      expect(g.qs).toMatchObject({
        limit: 500,
        access_token: "TOKEN-GIA",
        level: "campaign",
        time_increment: 1,
        time_range: JSON.stringify({ since: "2026-10-23", until: "2026-10-29" }),
        fields:
          "spend,campaign_id,campaign_name,objective,impressions,clicks,cpc,ctr,cpm,reach,frequency,account_currency,account_id",
      });
    }
    // Kho thô nhận đúng chữ của từng trang, không dựng lại.
    expect(land.map((g) => g.body?.payload)).toEqual([JSON.stringify(TRANG_1), JSON.stringify(TRANG_2)]);
  });

  it("ra đúng số tiền trong sổ, và lượt dựng lại từ kho thô ra y hệt", async () => {
    const { ads } = await chayNode(tra);
    expect(ads).toHaveLength(1);
    const { source, rows } = ingestAdsBodySchema.parse(ads[0].body);
    const so = rows.map((r) => prepareAdsExpenseRow(source, r));
    expect(so.map((r) => [r.refId, r.amount])).toEqual([
      ["META:2026-10-23:C1", 88_281], // 80.255 × 1,1 = 88.280,5
      ["META:2026-10-24:C1", 0], // dòng 0đ vẫn gửi, để hạ số cũ về 0
      ["META:2026-10-29:C2", 165_000],
    ]);

    const dungLai = [...TRANG_1.data, ...TRANG_2.data].map((p) => {
      const m = mapMetaAdsReport(p);
      if (!m.ok) throw new Error(m.loi);
      return prepareAdsExpenseRow("META", { ...m.row, vatRate: VAT_META });
    });
    expect(dungLai).toEqual(so);
  });

  it("Meta từ chối lời gọi (vd phiên bản bị khai tử) ⇒ lượt lỗi, KHÔNG gửi dòng chi tiêu nào về app", async () => {
    const { loi, ads, land } = await chayNode(() => {
      throw new Error("Request failed with status code 400");
    });
    expect(loi?.message).toContain("META insights lỗi");
    expect(ads).toEqual([]);
    expect(land).toEqual([]);
  });

  it("hỏng ở trang 2 ⇒ cũng không gửi nửa vời phần của trang 1", async () => {
    const { loi, ads } = await chayNode((qs) => {
      if (qs.after) throw new Error("Request failed with status code 500");
      return JSON.stringify(TRANG_1);
    });
    expect(loi).not.toBeNull();
    expect(ads).toEqual([]);
  });
});
