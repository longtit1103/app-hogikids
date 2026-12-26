import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { setting: { findMany: vi.fn() } },
}));

import { kiemTraMeta } from "@/lib/ket-noi/kiem-tra-meta";
import { prisma } from "@/lib/prisma";
import { KEY_META_ACCESS_TOKEN } from "@/lib/tokens/luu-token-meta";

/**
 * Probe Meta của nút "Kiểm tra kết nối": khi Facebook từ chối `debug_token`, thông điệp hiện
 * NGUYÊN VĂN trên UI phải dặn lấy lại token tươi + GIỮ NGUYÊN App Secret, và không lộ token/secret.
 */

const APP_SECRET = "SECRET-APP-999";
const TOKEN = "TOKEN-TRONG-KHO-XYZ";

function seedKho() {
  vi.mocked(prisma.setting.findMany).mockResolvedValue(
    [
      ["metaAdsAppId", "111"],
      ["metaAdsAppSecret", APP_SECRET],
      [KEY_META_ACCESS_TOKEN, TOKEN],
    ].map(([key, value]) => ({ key, value, updatedAt: new Date() })) as never,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(prisma.setting.findMany).mockReset();
});

describe("kiemTraMeta", () => {
  it("Facebook từ chối debug_token → dặn lấy lại token tươi, GIỮ NGUYÊN App Secret, không lộ khoá", async () => {
    seedKho();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ json: async () => ({ error: { message: "Invalid OAuth access token", code: 190 } }) })),
    );
    const kq = await kiemTraMeta();
    expect(kq.ok).toBe(false);
    const chiTiet = kq.dong[0]?.chiTiet ?? "";
    expect(chiTiet).toContain("Facebook từ chối: Invalid OAuth access token");
    expect(chiTiet).toContain("GIỮ NGUYÊN App Secret");
    expect(chiTiet).not.toContain("kiểm tra App ID/App Secret");
    const toanBo = JSON.stringify(kq);
    expect(toanBo).not.toContain(APP_SECRET);
    expect(toanBo).not.toContain(TOKEN);
  });

  function stubDebug(data: Record<string, unknown>) {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ data }) })));
  }
  const HAN = Math.floor(Date.now() / 1000) + 40 * 86400;

  it("token còn sống nhưng thiếu cả ads_read lẫn ads_management → thêm dòng đỏ báo thiếu quyền, cả probe đỏ", async () => {
    seedKho();
    stubDebug({ is_valid: true, expires_at: HAN, data_access_expires_at: HAN, scopes: ["public_profile"] });
    const kq = await kiemTraMeta();
    expect(kq.ok).toBe(false);
    const dong = kq.dong.find((d) => d.nhan === "Quyền đọc quảng cáo");
    expect(dong).toMatchObject({ ok: false });
    expect(dong?.chiTiet).toContain("ads_read");
    expect(dong?.chiTiet).toContain("GIỮ NGUYÊN App Secret");
    const toanBo = JSON.stringify(kq);
    expect(toanBo).not.toContain(APP_SECRET);
    expect(toanBo).not.toContain(TOKEN);
  });

  it("scopes vắng → coi như thiếu ads_read (fail-closed)", async () => {
    seedKho();
    stubDebug({ is_valid: true, expires_at: HAN, data_access_expires_at: HAN });
    const kq = await kiemTraMeta();
    expect(kq.dong.find((d) => d.nhan === "Quyền đọc quảng cáo")).toMatchObject({ ok: false });
  });

  it.each([
    ["ads_read", ["public_profile", "ads_read"]],
    ["chỉ ads_management", ["public_profile", "ads_management"]],
  ])("token có %s → dòng quyền xanh, cả probe xanh", async (_ten, scopes) => {
    seedKho();
    stubDebug({ is_valid: true, expires_at: HAN, data_access_expires_at: HAN, scopes });
    const kq = await kiemTraMeta();
    expect(kq.dong.find((d) => d.nhan === "Quyền đọc quảng cáo")).toMatchObject({ ok: true });
    expect(kq.ok).toBe(true);
  });
});
