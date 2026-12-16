/**
 * Nhãn trục tiền biểu đồ ngày: bản đầy đủ (máy tính) và bản gọn (điện thoại, để hai trục không ăn vùng vẽ).
 */
import { describe, expect, it } from "vitest";

import { nhanTrucTien, nhanTrucTienGon } from "@/components/kenh/mot-kenh/dinh-dang-kenh";

describe("nhãn trục tiền", () => {
  it("bản đầy đủ giữ chữ cũ", () => {
    expect(nhanTrucTien(0)).toBe("0");
    expect(nhanTrucTien(500_000)).toBe("500 nghìn");
    expect(nhanTrucTien(12_000_000)).toBe("12,0 tr");
  });

  it("bản gọn ngắn hơn, bỏ ',0' thừa", () => {
    expect(nhanTrucTienGon(0)).toBe("0");
    expect(nhanTrucTienGon(500_000)).toBe("500k");
    expect(nhanTrucTienGon(1_500_000)).toBe("1,5tr");
    expect(nhanTrucTienGon(12_000_000)).toBe("12tr");
  });
});
