import { afterEach, describe, expect, it, vi } from "vitest";

import {
  coQuyenDocQuangCao,
  doiTokenMetaDaiHan,
  hoiThongTinTokenMeta,
  lyDoKhongLuuTokenMeta,
  THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO,
  THONG_BAO_TOKEN_META_HET_HIEU_LUC,
} from "@/lib/tokens/meta-doi-token-dai-han";

/**
 * Luồng đổi token Meta trên web (port từ scripts/meta-ads-lay-token.ts): exchange → debug_token.
 * Bất biến kèm theo: message lỗi ném ra hiện NGUYÊN VĂN trên UI ⇒ không được chứa token/secret.
 */

const ARGS = { tokenTuoi: "TOKEN-TUOI-XYZ", appId: "111", appSecret: "SECRET-APP-999" };

function stubFetch(impl: (url: string) => unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL) => ({ json: async () => impl(String(url)) })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("doiTokenMetaDaiHan", () => {
  it("đổi thành công: trả token dài hạn + hạn thật từ debug_token", async () => {
    const hetHan = Math.floor(Date.now() / 1000) + 60 * 86400;
    const dataHan = Math.floor(Date.now() / 1000) + 90 * 86400;
    stubFetch((url) =>
      url.includes("/oauth/access_token")
        ? { access_token: "TOKEN-DAI-HAN-MOI" }
        : { data: { expires_at: hetHan, data_access_expires_at: dataHan, is_valid: true, scopes: ["ads_read"] } },
    );

    const r = await doiTokenMetaDaiHan(ARGS);
    expect(r).toEqual({
      tokenMoi: "TOKEN-DAI-HAN-MOI",
      hetHanEpoch: hetHan,
      dataAccessHetHanEpoch: dataHan,
      conSong: true,
      quyen: ["ads_read"],
    });
  });

  it("gửi đúng token tươi + app id/secret vào bước exchange", async () => {
    stubFetch((url) =>
      url.includes("/oauth/access_token")
        ? { access_token: "T" }
        : { data: { is_valid: true } },
    );
    await doiTokenMetaDaiHan(ARGS);
    const goiDau = vi.mocked(fetch).mock.calls[0]?.[0];
    expect(String(goiDau)).toContain(`fb_exchange_token=${ARGS.tokenTuoi}`);
    expect(String(goiDau)).toContain(`client_id=${ARGS.appId}`);
  });

  it("Meta từ chối → lỗi nêu nguyên nhân của Meta, KHÔNG chứa token/secret", async () => {
    stubFetch(() => ({ error: { message: "Invalid OAuth access token", code: 190 } }));
    const loi = await doiTokenMetaDaiHan(ARGS).catch((e: Error) => e);
    expect(loi).toBeInstanceOf(Error);
    const msg = (loi as Error).message;
    expect(msg).toContain("Facebook từ chối");
    // Hướng dẫn: lấy lại token tươi, GIỮ NGUYÊN App Secret — không dặn kiểm tra/đổi App Secret.
    expect(msg).toContain("GIỮ NGUYÊN App Secret");
    expect(msg).not.toContain("Kiểm tra lại App ID/App Secret");
    expect(msg).not.toContain(ARGS.tokenTuoi);
    expect(msg).not.toContain(ARGS.appSecret);
  });

  it("mạng đứt ở bước exchange → lỗi dễ hiểu, không lộ gì", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error(`boom ${ARGS.tokenTuoi}`))));
    const loi = await doiTokenMetaDaiHan(ARGS).catch((e: Error) => e);
    expect((loi as Error).message).toContain("Không gọi được Facebook");
    expect((loi as Error).message).not.toContain(ARGS.tokenTuoi);
  });

  it("debug_token đứt sau khi đổi → báo token CHƯA được lưu (phải thử lại)", async () => {
    let lanGoi = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        lanGoi += 1;
        if (lanGoi === 1) return { json: async () => ({ access_token: "T2" }) };
        throw new Error("timeout");
      }),
    );
    const loi = await doiTokenMetaDaiHan(ARGS).catch((e: Error) => e);
    expect((loi as Error).message).toContain("chưa được lưu");
  });
});

describe("quyền của token mới (scopes từ debug_token)", () => {
  function debugVoiScopes(scopes: unknown) {
    stubFetch((url) =>
      url.includes("/oauth/access_token") ? { access_token: "T" } : { data: { is_valid: true, scopes } },
    );
  }

  it("scopes là mảng chuỗi ⇒ trả nguyên", async () => {
    debugVoiScopes(["public_profile", "ads_read"]);
    expect((await doiTokenMetaDaiHan(ARGS)).quyen).toEqual(["public_profile", "ads_read"]);
  });

  it.each([
    ["vắng", undefined],
    ["null", null],
    ["chuỗi thay vì mảng", "ads_read"],
    ["đối tượng", { ads_read: true }],
  ])("scopes %s ⇒ quyen rỗng (fail-closed)", async (_ten, scopes) => {
    debugVoiScopes(scopes);
    expect((await doiTokenMetaDaiHan(ARGS)).quyen).toEqual([]);
  });

  it("phần tử không phải chuỗi bị loại", async () => {
    debugVoiScopes(["ads_read", 42, null]);
    expect((await doiTokenMetaDaiHan(ARGS)).quyen).toEqual(["ads_read"]);
  });
});

describe("coQuyenDocQuangCao", () => {
  it("có ads_read HOẶC ads_management ⇒ true (Meta cho đọc Insights với một trong hai)", () => {
    expect(coQuyenDocQuangCao(["ads_read"])).toBe(true);
    expect(coQuyenDocQuangCao(["public_profile", "ads_read", "business_management"])).toBe(true);
    expect(coQuyenDocQuangCao(["ads_management"])).toBe(true);
    expect(coQuyenDocQuangCao(["public_profile", "ads_management"])).toBe(true);
  });

  it("thiếu cả hai / rỗng / không phải mảng ⇒ false (fail-closed)", () => {
    expect(coQuyenDocQuangCao(["public_profile", "business_management", "pages_read_engagement"])).toBe(false);
    expect(coQuyenDocQuangCao([])).toBe(false);
    expect(coQuyenDocQuangCao(undefined)).toBe(false);
    expect(coQuyenDocQuangCao(null)).toBe(false);
    expect(coQuyenDocQuangCao("ads_read")).toBe(false);
    expect(coQuyenDocQuangCao("ads_management")).toBe(false);
    expect(coQuyenDocQuangCao({ ads_read: true })).toBe(false);
  });

  it("không so khớp một phần / sai hoa thường / phần tử không phải chuỗi", () => {
    expect(coQuyenDocQuangCao(["ads_read_x", "x_ads_management", "ADS_READ", " ads_read"])).toBe(false);
    expect(coQuyenDocQuangCao([42, null, { ads_read: true }])).toBe(false);
  });

  it("thông báo thiếu quyền dặn tick ads_read, tạo lại token, giữ token cũ + App Secret", () => {
    expect(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO).toContain("tick quyền ads_read");
    expect(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO).toContain("Token mới chưa có quyền đọc quảng cáo");
    expect(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO).toContain("token cũ vẫn giữ nguyên");
    expect(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO).toContain("GIỮ NGUYÊN App Secret");
  });
});

describe("lyDoKhongLuuTokenMeta — cổng chung trước mọi lần ghi token Meta mới", () => {
  it("còn sống + có quyền đọc quảng cáo ⇒ null (cho lưu)", () => {
    expect(lyDoKhongLuuTokenMeta({ conSong: true, quyen: ["ads_read"] })).toBeNull();
    expect(lyDoKhongLuuTokenMeta({ conSong: true, quyen: ["ads_management"] })).toBeNull();
  });

  it("token chết ⇒ chặn bằng thông báo hết hiệu lực, KỂ CẢ khi có quyền", () => {
    expect(lyDoKhongLuuTokenMeta({ conSong: false, quyen: ["ads_read"] })).toBe(THONG_BAO_TOKEN_META_HET_HIEU_LUC);
  });

  it("còn sống nhưng không đọc được quảng cáo ⇒ chặn bằng thông báo thiếu quyền", () => {
    expect(lyDoKhongLuuTokenMeta({ conSong: true, quyen: ["public_profile"] })).toBe(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO);
    expect(lyDoKhongLuuTokenMeta({ conSong: true, quyen: undefined })).toBe(THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO);
  });

  it("conSong không phải đúng boolean true ⇒ coi như chết (fail-closed)", () => {
    expect(lyDoKhongLuuTokenMeta({ conSong: "true" as never, quyen: ["ads_read"] })).toBe(THONG_BAO_TOKEN_META_HET_HIEU_LUC);
  });
});

describe("hoiThongTinTokenMeta", () => {
  const A = { token: "TOKEN-KIEM-ABC", appId: "111", appSecret: "SECRET-APP-999" };

  it("Graph trả error (vd token không thuộc app) ⇒ conSong=false, quyen=[] (fail-closed)", async () => {
    stubFetch(() => ({ error: { message: "Invalid OAuth access token", code: 190 } }));
    expect(await hoiThongTinTokenMeta(A)).toEqual({ hetHanEpoch: 0, dataAccessHetHanEpoch: 0, conSong: false, quyen: [] });
  });

  it("mạng đứt ⇒ ném lỗi KHÔNG chứa token/secret", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error(`boom ${A.token} ${A.appSecret}`); }));
    const loi = await hoiThongTinTokenMeta(A).catch((e: Error) => e);
    expect(loi).toBeInstanceOf(Error);
    expect((loi as Error).message).not.toContain(A.token);
    expect((loi as Error).message).not.toContain(A.appSecret);
  });
});
