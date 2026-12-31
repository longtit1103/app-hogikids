import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Lượt chi phí TikTok Ads 01:15 gặp rớt mạng (DNS máy chủ không trả lời trong chốc lát) thì chờ rồi thử lại request ĐỌC.
 * Chạy THẬT cả node Code với `httpRequest` giả và đồng hồ giả. Bốn điều phải giữ:
 *  - ghi số trước, kêu lỗi sau: advertiser hỏng mạng không làm mất chi phí của advertiser khác, và lượt vẫn ĐỎ;
 *  - dấu lượt hoá đơn vẫn đúng một cặp cho mỗi BC, dù GET hoá đơn phải thử lại;
 *  - thời gian mất vì rớt mạng có trần cho CẢ LƯỢT; 429/5xx giữ đúng ba bậc cũ và không tính vào trần;
 *  - POST về app và lỗi tham số/quyền thì không thử lại.
 */

type YeuCau = {
  method: string;
  url: string;
  qs?: Record<string, unknown>;
  json?: boolean;
  body?: {
    stream?: string;
    loi?: string; xong?: boolean;
    giaiDoan?: string;
    ketQua?: string;
    soTrangDaGet?: number;
    rows?: { campaignId: string; spendExVat: number }[];
  };
};
type Hong = (r: YeuCau, lan: number) => void | Promise<void>;

const APP = "http://app.test";
const DS_BC = "/bc/get/";
const HOA_DON = "/bc/account/transaction/get/";
const TIN_DUNG = "/bc/account/cost/get/";
const DS_ADV = "/oauth2/advertiser/get/";
const TIEN_TE = "/advertiser/info/";
const DAU_GIA = "/report/integrated/get/";
const GMV_MAX = "/gmv_max/report/get/";
const GHI_CHI_PHI = "/api/ingest/ads";
const ADV = ["adv1", "adv2", "adv3"];
const BAT_DAU = new Date("2026-12-29T01:15:00+07:00");
const PHUT = 60_000;
const DNS = "getaddrinfo EAI_AGAIN business-api.tiktok.com";

/** Lỗi đúng hình dạng Code node nhận trên n8n 2.14.2 (đo 25/12/2026): object thường, mã HTTP ở `status`, `config` mang token. */
const loiN8n = (message: string, code: string, status?: number) => ({
  message,
  name: "AxiosError",
  code,
  config: { headers: { "Access-Token": "token-tiktok-gia" } },
  ...(status ? { status } : {}),
});
const loiDns = () => loiN8n(DNS, "EAI_AGAIN");
const loiHttp = (status: number) =>
  loiN8n(`Request failed with status code ${status}`, status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", status);

const KHOA = {
  n8nAppUrl: APP,
  n8nIngestSecret: "bi-mat-ingest",
  tiktokBusinessAppSecret: "app-secret-gia",
  tiktokBusinessToken: "token-tiktok-gia",
  tiktokBusinessAppId: "app-gia",
  tiktokShopShopId: "1",
};

const JS = (
  JSON.parse(readFileSync(path.resolve(process.cwd(), "n8n/tiktok-business-nightly.json"), "utf8")) as {
    nodes: { type: string; parameters: { jsCode?: string } }[];
  }
).nodes.find((n) => n.type === "n8n-nodes-base.code")!.parameters.jsCode!;

const la = (r: YeuCau, duoi: string) => r.url.endsWith(duoi);
/** Request hỏi riêng advertiser này (kiểm tiền tệ gửi mảng id, báo cáo gửi id trần). */
const cuaAdv = (r: YeuCau, id: string) =>
  r.qs?.advertiser_id === id || String(r.qs?.advertiser_ids ?? "").includes(`"${id}"`);

/** Dữ liệu TikTok của một lượt sạch: một BC có một hoá đơn, mỗi advertiser một campaign đấu giá. */
function duLieu(r: YeuCau): unknown {
  if (la(r, DS_BC)) return { list: [{ bc_info: { bc_id: "bc1" } }], page_info: { total_page: 1 } };
  if (la(r, HOA_DON)) {
    const hoaDon = {
      transaction_id: "hd1",
      transaction_type: "BILL_PAYMENT",
      create_time: "2026-12-25 10:00:00",
      subtotal: 100_000,
      tax_amount: 10_000,
      amount: 110_000,
    };
    return { transaction_list: [hoaDon], page_info: { page: 1, total_page: 1, total_number: 1 } };
  }
  if (la(r, TIN_DUNG)) return { cost_list: [], page_info: { page: 1, total_page: 0, total_number: 0 } };
  if (la(r, DS_ADV)) return { list: ADV.map((id) => ({ advertiser_id: id, advertiser_name: `TK ${id}` })) };
  if (la(r, TIEN_TE)) return { list: [{ currency: "VND" }] };
  if (la(r, DAU_GIA)) {
    const dong = {
      dimensions: { campaign_id: `cd-${String(r.qs?.advertiser_id)}`, stat_time_day: "2026-12-28 00:00:00" },
      metrics: { campaign_name: "CD", spend: "50000" },
    };
    return { list: [dong], page_info: { total_page: 1 } };
  }
  return { page_info: { total_page: 1 } };
}

async function chayLuot(hong: Hong, tra?: (r: YeuCau) => unknown, khoaThem: Record<string, string> = {}) {
  vi.useFakeTimers({ now: BAT_DAU });
  const nhatKy: string[] = [];
  vi.spyOn(console, "log").mockImplementation((m: string) => void nhatKy.push(m));
  const yeuCau: YeuCau[] = [];
  const httpRequest = async (r: YeuCau) => {
    yeuCau.push(r);
    await hong(r, yeuCau.filter((x) => x.url === r.url && JSON.stringify(x.qs) === JSON.stringify(r.qs)).length);
    if (r.url.startsWith(APP)) return { ok: true, stats: { landed: 1, rowsUpserted: r.body?.rows?.length ?? 0 } };
    const than = tra?.(r) ?? { code: 0, message: "OK", data: duLieu(r) };
    return r.json ? than : JSON.stringify(than);
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  let xongLuc = 0;
  const ket = (
    new AsyncFunction("$input", "$execution", JS).call(
      { helpers: { httpRequest } },
      { all: () => Object.entries({ ...KHOA, ...khoaThem }).map(([key, value]) => ({ json: { key, value } })) },
      { mode: "production", id: "1" },
    ) as Promise<unknown>
  )
    .then(
      () => null,
      (e: Error) => e.message,
    )
    .finally(() => {
      xongLuc = Date.now();
    });
  await vi.runAllTimersAsync();
  const loi = await ket;
  const viTri = (dk: (r: YeuCau) => boolean) => yeuCau.findIndex(dk);
  return {
    loi,
    nhatKy,
    viTri,
    matMs: xongLuc - BAT_DAU.getTime(),
    dem: (duoi: string, adv?: string) => yeuCau.filter((r) => la(r, duoi) && (!adv || cuaAdv(r, adv))).length,
    chiPhi: yeuCau.filter((r) => la(r, GHI_CHI_PHI)).flatMap((r) => r.body!.rows!.map((d) => d.campaignId)),
    dau: yeuCau.filter((r) => la(r, "/api/ingest/luot-hoa-don-tiktok")).map((r) => [r.body?.giaiDoan, r.body?.ketQua]),
    xong: yeuCau.filter((r) => la(r, "/api/ingest/loi-luot-n8n") && r.body?.xong === true).map((r) => r.body),
    baoApp: yeuCau.filter((r) => la(r, "/api/ingest/loi-luot-n8n") && r.body?.xong !== true).map((r) => String(r.body?.loi)),
  };
}

const DU_CHI_PHI = ADV.map((id) => `cd-${id}`);
const DAU_SACH = [
  ["bat-dau", undefined],
  ["ket-thuc", "xong"],
];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("tiktok-business-nightly: rớt mạng thì thử lại", () => {
  it.each([
    ["danh sách Business Center", DS_BC],
    ["hoá đơn", HOA_DON],
    ["danh sách advertiser", DS_ADV],
    ["báo cáo đấu giá", DAU_GIA],
    ["báo cáo GMV Max", GMV_MAX],
    ["tín dụng tặng", TIN_DUNG],
  ])("%s: DNS hỏng hai lần rồi lên lại ⇒ lượt xanh, đủ chi phí, dấu lượt đúng một cặp", async (_ten, duoi) => {
    let soLan = 0;
    const kq = await chayLuot((r) => {
      if (la(r, duoi) && ++soLan <= 2) throw loiDns();
    });
    expect(kq.loi).toBeNull();
    expect(kq.chiPhi).toEqual(DU_CHI_PHI);
    expect(kq.dau).toEqual(DAU_SACH);
    expect(kq.baoApp).toHaveLength(0);
    const vet = kq.nhatKy.filter((m) => m.includes("rớt mạng"));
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
      if (la(r, DS_BC) && lan === 1) throw tao();
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(DS_BC)).toBe(2);
  });

  it("mạng hỏng suốt ở request đầu ⇒ thử lại đúng 5 lần rồi ĐỎ, báo về app một lần kèm lỗi gốc, không lộ token", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, DS_BC)) throw loiDns();
    });
    expect(kq.dem(DS_BC)).toBe(6);
    expect(kq.loi).toContain(DNS);
    expect(kq.loi).toContain("đã thử lại 5 lần");
    expect(kq.baoApp).toHaveLength(1);
    expect(kq.baoApp[0]).toContain(DNS);
    expect(kq.baoApp[0]).not.toContain("token-tiktok-gia");
    expect(kq.matMs).toBeLessThan(10 * PHUT);
  });

  it("hoá đơn hỏng mạng suốt ⇒ dấu kết thúc `loi` đúng một lần, lượt ĐỎ, không ghi chi phí bằng VAT đoán", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, HOA_DON)) throw loiDns();
    });
    expect(kq.dem(HOA_DON)).toBe(6);
    expect(kq.dau).toEqual([
      ["bat-dau", undefined],
      ["ket-thuc", "loi"],
    ]);
    expect(kq.chiPhi).toEqual([]);
    expect(kq.loi).toContain(DNS);
    expect(kq.baoApp).toHaveLength(1);
  });

  it("một advertiser hỏng mạng suốt ⇒ chi phí advertiser khác vẫn vào sổ TRƯỚC khi lượt ĐỎ", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, DAU_GIA) && cuaAdv(r, "adv1")) throw loiDns();
    });
    expect(kq.dem(DAU_GIA, "adv1")).toBe(6);
    expect(kq.chiPhi).toEqual(["cd-adv2", "cd-adv3"]);
    expect(kq.loi).toContain("hỏng 1/3 advertiser");
    expect(kq.loi).toContain(DNS);
    expect(kq.viTri((r) => la(r, GHI_CHI_PHI))).toBeLessThan(kq.viTri((r) => la(r, "/api/ingest/loi-luot-n8n")));
  });

  it("mọi advertiser cùng hỏng ⇒ trần 10 phút tính cho cả lượt, không cộng dồn theo từng request", async () => {
    const kq = await chayLuot((r) => {
      if (la(r, TIEN_TE)) throw loiDns();
    });
    // Advertiser đầu dùng hết 485 giây chờ; kế tiếp chỉ còn chỗ cho 5 + 15 + 45, rồi 5 + 15 (tổng 590 giây).
    expect(ADV.map((id) => kq.dem(TIEN_TE, id))).toEqual([6, 4, 3]);
    expect(kq.loi).toContain("đã thử lại 2 lần, cả lượt hết 10 phút dành cho rớt mạng");
    expect(kq.matMs).toBeLessThan(11 * PHUT);
    expect(kq.baoApp).toHaveLength(1);
  });

  it("request treo lâu rồi mới hỏng ⇒ giờ treo cũng trừ vào trần", async () => {
    const kq = await chayLuot(async (r) => {
      if (!la(r, DS_BC)) return;
      await new Promise((xong) => setTimeout(xong, 5 * PHUT));
      throw loiN8n("timeout of 300000ms exceeded", "ECONNABORTED");
    });
    // 5 phút treo + chờ 5 giây + 5 phút treo = quá trần ⇒ dừng sau một lần thử lại.
    expect(kq.dem(DS_BC)).toBe(2);
    expect(kq.loi).toContain("cả lượt hết 10 phút dành cho rớt mạng");
  });
});

describe("tiktok-business-nightly: các lỗi khác giữ luật cũ", () => {
  it.each([
    [429, DS_BC],
    [503, DS_BC],
    [429, HOA_DON],
  ])("TikTok nghẽn (HTTP %i) suốt ở %s ⇒ đúng ba bậc 3s/8s/20s rồi chịu thua", async (ma, duoi) => {
    const kq = await chayLuot((r) => {
      if (la(r, duoi)) throw loiHttp(ma);
    });
    expect(kq.dem(duoi)).toBe(4);
    expect(kq.matMs).toBe(31_000);
    expect(kq.loi).toContain(`status code ${ma}`);
  });

  it("một request vừa rớt mạng vừa bị 429 ⇒ mỗi loại đếm riêng, 429 vẫn đủ ba bậc", async () => {
    const kq = await chayLuot((r, lan) => {
      if (!la(r, DS_BC)) return;
      if (lan <= 3) throw loiDns();
      if (lan <= 6) throw loiHttp(429);
    });
    expect(kq.loi).toBeNull();
    expect(kq.dem(DS_BC)).toBe(7);
    expect(kq.matMs).toBe(65_000 + 31_000);
  });

  it("giờ chờ vì 429 không ăn vào trần của rớt mạng", async () => {
    // Mọi request trước đó đều bị 429 ba lần (31 giây mỗi request), rồi tín dụng rớt mạng: vẫn còn nguyên 5 lần thử lại.
    // Tổng giờ chờ hai loại vượt 10 phút thì ca này mới có nghĩa.
    const kq = await chayLuot((r, lan) => {
      if (r.url.startsWith(APP)) return;
      if (la(r, TIN_DUNG)) throw loiDns();
      if (lan <= 3) throw loiHttp(429);
    });
    expect(kq.matMs).toBeGreaterThan(10 * PHUT);
    expect(kq.dem(TIN_DUNG)).toBe(6);
    expect(kq.chiPhi).toEqual(DU_CHI_PHI);
    expect(kq.loi).toContain("đã thử lại 5 lần)");
  });

  it.each([
    ["lỗi tham số 40002", { code: 40002, message: "page_size: number must be most 50" }],
    ["token bị từ chối 40105", { code: 40105, message: "Access token is invalid" }],
  ])("%s ở hoá đơn ⇒ dừng ngay, không thử lại", async (_ten, than) => {
    const kq = await chayLuot(
      () => {},
      (r) => (la(r, HOA_DON) ? than : undefined),
    );
    expect(kq.dem(HOA_DON)).toBe(1);
    expect(kq.matMs).toBe(0);
    expect(kq.loi).toContain(String(than.code));
    expect(kq.dau).toEqual([
      ["bat-dau", undefined],
      ["ket-thuc", "loi"],
    ]);
  });

  it.each([
    ["HTTP 400", DS_BC, () => loiHttp(400)],
    // Câu chữ dựng riêng để khoá nhánh `status`: đã có mã HTTP thì không bao giờ là rớt mạng.
    ["có mã HTTP dù câu lỗi giống lỗi mạng", DS_BC, () => loiN8n("ETIMEDOUT", "ERR_BAD_REQUEST", 400)],
    ["không gửi được chi phí về app (request GHI)", GHI_CHI_PHI, () => loiN8n("connect ECONNREFUSED", "ECONNREFUSED")],
  ])("%s ⇒ dừng ngay, không thử lại", async (_ten, duoi, tao) => {
    const kq = await chayLuot((r) => {
      if (la(r, duoi)) throw tao();
    });
    expect(kq.loi).not.toBeNull();
    expect(kq.dem(duoi)).toBe(1);
    expect(kq.baoApp).toHaveLength(1);
  });
});

describe("tiktok-business-nightly: báo lượt xong", () => {
  it("lượt sạch ⇒ báo xong một lần; kéo ít ngày hơn lượt đêm hoặc lượt hỏng ⇒ không báo", async () => {
    const sach = await chayLuot(() => {});
    expect(sach.loi).toBeNull();
    expect(sach.xong).toEqual([{ kind: "TIKTOK_ADS", workflow: "tiktok-business-nightly", luotId: "1", xong: true, phuNgay: 7 }]);

    const ngan = await chayLuot(() => {}, undefined, { tiktokBusinessManualDays: "2" });
    expect(ngan.loi).toBeNull();
    expect(ngan.xong).toEqual([]);

    const hong = await chayLuot(() => {}, (r) => (la(r, DS_ADV) ? { code: 40105, message: "token chết" } : undefined));
    expect(hong.loi).not.toBeNull();
    expect(hong.xong).toEqual([]);
  });

  it("bỏ qua BC thiếu quyền finance (hoá đơn hay tín dụng), hoặc bản thô không lưu được ⇒ lượt xanh nhưng KHÔNG báo xong", async () => {
    const thieuQuyen = { code: 40001, message: "No finance permission" };
    for (const duoi of [HOA_DON, TIN_DUNG]) {
      const kq = await chayLuot(() => {}, (r) => (la(r, duoi) ? thieuQuyen : undefined));
      expect(kq.loi, duoi).toBeNull();
      expect(kq.xong, duoi).toEqual([]);
    }
    const banTho = await chayLuot((r) => {
      if (la(r, "/api/ingest/raw") && r.body?.stream === "tiktokbusiness/report") throw new Error("502");
    });
    expect(banTho.loi).toBeNull();
    expect(banTho.xong).toEqual([]);
  });

  it("kéo bù hoá đơn lùi 20 ngày ⇒ báo phủ 20 ngày, đêm thường 7 ngày sau đó không tắt được", async () => {
    const tuNgay = new Date(BAT_DAU.getTime() + 7 * 3_600_000 - 20 * 86_400_000).toISOString().slice(0, 10);
    const kq = await chayLuot(() => {}, undefined, { tiktokBusinessHoaDonTuNgay: tuNgay });
    expect(kq.loi).toBeNull();
    expect((kq.xong[0] as { phuNgay: number }).phuNgay).toBe(20);
  });
});
