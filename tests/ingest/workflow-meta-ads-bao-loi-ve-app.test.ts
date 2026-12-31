import { describe, expect, it } from "vitest";

import { chayNodeMeta, hanToken, KHOA_META, TOKEN_GIA, type TraLoi } from "../helpers/chay-node-meta-ads";

/**
 * `meta-ads-nightly` báo lượt HỎNG về app (`POST /api/ingest/loi-luot-n8n`, kind META_ADS) rồi NÉM TIẾP. Trước đây lượt
 * hỏng chỉ để lại execution đỏ trong n8n: app im, chi phí thiếu, lãi trông đẹp hơn thật.
 *
 * Chạy thật cả node, `http` giả trả lỗi đúng dạng n8n 2.14.2 đưa cho Code node (`tests/helpers/chay-node-meta-ads.ts`).
 */
const loiMeta = (status: number, code: number, them: object = {}): TraLoi => ({
  status,
  than: { error: { message: `(#${code}) cau cua Meta`, type: "OAuthException", code, fbtrace_id: "A1", ...them } },
});
const dong = (id: string, ngay: string, spend: string) => ({
  spend,
  campaign_id: id,
  campaign_name: `Chien dich ${id}`,
  account_currency: "VND",
  date_start: ngay,
  date_stop: ngay,
});
const TRANG: TraLoi = { status: 200, than: { data: [dong("C1", "2026-10-28", "80255"), dong("C2", "2026-10-29", "150000")] } };
const TRANG_CON_TIEP: TraLoi = {
  status: 200,
  than: { data: [dong("C0", "2026-10-27", "1000")], paging: { next: "https://x", cursors: { after: "Mj" } } },
};
/** Câu nói "token chết / phải thay token" — chỉ được xuất hiện khi token hỏng thật. */
const NOI_TOKEN_CHET = /TOKEN META (ĐÃ|CHẾT|KHÔNG)|token.{0,20}(đã chết|hết hạn)|thay token/i;

describe("mọi lỗi của lượt ⇒ báo app MỘT lần, rồi ném đúng lỗi đó", () => {
  it("thiếu khoá trong Setting ⇒ kind META_ADS + tên workflow + mã lượt, bearer INGEST_SECRET", async () => {
    const { metaAdsAccountId: _bo, ...thieu } = KHOA_META;
    const kq = await chayNodeMeta({ khoa: thieu });
    expect(kq.cauNem).toMatch(/THIẾU KHOÁ.*metaAdsAccountId/);
    expect(kq.bao).toHaveLength(1);
    expect(kq.bao[0]).toMatchObject({
      method: "POST",
      url: "https://app.test/api/ingest/loi-luot-n8n",
      headers: { Authorization: `Bearer ${KHOA_META.n8nIngestSecret}` },
      json: true,
    });
    expect(kq.bao[0].body).toEqual({
      kind: "META_ADS",
      workflow: "meta-ads-nightly",
      luotId: "200123",
      loi: kq.cauNem,
    });
  });

  it("execution không có id ⇒ KHÔNG gửi khoá luotId", async () => {
    const kq = await chayNodeMeta({ khoToken: () => ({ status: 200, than: {} }), luotId: null });
    expect(kq.bao).toHaveLength(1);
    expect(kq.bao[0].body).not.toHaveProperty("luotId");
  });

  it.each([
    ["không đọc được kho token", () => ({ status: 503, than: {} }) as TraLoi, /KHÔNG ĐỌC ĐƯỢC KHO TOKEN/],
    ["kho token rỗng", () => ({ status: 200, than: { accessToken: "" } }) as TraLoi, /KHO TOKEN META CỦA APP RỖNG/],
    ["token hết hạn", () => hanToken(0), /TOKEN META ĐÃ HẾT HẠN/],
    ["quyền đọc dữ liệu hết hạn", () => hanToken(40, 0), /QUYỀN ĐỌC DỮ LIỆU META ĐÃ HẾT HẠN/],
  ])("%s", async (_ten, khoToken, cau) => {
    const kq = await chayNodeMeta({ khoToken });
    expect(kq.cauNem).toMatch(cau);
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.cauNem).toMatch(/CHƯA vào sổ/);
    expect(kq.insights).toEqual([]);
  });

  it("app không nhận dòng chi phí ⇒ báo, câu nói chi phí chưa vào đủ", async () => {
    const kq = await chayNodeMeta({ insights: () => TRANG, ads: () => ({ status: 503, than: {} }) });
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.cauNem).toMatch(/APP KHÔNG NHẬN CHI PHÍ/);
    expect(kq.cauNem).toMatch(/503/);
  });

  it("thiếu chính địa chỉ app ⇒ không báo được, vẫn ném đúng lỗi", async () => {
    const { n8nAppUrl: _bo, ...thieu } = KHOA_META;
    const kq = await chayNodeMeta({ khoa: thieu });
    expect(kq.cauNem).toMatch(/THIẾU KHOÁ.*n8nAppUrl/);
    expect(kq.bao).toEqual([]);
  });

  it.each<[string, () => TraLoi]>([
    ["app bản cũ (400)", () => ({ status: 400, than: { ok: false } })],
    ["app sập", () => ({ loiMang: "connect ECONNREFUSED 127.0.0.1:3000", ma: "ECONNREFUSED" })],
  ])("app từ chối lời báo — %s ⇒ vẫn ném đúng lỗi gốc", async (_ten, baoLoi) => {
    const kq = await chayNodeMeta({ khoToken: () => hanToken(0), baoLoi });
    expect(kq.bao).toHaveLength(1);
    expect(kq.cauNem).toMatch(/TOKEN META ĐÃ HẾT HẠN/);
  });

  it("ô metaAdsManualDays gõ sai ⇒ câu chỉ đúng ô và nói chi phí chưa vào sổ", async () => {
    const kq = await chayNodeMeta({ khoa: { ...KHOA_META, metaAdsManualDays: "abc" } });
    expect(kq.cauNem).toMatch(/^Key metaAdsManualDays = "abc" KHÔNG hợp lệ/);
    expect(kq.cauNem).toMatch(/CHƯA vào sổ/);
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.insights).toEqual([]);
  });

  it("câu dài ⇒ lời báo cắt trong trần 4000 ký tự của app", async () => {
    const kq = await chayNodeMeta({ khoa: { ...KHOA_META, metaAdsManualDays: "9".repeat(10_000) } });
    expect(kq.bao).toHaveLength(1);
    expect(kq.cauBao[0].length).toBeLessThanOrEqual(4000);
    expect(kq.cauBao[0]).toMatch(/cắt bớt/);
  });
});

describe("Meta từ chối ⇒ câu lỗi theo MÃ, không theo type (mọi ca đều là OAuthException)", () => {
  it.each([
    [190, { error_subcode: 463 }],
    [102, {}],
  ])("mã %i ⇒ token chết: phải thay token, lượt sau không tự khỏi", async (ma, them) => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(400, ma, them) });
    expect(kq.cauNem).toMatch(/^TOKEN META CHẾT/);
    expect(kq.cauNem).toMatch(/CHƯA vào sổ/);
    expect(kq.cauNem).toMatch(/Cài đặt/);
    expect(kq.cauNem).toContain(String(ma));
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.insights).toHaveLength(1);
  });

  it.each([
    [4, 400, /GIỚI HẠN/],
    [17, 400, /GIỚI HẠN/],
    [32, 400, /GIỚI HẠN/],
    [613, 400, /GIỚI HẠN/],
    [80000, 400, /GIỚI HẠN/],
    [80014, 400, /GIỚI HẠN/],
    [4, 500, /GIỚI HẠN/],
    [10, 403, /QUYỀN/],
    [200, 403, /QUYỀN/],
    [299, 400, /QUYỀN/],
    [100, 400, /THAM SỐ HOẶC PHIÊN BẢN/],
    [2635, 400, /THAM SỐ HOẶC PHIÊN BẢN/],
    [368, 400, /META insights lỗi/],
  ])("mã %i (HTTP %i) ⇒ đúng nhóm, KHÔNG nói token chết, KHÔNG gọi lại", async (ma, status, cau) => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(status, ma, { error_subcode: 2446079 }) });
    expect(kq.cauNem).toMatch(cau);
    expect(kq.cauNem).not.toMatch(NOI_TOKEN_CHET);
    expect(kq.cauNem).toMatch(/CHƯA vào sổ/);
    expect(kq.cauNem).toContain(`mã ${ma}`);
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.insights).toHaveLength(1);
    expect(kq.ads).toEqual([]);
  });

  it.each([3191001, 33])("mã 100 kèm mã phụ %i ⇒ thiếu quyền, không phải tham số", async (phu) => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(400, 100, { error_subcode: phu }) });
    expect(kq.cauNem).toMatch(/QUYỀN/);
    expect(kq.cauNem).not.toMatch(/THAM SỐ/);
  });

  it("mã 100 kèm mã phụ 1504018 (Meta xử lý quá giờ) ⇒ nói đúng là quá giờ, không gọi lại vì vẫn là mã 100", async () => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(400, 100, { error_subcode: 1504018 }) });
    expect(kq.cauNem).toMatch(/QUÁ GIỜ/);
    expect(kq.cauNem).not.toMatch(/THAM SỐ|đã thử lại|không tự hết/);
    expect(kq.insights).toHaveLength(1);
  });

  it("giới hạn tốc độ kèm is_transient ⇒ vẫn KHÔNG gọi lại (gọi dồn bị chặn lâu hơn)", async () => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(400, 17, { is_transient: true }) });
    expect(kq.insights).toHaveLength(1);
  });

  it("HTTP 200 mà thân mang error ⇒ phân loại như thường", async () => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(200, 190) });
    expect(kq.cauNem).toMatch(/^TOKEN META CHẾT/);
  });
});

describe("câu nói về việc tự bù — đúng với cửa sổ kéo thật", () => {
  // Ngày X nằm trong các lượt X+1 … X+7: hỏng đêm đầu D thì ngày D−1 còn được kéo tới lượt 01:00 ngày D+6. Câu nói 5 ngày
  // để đếm theo ngày lịch không lố.
  it.each<[string, Parameters<typeof chayNodeMeta>[0]]>([
    ["token hết hạn", { khoToken: () => hanToken(0) }],
    ["quyền đọc hết hạn", { khoToken: () => hanToken(40, 0) }],
    ["Meta báo token chết", { insights: () => loiMeta(400, 190) }],
    ["sai tham số", { insights: () => loiMeta(400, 100) }],
  ])("lỗi không tự hết (%s) ⇒ hạn 5 ngày tính từ đêm hỏng ĐẦU TIÊN", async (_ten, c) => {
    const kq = await chayNodeMeta(c);
    expect(kq.cauNem).toMatch(/trong 5 ngày kể từ đêm hỏng đầu tiên/);
    expect(kq.cauNem).not.toMatch(/7 ngày/);
  });

  it.each<[string, Parameters<typeof chayNodeMeta>[0]]>([
    ["kho token", { khoToken: () => ({ status: 500, than: {} }) }],
    ["Meta lỗi tạm", { insights: () => loiMeta(500, 1) }],
    ["giới hạn tốc độ", { insights: () => loiMeta(400, 17) }],
    ["app không nhận chi phí", { insights: () => TRANG, ads: () => ({ status: 500, than: {} }) }],
    ["kho thô hỏng", { insights: () => TRANG, raw: () => ({ status: 500, than: {} }) }],
    ["sai tham số", { insights: () => loiMeta(400, 100) }],
  ])("đang kéo cửa sổ rộng 90 ngày mà hỏng (%s) ⇒ KHÔNG hứa tự bù, dặn giữ khoá, tăng số khi sang ngày", async (_ten, c) => {
    const kq = await chayNodeMeta({ ...c, khoa: { ...KHOA_META, metaAdsManualDays: "90" } });
    expect(kq.cauNem).toMatch(/lượt này kéo 90 ngày/i);
    expect(kq.cauNem).toMatch(/đừng xoá khoá metaAdsManualDays/);
    expect(kq.cauNem).toMatch(/mỗi ngày tăng số trong khoá lên 1/);
    expect(kq.cauNem).not.toMatch(/tự bù/);
  });

  it("khoá đang ép cửa sổ hẹp hơn 7 ngày ⇒ không hứa tự bù theo 7 ngày, dặn xoá khoá", async () => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(500, 1), khoa: { ...KHOA_META, metaAdsManualDays: "3" } });
    expect(kq.cauNem).toMatch(/chỉ kéo 3 ngày.*không tự bù\. Xoá khoá/);
    expect(kq.cauNem).not.toMatch(/thường tự bù/);
  });

  it("cửa sổ 7 ngày ⇒ lỗi ngắn nói thường tự bù", async () => {
    const kq = await chayNodeMeta({ insights: () => loiMeta(500, 1) });
    expect(kq.cauNem).toMatch(/thường tự bù/);
    expect(kq.cauNem).not.toMatch(/metaAdsManualDays/);
  });
});

describe("lỗi tạm của Meta ⇒ thử lại, lùi dần", () => {
  it.each<[string, TraLoi]>([
    ["HTTP 500 mã 1", loiMeta(500, 1)],
    ["HTTP 400 mã 2", loiMeta(400, 2)],
    ["is_transient", loiMeta(400, 9999, { is_transient: true })],
    ["HTTP 500 thân JSON không có error", { status: 500, than: { message: "x" } }],
    ["HTTP 200 mà thân bị cắt cụt", { status: 200, than: '{"data":[{"spe' }],
    ["HTTP 502 thân HTML", { status: 502, than: "<html>Bad gateway</html>" }],
    ["quá giờ", { loiMang: "timeout of 300000ms exceeded", ma: "ECONNABORTED" }],
    ["từ chối kết nối", { loiMang: "connect ECONNREFUSED 1.1.1.1:443", ma: "ECONNREFUSED" }],
  ])("%s một lần rồi thành công ⇒ không báo gì, số tiền đúng, không nhân đôi", async (_ten, hong) => {
    const kq = await chayNodeMeta({ insights: (lan) => (lan === 0 ? hong : TRANG) });
    expect(kq.loi).toBeNull();
    expect(kq.bao).toEqual([]);
    expect(kq.insights).toHaveLength(2);
    expect(kq.raw).toHaveLength(1);
    expect(kq.ads).toHaveLength(1);
    expect((kq.ads[0].body?.rows as { spendExVat: number }[]).map((r) => r.spendExVat)).toEqual([80255, 150000]);
  });

  it("hỏng ở trang 2 rồi thành công ⇒ trang 1 không bị kéo lại", async () => {
    const theoLan = [TRANG_CON_TIEP, loiMeta(500, 2), TRANG];
    const kq = await chayNodeMeta({ insights: (lan) => theoLan[lan] });
    expect(kq.loi).toBeNull();
    expect((kq.ads[0].body?.rows as { spendExVat: number }[]).map((r) => r.spendExVat)).toEqual([1000, 80255, 150000]);
    expect(kq.insights.map((g) => g.qs?.after)).toEqual([undefined, "Mj", "Mj"]);
  });

  it.each<[string, TraLoi, RegExp]>([
    ["HTTP 500 mãi", loiMeta(500, 2), /META ĐANG LỖI TẠM/],
    ["HTTP 500 thân lạ mãi", { status: 500, than: { message: "x" } }, /META ĐANG LỖI TẠM/],
    ["HTTP 200 thân HTML mãi", { status: 200, than: "<html>Sorry</html>" }, /META ĐANG LỖI TẠM/],
    ["mạng hỏng mãi", { loiMang: "getaddrinfo ENOTFOUND graph.facebook.com", ma: "ENOTFOUND" }, /KHÔNG GỌI ĐƯỢC META/],
  ])("%s ⇒ gọi 4 lần, chờ 3s 8s 20s, báo đúng MỘT lần, không ghi gì", async (_ten, hong, cau) => {
    const kq = await chayNodeMeta({ insights: () => hong });
    expect(kq.insights).toHaveLength(4);
    expect(kq.choMs).toEqual([3000, 8000, 20000]);
    expect(kq.cauNem).toMatch(cau);
    expect(kq.cauNem).toMatch(/CHƯA vào sổ/);
    expect(kq.cauNem).not.toMatch(NOI_TOKEN_CHET);
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.ads).toEqual([]);
  });
});

describe("chuỗi vào kho thô và giờ chờ", () => {
  it("payload là NGUYÊN VĂN thân Meta trả, kể cả chỗ mà parse rồi dựng lại sẽ đổi", async () => {
    const nguyenVan =
      '{"data":[{"spend":"5","campaign_id":"C1","campaign_name":"T\\u1ebft \\/ Áo","account_currency":"VND",' +
      '"date_start":"2026-10-28", "so":12345678901234567890,"n":1.0}],\r\n  "paging":{} }\n';
    const kq = await chayNodeMeta({ insights: () => ({ status: 200, than: nguyenVan }) });
    expect(kq.loi).toBeNull();
    expect(kq.raw[0].body?.payload).toBe(nguyenVan);
  });

  it("lời gọi Meta có hạn chờ riêng ⇒ Meta treo thì lượt vẫn kịp báo trước trần 3600s của runner", async () => {
    const kq = await chayNodeMeta({ insights: () => TRANG });
    expect(kq.insights[0].timeout).toBe(120_000);
  });
});

describe("dữ liệu đã ghi đủ mà lượt vẫn đỏ", () => {
  it("token còn dưới 7 ngày ⇒ n8n đỏ như cũ, app KHÔNG nhận lời báo", async () => {
    const kq = await chayNodeMeta({ khoToken: () => hanToken(6), insights: () => TRANG });
    expect(kq.cauNem).toMatch(/TOKEN META CÒN 6 NGÀY/);
    expect(kq.ads).toHaveLength(1);
    expect(kq.bao).toEqual([]);
  });

  it("kho thô hỏng một trang ⇒ chi phí vẫn ghi đủ, câu báo nói ĐÃ vào sổ, chỉ thiếu bản gốc", async () => {
    const kq = await chayNodeMeta({
      insights: (lan) => (lan === 0 ? TRANG_CON_TIEP : TRANG),
      raw: (lan) => (lan === 0 ? { status: 500, than: {} } : { status: 200, than: { stats: { landed: 1 } } }),
    });
    expect(kq.ads).toHaveLength(1);
    expect(kq.ads[0].body?.rows).toHaveLength(3);
    expect(kq.raw).toHaveLength(2);
    expect(kq.cauBao).toEqual([kq.cauNem]);
    expect(kq.cauNem).toMatch(/ĐÃ vào sổ đủ/);
    expect(kq.cauNem).toMatch(/1\/2 trang/);
    expect(kq.cauNem).not.toMatch(/CHƯA vào sổ/);
  });

  it("kho thô hỏng ở kỳ không có chi tiêu ⇒ nói không có chi tiêu, không nói đã ghi 0 dòng", async () => {
    const kq = await chayNodeMeta({ raw: () => ({ status: 500, than: {} }) });
    expect(kq.cauNem).toMatch(/không có chi tiêu/);
    expect(kq.cauNem).not.toMatch(/0 dòng|CHƯA vào sổ/);
    expect(kq.cauBao).toEqual([kq.cauNem]);
  });

  it("vừa hỏng kho thô vừa sắp hết token ⇒ n8n thấy cả hai, app chỉ nhận phần kho thô", async () => {
    const kq = await chayNodeMeta({
      khoToken: () => hanToken(6),
      insights: () => TRANG,
      raw: () => ({ status: 500, than: {} }),
    });
    expect(kq.cauNem).toMatch(/ĐÃ vào sổ đủ/);
    expect(kq.cauNem).toMatch(/TOKEN META CÒN 6 NGÀY/);
    expect(kq.cauBao).toHaveLength(1);
    expect(kq.cauBao[0]).toMatch(/ĐÃ vào sổ đủ/);
    expect(kq.cauBao[0]).not.toMatch(/TOKEN META CÒN/);
  });

  it("lượt tốt ⇒ không báo lỗi, báo XONG đúng một lần", async () => {
    const kq = await chayNodeMeta({ insights: () => TRANG });
    expect(kq.loi).toBeNull();
    expect(kq.bao).toEqual([]);
    expect(kq.choMs).toEqual([]);
    expect(kq.xong.map((g) => g.body)).toEqual([{ kind: "META_ADS", workflow: "meta-ads-nightly", luotId: "200123", xong: true, phuNgay: 7 }]);
  });

  it("lượt chạy tay kéo ÍT ngày hơn lượt đêm ⇒ không báo xong; lượt hỏng ⇒ không báo xong", async () => {
    const ngan = await chayNodeMeta({ khoa: { ...KHOA_META, metaAdsManualDays: "3" }, insights: () => TRANG });
    expect(ngan.loi).toBeNull();
    expect(ngan.xong).toEqual([]);
    const hong = await chayNodeMeta({ khoToken: () => ({ status: 503, than: {} }) });
    expect(hong.bao).toHaveLength(1);
    expect(hong.xong).toEqual([]);
  });
});

describe("che khoá — token và hai khoá không lọt ra lời báo, câu ném, stack hay nhật ký", () => {
  const BI_MAT = [
    TOKEN_GIA,
    KHOA_META.n8nIngestSecret,
    encodeURIComponent(KHOA_META.n8nIngestSecret),
    KHOA_META.n8nTokenVaultSecret,
  ];
  const cauChep =
    `Malformed access token ${TOKEN_GIA} url https://x/?a=1&access_token=KHAC-HAN-TOKEN-KIA&b=2 ` +
    `${KHOA_META.n8nIngestSecret} ${encodeURIComponent(KHOA_META.n8nIngestSecret)} ${KHOA_META.n8nTokenVaultSecret}`;

  function khongLo(kq: Awaited<ReturnType<typeof chayNodeMeta>>) {
    const noi = [kq.cauNem, kq.stackNem, JSON.stringify(kq.bao.map((g) => g.body)), ...kq.nhatKy, JSON.stringify(kq.loi)];
    for (const s of [...BI_MAT, "KHAC-HAN-TOKEN-KIA"]) for (const n of noi) expect(n).not.toContain(s);
  }

  it.each<[string, TraLoi]>([
    ["câu lỗi Meta", loiMeta(400, 190, { message: cauChep })],
    ["câu lỗi mạng", { loiMang: cauChep, ma: "ECONNRESET" }],
  ])("%s chép lại token ⇒ bị che", async (_ten, hong) => {
    const kq = await chayNodeMeta({ insights: () => hong });
    expect(kq.bao).toHaveLength(1);
    expect(kq.cauBao[0]).toContain("***");
    khongLo(kq);
  });

  it("token không mang tiền tố EA của Meta ⇒ vẫn bị che nguyên văn", async () => {
    const tokenLa = "token-kieu-khac-1234567890";
    const kq = await chayNodeMeta({
      khoToken: () => ({ status: 200, than: { accessToken: tokenLa } }),
      insights: () => loiMeta(400, 190, { message: `Malformed access token ${tokenLa}` }),
    });
    expect(kq.cauBao[0]).toContain("***");
    expect(kq.cauBao[0] + kq.cauNem + kq.stackNem + kq.nhatKy.join()).not.toContain(tokenLa);
  });

  it("câu Meta dài, token nằm vắt qua chỗ cắt ⇒ không lọt nửa token", async () => {
    for (const dem of [200, 250, 280, 290, 299, 300]) {
      const kq = await chayNodeMeta({ insights: () => loiMeta(400, 190, { message: "x".repeat(dem) + " " + TOKEN_GIA }) });
      expect(kq.cauBao[0]).not.toContain(TOKEN_GIA.slice(0, 8));
      expect(kq.cauNem).not.toContain(TOKEN_GIA.slice(0, 8));
    }
  });

  it.each<[string, Parameters<typeof chayNodeMeta>[0]]>([
    ["kho token", { khoToken: () => ({ loiMang: cauChep, ma: "ECONNRESET" }) }],
    ["kho thô", { insights: () => TRANG, raw: () => ({ loiMang: cauChep, ma: "ECONNRESET" }) }],
    ["ghi chi phí", { insights: () => TRANG, ads: () => ({ loiMang: cauChep, ma: "ECONNRESET" }) }],
    ["lời báo", { khoToken: () => hanToken(0), baoLoi: () => ({ loiMang: cauChep, ma: "ECONNRESET" }) }],
  ])("lỗi khi gọi app (%s) chép khoá ⇒ bị che", async (_ten, c) => {
    const kq = await chayNodeMeta(c);
    expect(kq.loi).not.toBeNull();
    khongLo(kq);
  });
});
