import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

/**
 * `tiktok-business-nightly` báo lượt HỎNG về app (`POST /api/ingest/loi-luot-n8n`) rồi NÉM TIẾP. Trước đây lỗi phía nguồn
 * (token, VAT, advertiser, tín dụng, hoá đơn, thiếu khoá…) chỉ để lại execution đỏ trong n8n — app không có dòng
 * `SyncLog` nào nên banner đồng bộ im lặng.
 *
 * Hai lớp: (1) CHẠY THẬT hàm `baoLoiLuotVeApp` cắt nguyên văn từ jsCode với `http` giả; (2) CHẠY THẬT CẢ node Code với
 * `$input`/`$execution`/`this.helpers.httpRequest` giả — chứng minh lỗi ném ở ĐẦU lượt (thiếu khoá) lẫn GIỮA lượt (token
 * bị TikTok từ chối) đều đi qua lối báo về app, và lỗi gốc vẫn được ném (execution đỏ).
 */

type NodeN8n = { type: string; parameters?: { jsCode?: string } };
const WF = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "n8n/tiktok-business-nightly.json"), "utf8"),
) as { nodes: NodeN8n[] };
const JS = WF.nodes.find((n) => n.type === "n8n-nodes-base.code")?.parameters?.jsCode ?? "";

/** Cắt nguyên văn một khai báo hàm (kể cả `async function`) bằng cách đếm ngoặc — cùng cách các suite workflow khác. */
function catHam(ten: string): string {
  const viTri = JS.indexOf(`function ${ten}(`);
  expect(viTri, `jsCode phải khai báo function ${ten}`).toBeGreaterThanOrEqual(0);
  const dau = JS.slice(0, viTri).endsWith("async ") ? viTri - "async ".length : viTri;
  const moNgoac = JS.indexOf("{", viTri);
  let sau = 0;
  for (let i = moNgoac; i < JS.length; i++) {
    if (JS[i] === "{") sau++;
    else if (JS[i] === "}") {
      sau--;
      if (sau === 0) return JS.slice(dau, i + 1);
    }
  }
  throw new Error(`function ${ten} thiếu ngoặc đóng`);
}

/** Hằng top-level một dòng (`const TEN = …;`). */
function catHang(ten: string): string {
  const m = new RegExp(`^const ${ten} = [^\\n]+;$`, "m").exec(JS);
  expect(m, `jsCode phải khai báo hằng ${ten}`).not.toBeNull();
  return (m as RegExpExecArray)[0];
}

type Http = (opts: { method: string; url: string; headers?: Record<string, string>; body?: unknown }) => Promise<unknown>;
type BaoLoi = (http: Http, khoa: Record<string, string>, luotId: string | undefined, e: unknown) => Promise<boolean>;

const baoLoiLuotVeApp = new Function(
  `"use strict";\nlet PHU_NGAY;\n${catHang("TRAN_CAU_LOI_BAO_APP")}\n${catHam("baoLoiLuotVeApp")}\nreturn baoLoiLuotVeApp;`,
)() as BaoLoi;

const KHOA_APP = { n8nAppUrl: "https://app.test", n8nIngestSecret: "bi-mat" };

describe("baoLoiLuotVeApp — một POST tới /api/ingest/loi-luot-n8n, không bao giờ ném", () => {
  it("gửi kind TIKTOK_ADS + tên workflow + mã lượt + câu lỗi, bearer INGEST_SECRET", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    expect(await baoLoiLuotVeApp(http, KHOA_APP, "104563", new Error("VAT ngoài dải"))).toBe(true);
    expect(http).toHaveBeenCalledTimes(1);
    const [opts] = http.mock.calls[0];
    expect(opts.method).toBe("POST");
    expect(opts.url).toBe("https://app.test/api/ingest/loi-luot-n8n");
    expect(opts.headers).toEqual({ Authorization: "Bearer bi-mat" });
    expect(opts.body).toEqual({
      kind: "TIKTOK_ADS",
      workflow: "tiktok-business-nightly",
      luotId: "104563",
      loi: "VAT ngoài dải",
    });
  });

  it("không có id execution ⇒ KHÔNG gửi khoá luotId (không gửi chữ 'undefined')", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    await baoLoiLuotVeApp(http, KHOA_APP, undefined, new Error("x"));
    expect(http.mock.calls[0][0].body).not.toHaveProperty("luotId");
  });

  it("câu lỗi dài (gom nhiều advertiser/BC) ⇒ cắt trong trần app 4000 ký tự, đánh dấu đã cắt", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    await baoLoiLuotVeApp(http, KHOA_APP, "1", new Error("y".repeat(10_000)));
    const loi = (http.mock.calls[0][0].body as { loi: string }).loi;
    expect(loi.length).toBeLessThanOrEqual(4000);
    expect(loi.startsWith("yyyy")).toBe(true);
    expect(loi).toMatch(/cắt bớt — xem đủ trong execution n8n/);
  });

  it("lỗi không phải Error (chuỗi ném trần) ⇒ vẫn gửi được câu", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    await baoLoiLuotVeApp(http, KHOA_APP, "1", "hỏng trần");
    expect((http.mock.calls[0][0].body as { loi: string }).loi).toBe("hỏng trần");
  });

  it("thiếu n8nAppUrl / n8nIngestSecret ⇒ không gọi gì, trả false", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    expect(await baoLoiLuotVeApp(http, { n8nAppUrl: "https://app.test" }, "1", new Error("x"))).toBe(false);
    expect(await baoLoiLuotVeApp(http, {}, "1", new Error("x"))).toBe(false);
    expect(http).not.toHaveBeenCalled();
  });

  it("app không nhận (mạng/503/400) ⇒ nuốt lỗi gửi, trả false — lỗi gốc của lượt mới là thứ phải ném", async () => {
    const http = vi.fn<Http>(async () => {
      throw new Error("503 đang phục hồi");
    });
    await expect(baoLoiLuotVeApp(http, KHOA_APP, "1", new Error("x"))).resolves.toBe(false);
  });
});

/** Chạy CẢ node Code như n8n: thân là hàm async, `this.helpers.httpRequest`, `$input.all()`, `$execution`. */
async function chayNode(khoa: Record<string, string>, http: Http): Promise<unknown> {
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
  ) => (...a: unknown[]) => Promise<unknown>;
  const node = new AsyncFunction("$input", "$execution", JS);
  const $input = { all: () => Object.entries(khoa).map(([key, value]) => ({ json: { key, value } })) };
  return node.call({ helpers: { httpRequest: http } }, $input, { id: "104563", mode: "test" });
}

const KHOA_DU = {
  ...KHOA_APP,
  tiktokBusinessAppSecret: "s",
  tiktokBusinessToken: "t",
  tiktokBusinessAppId: "a",
  tiktokShopShopId: "shop",
};

/** Lời gọi tới route báo lỗi trong danh sách lời gọi http giả. */
const goiBaoLoi = (http: ReturnType<typeof vi.fn<Http>>) =>
  http.mock.calls.map(([o]) => o).filter((o) => o.url.endsWith("/api/ingest/loi-luot-n8n") && (o.body as { xong?: boolean }).xong !== true);

describe("cả node Code — mọi lỗi của lượt đi qua lối báo về app rồi ném tiếp", () => {
  it("lỗi ĐẦU lượt (thiếu khoá token trong Setting) ⇒ báo app đúng câu, execution vẫn đỏ", async () => {
    const http = vi.fn<Http>(async () => ({ ok: true }));
    const { tiktokBusinessToken: _bo, ...thieuToken } = KHOA_DU;
    await expect(chayNode(thieuToken, http)).rejects.toThrow(/THIẾU KHOÁ.*tiktokBusinessToken/);
    const bao = goiBaoLoi(http);
    expect(bao).toHaveLength(1);
    expect(bao[0].body).toMatchObject({ kind: "TIKTOK_ADS", workflow: "tiktok-business-nightly", luotId: "104563" });
    expect((bao[0].body as { loi: string }).loi).toMatch(/THIẾU KHOÁ.*tiktokBusinessToken/);
  });

  it("lỗi GIỮA lượt (TikTok từ chối token ở /bc/get/) ⇒ báo app; câu lỗi chỉ đúng ô Setting, không nói chuyện token Meta", async () => {
    const http = vi.fn<Http>(async (o) => {
      if (o.url.includes("business-api.tiktok.com")) return { code: 40105, message: "Access token is invalid" };
      return { ok: true };
    });
    await expect(chayNode(KHOA_DU, http)).rejects.toThrow(/40105/);
    const bao = goiBaoLoi(http);
    expect(bao).toHaveLength(1);
    const loi = (bao[0].body as { loi: string }).loi;
    expect(loi).toMatch(/40105 — Access token is invalid/);
    // TikTok Business token KHÔNG hết hạn theo thời gian; token nằm ở bảng Setting (không ở CONFIG của node).
    expect(loi).toMatch(/TOKEN\/QUYỀN BỊ TỪ CHỐI/);
    expect(loi).toMatch(/tiktokBusinessToken/);
    expect(loi).not.toMatch(/HẾT HẠN|Meta|CONFIG trong node/);
  });

  it("app không nhận lời báo ⇒ vẫn ném ĐÚNG lỗi gốc của lượt (không bị lỗi gửi che mất)", async () => {
    const http = vi.fn<Http>(async (o) => {
      if (o.url.endsWith("/api/ingest/loi-luot-n8n")) throw new Error("ECONNREFUSED");
      return { ok: true };
    });
    const { tiktokBusinessToken: _bo, ...thieuToken } = KHOA_DU;
    await expect(chayNode(thieuToken, http)).rejects.toThrow(/THIẾU KHOÁ/);
  });
});

describe("chú thích nhánh thiếu quyền finance — lưới, không phải code chết", () => {
  it("jsCode ghi rõ thông điệp thật CHƯA đo và cấm nới regex theo phỏng đoán; luật regex giữ nguyên", () => {
    expect(JS).toContain("const THIEU_QUYEN_FINANCE = /finance|no access to .*bc|not authorized/i;");
    expect(JS).toMatch(/THÔNG ĐIỆP THẬT của TikTok khi BC thiếu finance CHƯA TỪNG ĐO/);
    expect(JS).toMatch(/đừng nới theo phỏng đoán/);
  });
});
