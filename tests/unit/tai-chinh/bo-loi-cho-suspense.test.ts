import { afterEach, describe, expect, it, vi } from "vitest";

import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("boLoiChoSuspense — promise stream cho <Suspense> không bao giờ reject", () => {
  it("thành công ⇒ trả đúng giá trị gốc, không log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(boLoiChoSuspense(Promise.resolve([1, 2]), [], "chuỗi")).resolves.toEqual([1, 2]);
    expect(log).not.toHaveBeenCalled();
  });

  it("lỗi ⇒ trả giá trị dự phòng + log kèm nhãn và lỗi gốc", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const loi = new Error("DB sập");
    await expect(boLoiChoSuspense(Promise.reject(loi), { trangThai: "LOI" }, "lịch tiền")).resolves.toEqual({
      trangThai: "LOI",
    });
    expect(log).toHaveBeenCalledWith(expect.stringContaining("lịch tiền"), loi);
    // Người gọi không nêu mục ⇒ vẫn là nhãn cũ.
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[tai-chinh\] /), loi);
  });

  it("mục khác tự khai nhãn log của mình", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const loi = new Error("DB sập");
    await expect(boLoiChoSuspense(Promise.reject(loi), null, "ngăn chi tiết", "marketing")).resolves.toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[marketing\] ngăn chi tiết/), loi);
  });
});
