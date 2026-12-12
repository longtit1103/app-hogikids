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
});
