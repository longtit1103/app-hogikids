import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PnlBreakdown } from "@/lib/reports/pnl";

/**
 * Chuỗi Lãi/Lỗ theo tháng thêm hai trường cho biểu đồ 12 tháng: `doanhThu` = mẫu số % (`pnlPercentBase`) và
 * `chiPhiVanHanh` = giá trị dòng "Chi phí vận hành" của bảng (`giaTriDongOpex`) — cùng số bảng Lãi/Lỗ hiện.
 * Bộ số: tháng 12/2026 của bản mẫu (doanh thu 166.250.000, chi phí vận hành 54.730.000, lợi nhuận ròng 19.190.000).
 */
const calcPnl = vi.hoisted(() => vi.fn());
vi.mock("@/lib/reports/pnl", () => ({ calcPnl }));

import { computeMonthlyTrend } from "@/lib/reports/monthly-trend";
import { buildPnlLineItems, giaTriDongOpex } from "@/lib/reports/pnl-line-items";

const THANG_12: PnlBreakdown = {
  revenue: 169_800_000, // giá niêm yết 182,4tr − giảm giá sản phẩm 12,6tr
  platformFee: 27_430_000,
  returnedOrderFee: 850_000,
  voucher: 3_550_000,
  netRevenue: 138_820_000,
  cogs: 64_900_000,
  grossProfit: 73_920_000,
  ads: 31_400_000,
  adsBySource: { META: 12_900_000, TIKTOK_ADS: 18_500_000 },
  adsTinDungTang: 1_300_000,
  shipping: 4_200_000,
  packaging: 2_650_000,
  returnBom: 1_180_000,
  fixed: 12_000_000,
  financialIncome: 0,
  interest: 650_000,
  other: 1_800_000,
  otherCategoryIds: [],
  netProfit: 19_190_000,
  orderCount: 120,
  returnBomOrderCount: 6,
  skuMissingCount: 0,
  skuUnknownLineCount: 0,
} as PnlBreakdown;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T09:00:00+07:00"));
  calcPnl.mockReset();
  calcPnl.mockResolvedValue(THANG_12);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("giaTriDongOpex", () => {
  it("= giá trị dòng 'opex' của bảng Lãi/Lỗ = lãi gộp + thu nhập tài chính − lợi nhuận ròng", () => {
    expect(giaTriDongOpex(THANG_12)).toBe(54_730_000);
    const dongOpex = buildPnlLineItems(THANG_12).find((d) => d.id === "opex");
    expect(dongOpex?.value).toBe(giaTriDongOpex(THANG_12));
    // Có thu nhập tài chính: dòng nhóm phải cộng lại khoản đó (không thì hụt đúng số lãi).
    const coLai = { ...THANG_12, financialIncome: 98_000, netProfit: 19_288_000 };
    expect(giaTriDongOpex(coLai)).toBe(54_730_000);
  });
});

describe("computeMonthlyTrend — doanhThu, chiPhiVanHanh", () => {
  it("nhánh có quyền giá vốn: tháng 12 mang đủ ba số của bản mẫu", async () => {
    const kq = await computeMonthlyTrend(6, { coQuyenGiaVon: true });
    expect(kq.coQuyenGiaVon).toBe(true);
    if (!kq.coQuyenGiaVon) return;
    expect(kq.rows).toHaveLength(6);
    const t12 = kq.rows[5];
    expect(t12.month).toBe("2026-12");
    expect(t12.doanhThu).toBe(166_250_000);
    expect(t12.chiPhiVanHanh).toBe(54_730_000);
    expect(t12.netProfit).toBe(19_190_000);
  });

  it("nhánh che giá vốn: KHÔNG có hai trường mới (kiểu lẫn runtime)", async () => {
    const kq = await computeMonthlyTrend(12, { coQuyenGiaVon: false });
    expect(kq.coQuyenGiaVon).toBe(false);
    for (const r of kq.rows) {
      expect(r).not.toHaveProperty("doanhThu");
      expect(r).not.toHaveProperty("chiPhiVanHanh");
      expect(r).not.toHaveProperty("netProfit");
    }
  });
});
