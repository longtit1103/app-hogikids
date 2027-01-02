import { describe, expect, it } from "vitest";

import type { CashFlow } from "@/lib/reports/cash-flow";
import { dongTienKhongLaiTietKiem } from "@/lib/reports/cash-flow-theo-quyen";

/**
 * Người thiếu quyền xem Sổ quỹ không được thấy lãi tiết kiệm (lãi lộ số gốc đang gửi). Bản rút gọn phải bỏ lãi khỏi
 * CẢ dòng tách lẫn số chênh lệch — chỉ xoá dòng tách là số chênh lệch vẫn lộ lãi qua phép trừ.
 */
const LAI = 1_234_567;
const FLOW: CashFlow = {
  expectedIn: 50_000_000,
  pendingIn: 0,
  pendingCount: 0,
  cashOut: 20_000_000,
  otherIn: 3_000_000,
  otherOut: 1_000_000,
  otherByKind: [],
  thuNhapTaiChinh: LAI,
  napAdsTuViShopee: 700_000,
  balance: 50_000_000 + 3_000_000 + LAI - 20_000_000 - 1_000_000 - 700_000,
  outBreakdown: [],
  actualIn: { tiktok: null, shopee: null },
};

describe("dongTienKhongLaiTietKiem", () => {
  it("bỏ lãi khỏi cả dòng tách lẫn số chênh lệch, không đổi vế nào khác", () => {
    const ra = dongTienKhongLaiTietKiem(FLOW);
    expect(ra.thuNhapTaiChinh).toBe(0);
    expect(ra.balance).toBe(FLOW.expectedIn + FLOW.otherIn - FLOW.cashOut - FLOW.otherOut - FLOW.napAdsTuViShopee);
    expect({ ...ra, thuNhapTaiChinh: FLOW.thuNhapTaiChinh, balance: FLOW.balance }).toEqual(FLOW);
  });
});
