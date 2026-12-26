import { describe, expect, it } from "vitest";

import nextConfig from "../../../next.config";

/**
 * `next dev` in tên + tham số của mọi server action ra terminal; form Cài đặt › Kết nối truyền giá trị
 * khoá (App Secret, API key, token) qua tham số đó nên khoá sẽ nằm nguyên văn trong log dev. Tuỳ chọn
 * `logging.serverFunctions: false` tắt việc in này. Bỏ/đổi tuỳ chọn là khôi phục đúng lỗ rò đó mà không
 * test nghiệp vụ nào đỏ.
 */
describe("next.config.ts không cho dev server in tham số server action", () => {
  it("đặt logging.serverFunctions = false", () => {
    expect(nextConfig.logging).toBeTruthy();
    expect(nextConfig.logging && nextConfig.logging.serverFunctions).toBe(false);
  });
});
