/** Nhãn "Nguồn" của dòng Sổ chi phí: `refId` kỳ vay thắng cột `source`; còn lại đi theo enum `ExpenseSource`. */
import { describe, expect, it } from "vitest";

import { NHAN_NGUON, nguonHienThi } from "@/lib/expenses/nhan-nguon-chi-phi";

describe("nguonHienThi", () => {
  it("dòng lãi do duyệt kỳ vay (MANUAL + refId LOAN:) ⇒ ky-vay", () => {
    expect(nguonHienThi({ source: "MANUAL", refId: "LOAN:abc:2026-12-15" })).toBe("ky-vay");
  });

  it("refId LOAN: thắng cả nguồn khác", () => {
    expect(nguonHienThi({ source: "RECURRING", refId: "LOAN:abc:2026-12-15" })).toBe("ky-vay");
  });

  it.each([
    ["ADS_API", "ads-api"],
    ["RECURRING", "dinh-ky"],
    ["IMPORT", "import"],
    ["MANUAL", "nhap-tay"],
  ] as const)("%s ⇒ %s", (source, mong) => {
    expect(nguonHienThi({ source, refId: null })).toBe(mong);
  });

  it("refId khác (phiếu nhập Pancake) không bị nhầm thành kỳ vay", () => {
    expect(nguonHienThi({ source: "MANUAL", refId: "PANCAKE_PURCHASE:123" })).toBe("nhap-tay");
  });

  it("nguồn lạ ⇒ nhập tay (không ném)", () => {
    expect(nguonHienThi({ source: "KHAC", refId: null })).toBe("nhap-tay");
  });

  it("nhãn hiển thị đúng chữ bản mẫu", () => {
    expect(NHAN_NGUON).toEqual({
      "ads-api": "Ads API",
      "dinh-ky": "Định kỳ",
      "nhap-tay": "Nhập tay",
      import: "Import",
      "ky-vay": "Kỳ vay",
    });
  });
});
