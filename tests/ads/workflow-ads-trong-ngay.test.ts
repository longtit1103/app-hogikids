import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ingestAdsBodySchema } from "@/lib/ingest/ads-schema";

/** Chạy THẬT node Code của hai workflow trong ngày với `http` giả. Đồng hồ mặc định 00:05 giờ VN 28/12 (UTC còn là 27/12). */

type YeuCau = { method: string; url: string; qs?: Record<string, unknown>; body?: Record<string, unknown>; headers?: Record<string, string> };
const LUC = Date.parse("2026-12-27T17:05:00.000Z");
const HOM_NAY = "2026-12-28";
const KHOA: Record<string, string> = {
  n8nAppUrl: "https://app.test",
  n8nIngestSecret: "bi-mat-ingest",
  n8nTokenVaultSecret: "bi-mat-kho-token",
  metaAdsAccountId: "act_1",
  tiktokBusinessAppSecret: "bi-mat-app-tiktok",
  tiktokBusinessToken: "bi-mat-token-tiktok",
  tiktokBusinessAppId: "app1",
  tiktokShopShopId: "kho1",
};
const TOKEN_META = "EAAGtokenGia1234567890";

type NodeN8n = { name: string; type: string; parameters: { jsCode?: string; query?: string; rule?: unknown } };
const docWf = (ten: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "n8n", `${ten}.json`), "utf8")) as { nodes: NodeN8n[]; settings: Record<string, unknown> };
const maNode = (ten: string) => docWf(ten).nodes.find((n) => n.parameters.jsCode)!.parameters.jsCode!;

async function chay(ten: string, tra: (o: YeuCau) => unknown, luc = LUC) {
  const goi: YeuCau[] = [];
  const nhatKy: string[] = [];
  const http = async (o: YeuCau) => {
    goi.push(o);
    if (o.url.startsWith(KHOA.n8nAppUrl)) {
      if (o.url.endsWith("/meta-token")) return { accessToken: TOKEN_META };
      const r = tra(o);
      return r === undefined ? { stats: { rowsUpserted: 1 } } : r;
    }
    const r = tra(o);
    return typeof r === "string" ? r : JSON.stringify(r);
  };
  class NgayGia extends Date {
    constructor(...a: [] | [number | string]) {
      super(a.length === 0 ? luc : a[0]);
    }
    static now() {
      return luc;
    }
  }
  const Ham = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (...a: unknown[]) => Promise<unknown>;
  const ham = new Ham("$input", "$execution", "Date", "console", "setTimeout", maNode(ten));
  let loi: Error | null = null;
  try {
    await ham.call(
      { helpers: { httpRequest: http } },
      { all: () => Object.entries(KHOA).map(([key, value]) => ({ json: { key, value } })) },
      { id: "77" },
      NgayGia,
      { log: (m: string) => nhatKy.push(m) },
      (f: () => void) => f(),
    );
  } catch (e) {
    loi = e as Error;
  }
  const toi = (duoi: string) => goi.filter((g) => g.url.endsWith(duoi)).map((g) => g.body!);
  return { goi, nhatKy, loi, ads: toi("/api/ingest/ads"), raw: toi("/api/ingest/raw"), bao: toi("/api/ingest/loi-luot-n8n") };
}

const dongMeta = (id: string, spend: string, them = {}) => ({
  campaign_id: id, campaign_name: `CD ${id}`, spend, account_currency: "VND", date_start: HOM_NAY, date_stop: HOM_NAY, ...them,
});

describe("meta-ads-trong-ngay", () => {
  it("kéo ĐÚNG hôm nay giờ VN, đi hết các trang, gửi tiền chưa VAT kèm dấu lượt; lưu bản thô kèm mốc chụp", async () => {
    const trang = (o: YeuCau) =>
      o.qs?.after === "T2"
        ? { data: [dongMeta("C2", "0")] }
        : { data: [dongMeta("C1", "100000.4")], paging: { cursors: { after: "T2" }, next: "x" } };
    const k = await chay("meta-ads-trong-ngay", (o) => (o.url.includes("graph.facebook.com") ? trang(o) : undefined));
    expect(k.loi).toBeNull();
    expect(JSON.parse(String(k.goi.find((g) => g.url.includes("/insights"))!.qs!.time_range))).toEqual({ since: HOM_NAY, until: HOM_NAY });
    expect(k.ads).toEqual([
      {
        source: "META",
        lich: "trong-ngay",
        rows: [
          { date: HOM_NAY, campaignId: "C1", campaignName: "CD C1", spendExVat: 100000, vatRate: 0.1 },
          { date: HOM_NAY, campaignId: "C2", campaignName: "CD C2", spendExVat: 0, vatRate: 0.1 },
        ],
      },
    ]);
    expect(ingestAdsBodySchema.safeParse(k.ads[0]).success).toBe(true);
    expect(k.raw).toHaveLength(2);
    expect(k.raw[0]).toMatchObject({ stream: "meta/report", shopId: "act_1", lich: "trong-ngay", chupLuc: new Date(LUC).toISOString() });
    expect(k.bao).toEqual([]);
  });

  it("hôm nay chưa chạy quảng cáo: vẫn gửi một lượt rỗng để app biết số còn tươi", async () => {
    const k = await chay("meta-ads-trong-ngay", (o) => (o.url.includes("graph") ? { data: [] } : undefined));
    expect(k.ads).toEqual([{ source: "META", lich: "trong-ngay", rows: [] }]);
    expect(ingestAdsBodySchema.safeParse(k.ads[0]).success).toBe(true);
    expect(k.raw).toEqual([]);
  });

  it.each([
    ["sai tiền tệ", { data: [dongMeta("C1", "1", { account_currency: "USD" })] }],
    ["dòng của ngày khác", { data: [dongMeta("C1", "1", { date_start: "2026-12-27" })] }],
    ["chi tiêu không phải số", { data: [dongMeta("C1", "abc")] }],
    ["Meta báo lỗi", { error: { code: 17, message: `giới hạn ${TOKEN_META}` } }],
  ])("%s ⇒ không ghi đồng nào, báo app kèm dấu lượt, không lộ khoá", async (_ten, than) => {
    const k = await chay("meta-ads-trong-ngay", (o) => (o.url.includes("graph") ? than : undefined));
    expect(k.loi).not.toBeNull();
    expect(k.ads).toEqual([]);
    expect(k.bao).toHaveLength(1);
    expect(k.bao[0]).toMatchObject({ kind: "META_ADS", workflow: "meta-ads-trong-ngay", lich: "trong-ngay", luotId: "77" });
    expect(JSON.stringify([k.bao, k.loi!.message, k.nhatKy])).not.toContain(TOKEN_META);
  });

  it.each([["14:14", 1], ["14:15", 0], ["14:45", 0], ["15:00", 1]])("lượt %s: tiền luôn vào sổ, bản thô chỉ lưu ở lượt đầu giờ", async (gio, soBan) => {
    const k = await chay(
      "meta-ads-trong-ngay",
      (o) => (o.url.includes("graph") ? { data: [dongMeta("C1", "5000")] } : undefined),
      Date.parse(`${HOM_NAY}T${gio}:00+07:00`),
    );
    expect(k.loi).toBeNull();
    expect([k.ads.length, k.raw.length]).toEqual([1, soBan]);
  });

  it("lưu bản thô hỏng thì tiền vẫn vào sổ, lượt không tính là hỏng", async () => {
    const k = await chay("meta-ads-trong-ngay", (o) => {
      if (o.url.includes("graph")) return { data: [dongMeta("C1", "5000")] };
      if (o.url.endsWith("/raw")) throw new Error("app 502");
      return undefined;
    });
    expect(k.loi).toBeNull();
    expect(k.ads).toHaveLength(1);
  });
});

/** TikTok giả: `chi[adv]` = [đấu giá, GMV Max]. */
function tiktokGia(chi: Record<string, [string, string]>, them: (o: YeuCau) => unknown = () => undefined) {
  const ok = (data: unknown) => ({ code: 0, message: "OK", data });
  const dong = (khoa: string, tien: string) => ({
    list: [{ dimensions: { campaign_id: "CD1", stat_time_day: `${HOM_NAY} 00:00:00` }, metrics: { campaign_name: "CD", [khoa]: tien } }],
    page_info: { total_page: 1 },
  });
  return (o: YeuCau) => {
    const r = them(o);
    if (r !== undefined) return r;
    if (o.url.startsWith(KHOA.n8nAppUrl)) return undefined;
    const adv = String(o.qs?.advertiser_id ?? "");
    if (o.url.endsWith("/bc/get/")) return ok({ list: [{ bc_info: { bc_id: "BC1" } }] });
    if (o.url.endsWith("/bc/account/transaction/get/"))
      return ok({
        transaction_list: [
          { transaction_type: "BILL_PAYMENT", create_time: "2026-12-25 10:00:00", subtotal: "100000", tax_amount: "8000" },
          { transaction_type: "BILL_PAYMENT", create_time: "2026-12-20 10:00:00", subtotal: "100000", tax_amount: "19000" }, // ngoài 7 ngày
        ],
        page_info: { total_page: 1 },
      });
    if (o.url.endsWith("/oauth2/advertiser/get/")) return ok({ list: Object.keys(chi).map((id) => ({ advertiser_id: id, advertiser_name: `TK ${id}` })) });
    if (o.url.endsWith("/advertiser/info/")) return ok({ list: [{ currency: "VND" }] });
    if (o.url.endsWith("/report/integrated/get/")) return ok(dong("spend", chi[adv][0]));
    if (o.url.endsWith("/gmv_max/report/get/")) return ok(dong("cost", chi[adv][1]));
    throw new Error(`gọi lạ ${o.url}`);
  };
}

describe("tiktok-ads-trong-ngay", () => {
  it("mọi tài khoản, cả đấu giá lẫn GMV Max, đúng hôm nay; VAT đo từ hoá đơn 7 ngày; không đụng luồng hoá đơn của lượt đêm", async () => {
    const k = await chay("tiktok-ads-trong-ngay", tiktokGia({ A1: ["10000", "20000"] }));
    expect(k.loi).toBeNull();
    const chung = { date: HOM_NAY, campaignId: "CD1", campaignName: "CD", vatRate: 0.08 };
    expect(k.ads).toEqual([
      { source: "TIKTOK_ADS", lich: "trong-ngay", rows: [{ ...chung, adType: "auction", spendExVat: 10000 }, { ...chung, adType: "gmv_max", spendExVat: 20000 }] },
    ]);
    expect(ingestAdsBodySchema.safeParse(k.ads[0]).success).toBe(true);
    for (const g of k.goi.filter((x) => x.url.includes("/report/"))) {
      expect([g.qs!.start_date, g.qs!.end_date]).toEqual([HOM_NAY, HOM_NAY]);
    }
    expect(k.goi.find((g) => g.url.includes("gmv_max"))!.qs!.store_ids).toBe('["kho1"]');
    expect(new Set(k.raw.map((b) => b.stream))).toEqual(new Set(["tiktokbusiness/report"]));
    expect(k.goi.some((g) => g.url.includes("luot-hoa-don"))).toBe(false);
  });

  it("một tài khoản hỏng: phần còn lại vẫn vào sổ, rồi báo app đúng tài khoản hỏng", async () => {
    const k = await chay(
      "tiktok-ads-trong-ngay",
      tiktokGia({ A1: ["1000", "0"], A2: ["2000", "0"] }, (o) =>
        o.qs?.advertiser_id === "A2" ? { code: 40002, message: "tham số sai" } : undefined,
      ),
    );
    expect((k.ads[0].rows as { spendExVat: number }[]).map((r) => r.spendExVat)).toEqual([1000, 0]);
    expect(k.loi!.message).toContain("TK A2");
    expect(k.bao[0]).toMatchObject({ kind: "TIKTOK_ADS", lich: "trong-ngay" });
  });

  it.each([
    ["VAT ngoài dải", "/bc/account/transaction/get/", { code: 0, data: { transaction_list: [{ transaction_type: "BILL_PAYMENT", create_time: "2026-12-25 1", subtotal: "100", tax_amount: "50" }] } }],
    ["hoá đơn đổi tên loại", "/bc/account/transaction/get/", { code: 0, data: { transaction_list: [{ transaction_type: "LA", create_time: "2026-12-25 1", subtotal: "100", tax_amount: "10" }] } }],
    ["token bị từ chối", "/bc/get/", { code: 40105, message: `token ${KHOA.tiktokBusinessToken} revoked` }],
  ])("%s ⇒ không ghi đồng nào, báo app, không lộ khoá", async (_ten, duong, than) => {
    const k = await chay("tiktok-ads-trong-ngay", tiktokGia({ A1: ["1", "1"] }, (o) => (o.url.endsWith(duong) ? than : undefined)));
    expect(k.ads).toEqual([]);
    expect(k.bao).toHaveLength(1);
    expect(JSON.stringify([k.bao, k.loi!.message, k.nhatKy])).not.toContain(KHOA.tiktokBusinessToken);
  });

  it("thiếu quyền xem hoá đơn thì dùng VAT mặc định 10%, y như lượt đêm", async () => {
    const k = await chay(
      "tiktok-ads-trong-ngay",
      tiktokGia({ A1: ["1", "1"] }, (o) => (o.url.endsWith("/transaction/get/") ? { code: 40001, message: "no finance role" } : undefined)),
    );
    expect((k.ads[0].rows as { vatRate: number }[])[0].vatRate).toBe(0.1);
  });
});

describe("hai workflow trong ngày bám đúng lượt đêm", () => {
  const layHang = (ma: string, ten: string) => new RegExp(`const ${ten} = ([^;]+);`).exec(ma)?.[1];

  it("cùng phiên bản Graph API và VAT Meta", () => {
    const dem = maNode("meta-ads-nightly");
    expect(layHang(maNode("meta-ads-trong-ngay"), "GRAPH_VERSION")).toBe(`"${/graphVersion: "([^"]+)"/.exec(dem)![1]}"`);
    expect(Number(layHang(maNode("meta-ads-trong-ngay"), "VAT_META"))).toBe(Number(/vatRate: "([^"]+)"/.exec(dem)![1]));
  });

  it("cùng ba hằng VAT và luật thiếu quyền của TikTok", () => {
    for (const h of ["VAT_MAC_DINH", "VAT_TRAN_DUOI", "VAT_TRAN_TREN", "THIEU_QUYEN_FINANCE"]) {
      expect(layHang(maNode("tiktok-ads-trong-ngay"), h), h).toBe(layHang(maNode("tiktok-business-nightly"), h));
    }
  });

  it.each(["meta-ads-trong-ngay", "tiktok-ads-trong-ngay"])("%s: câu SQL lấy đủ mọi khoá node dùng", (ten) => {
    const sql = docWf(ten).nodes.find((n) => n.parameters.query)!.parameters.query!;
    const dung = [...maNode(ten).matchAll(/"((?:n8n|metaAds|tiktok)[A-Za-z]+)"/g)].map((m) => m[1]);
    expect(dung.length).toBeGreaterThan(3);
    for (const k of dung) expect(sql, k).toContain(`'${k}'`);
  });

  it.each(["meta-ads-trong-ngay", "tiktok-ads-trong-ngay"])("%s: không xin chỉ số doanh thu Meta quy kết", (ten) => {
    expect(maNode(ten).replace(/^\s*(\/\/|\*).*$/gm, "")).not.toMatch(/purchase_roas|action_values/);
  });
});
