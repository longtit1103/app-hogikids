/**
 * Chú thích "chưa trừ tín dụng" của biểu đồ ngày một kênh tính theo CHÍNH chuỗi ngày đang vẽ, không theo kỳ tính.
 */
import { describe, expect, it } from "vitest";

import { tongTinDungChuoiNgay } from "@/lib/kenh/chu-thich-bieu-do-ngay";

describe("tongTinDungChuoiNgay", () => {
  it("cộng tín dụng của mọi ngày trong chuỗi vẽ (kỳ 1 ngày vẽ 7 ngày: ngày có tín dụng nằm ngoài kỳ tính vẫn tính)", () => {
    const chuoi = [0, 0, 0, 200_000, 10_000, 0, 0].map((tinDungTang) => ({ tinDungTang }));
    expect(tongTinDungChuoiNgay(chuoi)).toBe(210_000);
  });

  it("không ngày nào có tín dụng ⇒ 0 (không chú thích); chuỗi rỗng ⇒ 0", () => {
    expect(tongTinDungChuoiNgay([{ tinDungTang: 0 }, { tinDungTang: 0 }])).toBe(0);
    expect(tongTinDungChuoiNgay([])).toBe(0);
  });
});
