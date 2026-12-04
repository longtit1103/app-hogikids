import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Chốt phiên "không ghi nhớ" (`remember = false`): cookie PHẢI là cookie phiên trình duyệt THẬT
 * (không `Max-Age`/`Expires` — mất khi đóng trình duyệt) NHƯNG seal cũng PHẢI hết hạn phía server
 * sau 24 giờ. Trước bản vá của app, đường lấy cookie phiên thật là `cookieOptions.maxAge: undefined`,
 * mà `iron-session` 9.0.x gặp khoá đó thì ép `ttl = 0` — seal KHÔNG BAO GIỜ hết hạn phía server
 * (`getSessionConfig`). Từ `iron-session` 9.1.0 thư viện đã bỏ lệnh ép đó (seal vẫn hết hạn theo
 * `ttl`), nhưng app vẫn tự seal bằng `sealData` nên các ca dưới đây khoá HÀNH VI CỦA APP, đúng với cả
 * hai đời thư viện. Xem chi tiết cơ chế ở `src/lib/session.ts` (nhánh `remember === false` của
 * `createSession`).
 */

type MucCookie = { value: string; options?: Record<string, unknown> };

let khoCookie: Map<string, MucCookie>;

// QUAN TRỌNG: trả về store GẮN VỚI `khoCookie` hiện tại, KHÔNG tạo Map mới mỗi lượt gọi — trong
// một request thật, `cookies()` của Next trả về CÙNG MỘT cookie jar cho mọi lệnh gọi trong lượt
// đó (tạo phiên rồi đọc lại phiên vừa tạo phải thấy cùng một cookie).
function taoCookieStoreGia() {
  return {
    get: (name: string) => khoCookie.get(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      khoCookie.set(name, { value, options });
    },
  };
}

vi.mock("next/headers", () => ({
  cookies: async () => taoCookieStoreGia(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      // Mọi userId đều là một tài khoản đang hoạt động với epoch "0" — không đụng DB thật, chỉ cần
      // ổn định giữa lượt tạo phiên và lượt đọc lại.
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        email: `${where.id}@hogikids.test`,
        tenHienThi: "",
        role: "OWNER",
        quyen: [],
        isActive: true,
        mustChangePassword: false,
        sessionEpoch: "0",
      })),
    },
  },
}));

import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { createSession } from "@/lib/session";

/** `id` người dùng của phiên đang hiệu lực (qua đúng đường đọc của ba cổng), hoặc null. */
const idPhien = async (): Promise<string | null> => (await docNguoiDungPhien())?.id ?? null;

describe("createSession(remember=false) — cookie phiên thật + hết hạn phía server sau 24h", () => {
  beforeEach(() => {
    // `.env` thật đã nạp SESSION_SECRET (>= 32 ký tự) trong tests/setup.ts.
    khoCookie = new Map();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-24T00:00:00+07:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Set-Cookie KHÔNG mang Max-Age/Expires (cookie phiên trình duyệt thật)", async () => {
    await createSession("chu-shop", false, "0");

    expect(khoCookie.size).toBe(1);
    const [, muc] = [...khoCookie.entries()][0];
    expect(muc.options).toBeDefined();
    expect(muc.options).not.toHaveProperty("maxAge");
    expect(muc.options).not.toHaveProperty("expires");
  });

  it("còn trong 24h → vẫn đăng nhập được", async () => {
    await createSession("chu-shop", false, "0");

    vi.setSystemTime(new Date("2026-09-24T23:59:00+07:00")); // +23h59
    expect(await idPhien()).toBe("chu-shop");
  });

  it("quá 24h → seal bị server TỪ CHỐI dù cookie không có Max-Age để tự xoá", async () => {
    await createSession("chu-shop", false, "0");

    // `iron-webcrypto` cho phép lệch đồng hồ (`timestampSkewSec`, mặc định 60s) — vượt QUÁ mốc đó
    // mới chắc chắn bị coi là hết hạn, xem `node_modules/iron-webcrypto/dist/index.js` (`unseal`).
    vi.setSystemTime(new Date("2026-09-25T00:02:00+07:00")); // +24h2p, vượt hẳn dung sai 60s
    expect(await idPhien()).toBeNull();
  });

  it("remember=true (đối chứng): vẫn còn Max-Age (cookie 30 ngày) như trước", async () => {
    await createSession("chu-shop", true, "0");

    const [, muc] = [...khoCookie.entries()][0];
    expect(muc.options).toHaveProperty("maxAge");
    expect(typeof muc.options?.maxAge).toBe("number");
  });
});
