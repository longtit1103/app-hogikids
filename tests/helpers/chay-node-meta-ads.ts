import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Chạy CẢ node Code "Kéo spend Meta" của `n8n/meta-ads-nightly.json` như n8n chạy: thân hàm async với `$input`,
 * `$execution`, `this.helpers.httpRequest`. `http` giả trả lời ĐÚNG DẠNG đo trên n8n 2.14.2 thật (lỗi đi qua
 * JSON.stringify giữa tiến trình chính và task runner):
 *  - lỗi HTTP ném ra là OBJECT THƯỜNG (không phải `Error`), chỉ còn message/name/stack/config/code/status — KHÔNG có
 *    `response`, tức mất thân trả lời; `config.params` mang nguyên `access_token`, `config.headers` mang bearer;
 *  - lỗi mạng không có `status`;
 *  - gọi với `returnFullResponse` + `ignoreHttpStatusErrors` thì mọi mã HTTP đều trả `{ statusCode, body }`.
 */
export type YeuCau = {
  method: string;
  url: string;
  headers?: Record<string, string>;
  qs?: Record<string, unknown>;
  body?: Record<string, unknown>;
  encoding?: string;
  json?: boolean;
  returnFullResponse?: boolean;
  ignoreHttpStatusErrors?: boolean;
  timeout?: number;
};
export type TraLoi = { status: number; than: unknown } | { loiMang: string; ma: string };

/** 01:00 ngày 30/10/2026 giờ VN ⇒ cửa sổ 7 ngày = 23/10 → 29/10. */
export const LUC_CHAY_META = Date.parse("2026-10-29T18:00:00.000Z");

export const TOKEN_GIA = "EAAGtokenGiaKhongDungDuoc1234567890";
export const KHOA_META: Record<string, string> = {
  n8nAppUrl: "https://app.test",
  n8nIngestSecret: "khoa+ingest/gia==",
  n8nTokenVaultSecret: "khoa-kho-token-gia",
  metaAdsAccountId: "act_1",
};

function loiAxios(o: YeuCau, message: string, code: string, status?: number): object {
  return {
    message,
    name: status === undefined ? "Error" : "AxiosError",
    stack: `AxiosError: ${message}\n    at settle`,
    config: { url: o.url, params: o.qs, headers: o.headers },
    code,
    ...(status === undefined ? {} : { status }),
  };
}

export function traNhuN8n(o: YeuCau, tl: TraLoi): unknown {
  if ("loiMang" in tl) throw loiAxios(o, tl.loiMang, tl.ma);
  const body = o.encoding === "text" && typeof tl.than !== "string" ? JSON.stringify(tl.than) : tl.than;
  if (tl.status >= 400 && !o.ignoreHttpStatusErrors) {
    throw loiAxios(o, `Request failed with status code ${tl.status}`, "ERR_BAD_REQUEST", tl.status);
  }
  return o.returnFullResponse ? { statusCode: tl.status, headers: {}, body } : body;
}

export type CauHinhChay = {
  khoa?: Record<string, string>;
  /** Trả lời của kho token; mặc định token còn 40 ngày. */
  khoToken?: () => TraLoi;
  /** Trả lời của Insights theo THỨ TỰ LẦN GỌI (0, 1, 2…). */
  insights?: (lan: number, qs: Record<string, unknown>) => TraLoi;
  raw?: (lan: number) => TraLoi;
  ads?: (lan: number) => TraLoi;
  baoLoi?: () => TraLoi;
  /** `null` = execution không có id. */
  luotId?: string | null;
};

export const hanToken = (ngayToken: number, ngayDuLieu = 40): TraLoi => ({
  status: 200,
  than: {
    accessToken: TOKEN_GIA,
    expireAt: LUC_CHAY_META / 1000 + ngayToken * 86400,
    dataAccessExpireAt: LUC_CHAY_META / 1000 + ngayDuLieu * 86400,
  },
});

export async function chayNodeMeta(c: CauHinhChay = {}) {
  const wf = JSON.parse(readFileSync(path.join(process.cwd(), "n8n/meta-ads-nightly.json"), "utf8")) as {
    nodes: { name: string; parameters: { jsCode?: string } }[];
  };
  const js = wf.nodes.find((n) => n.name === "Kéo spend Meta")?.parameters.jsCode ?? "";

  const goi: YeuCau[] = [];
  const nhatKy: string[] = [];
  const choMs: number[] = [];
  const dem = { insights: 0, raw: 0, ads: 0 };
  const httpRequest = async (o: YeuCau) => {
    goi.push(o);
    if (o.url.startsWith("https://graph.facebook.com/")) {
      return traNhuN8n(o, (c.insights ?? (() => ({ status: 200, than: { data: [] } })))(dem.insights++, o.qs ?? {}));
    }
    if (o.url.endsWith("/api/ingest/meta-token")) return traNhuN8n(o, (c.khoToken ?? (() => hanToken(40)))());
    if (o.url.endsWith("/api/ingest/raw")) {
      return traNhuN8n(o, (c.raw ?? (() => ({ status: 200, than: { stats: { landed: 1 } } })))(dem.raw++));
    }
    if (o.url.endsWith("/api/ingest/ads")) {
      const so = (o.body?.rows as unknown[]).length;
      return traNhuN8n(o, (c.ads ?? (() => ({ status: 200, than: { stats: { rowsUpserted: so } } })))(dem.ads++));
    }
    if (o.url.endsWith("/api/ingest/loi-luot-n8n")) {
      return traNhuN8n(o, (c.baoLoi ?? (() => ({ status: 200, than: { ok: true } })))());
    }
    throw new Error(`lời gọi lạ: ${o.url}`);
  };
  class DateGia extends Date {
    constructor(...a: (number | string)[]) {
      super(a[0] ?? LUC_CHAY_META);
    }
    static now() {
      return LUC_CHAY_META;
    }
  }
  const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as FunctionConstructor;
  const chay = new AsyncFunction("$input", "$execution", "Date", "console", "setTimeout", js) as unknown as (
    ...a: unknown[]
  ) => Promise<unknown>;
  const khoa = c.khoa ?? KHOA_META;
  let ketQua: unknown = null;
  let loi: unknown = null;
  try {
    ketQua = await chay.call(
      { helpers: { httpRequest } },
      { all: () => Object.entries(khoa).map(([key, value]) => ({ json: { key, value } })) },
      c.luotId === null ? { mode: "production" } : { id: c.luotId ?? "200123", mode: "production" },
      DateGia,
      { log: (m: string) => void nhatKy.push(m) },
      // Đồng hồ chờ giả: ghi lại số ms rồi chạy ngay, để ca thử lại không đợi thật.
      (f: () => void, ms: number) => {
        choMs.push(ms);
        queueMicrotask(f);
      },
    );
  } catch (e) {
    loi = e;
  }
  const loc = (duoi: string) => goi.filter((g) => g.url.endsWith(duoi));
  return {
    ketQua,
    loi,
    /** Câu lỗi ném ra khỏi node — n8n hiện câu này (gồm cả dòng đầu của stack). */
    cauNem: loi === null ? null : String((loi as Error).message ?? loi),
    stackNem: String((loi as Error | null)?.stack ?? ""),
    nhatKy,
    choMs,
    insights: goi.filter((g) => g.url.includes("graph.facebook.com")),
    raw: loc("/api/ingest/raw"),
    ads: loc("/api/ingest/ads"),
    bao: loc("/api/ingest/loi-luot-n8n").filter((g) => g.body?.xong !== true),
    xong: loc("/api/ingest/loi-luot-n8n").filter((g) => g.body?.xong === true),
    cauBao: loc("/api/ingest/loi-luot-n8n").filter((g) => g.body?.xong !== true).map((g) => String(g.body?.loi)),
  };
}
