import { endOfMonth, startOfMonth } from "date-fns";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { calcPnl } from "@/lib/reports/pnl";
import { giaTriDongOpex } from "@/lib/reports/pnl-line-items";
import { pnlPercentBase } from "@/lib/reports/pnl-percent-base";
import { docChuoiLaiLo, docLaiLoTongQuan } from "@/lib/tai-chinh/doc-lai-lo-tong-quan";
import { kySoSanh } from "@/lib/trang-chu/so-sanh-ky";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Số Lãi/Lỗ của trang Tài chính mới KHÔNG đổi: điểm tháng 12 của chuỗi (biểu đồ / sparkline) = `calcPnl` TRỌN tháng
 * 12 — GỒM khoản mặt bằng 25/12 đã ghi trước (hôm nay 15/12), y tab Lãi/Lỗ cũ, Excel, Báo cáo › Xu hướng. Thẻ Lợi
 * nhuận ròng Tổng quan = đúng điểm đó; kỳ so = `kySoSanh` (cùng kỳ 1–15/11). DB test thật, chỉ giả `Date`.
 */
const vn = (iso: string) => new Date(`${iso}+07:00`);
const NOW = vn("2026-12-15T09:00:00");

async function don(id: string, ngay: string, itemsTotal: number): Promise<void> {
  await prisma.order.create({
    data: {
      pancakeId: id,
      code: id,
      channelId: "shopee",
      status: "COMPLETED",
      orderedAt: vn(`${ngay}T10:00:00`),
      syncedAt: vn(`${ngay}T10:00:00`),
      itemsTotal,
      discount: 0,
      platformFeeEst: Math.round(itemsTotal / 10),
    },
  });
}

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await don("TC-10", "2026-10-12", 30_000_000);
  await don("TC-11A", "2026-11-05", 40_000_000);
  await don("TC-11B", "2026-11-25", 20_000_000);
  await don("TC-12", "2026-12-03", 50_000_000);
  await prisma.expense.createMany({
    data: [
      { date: vn("2026-10-20T00:00:00"), categoryId: "ads", amount: 2_000_000, description: "Ads T10" },
      { date: vn("2026-11-10T00:00:00"), categoryId: "ads", amount: 3_000_000, description: "Ads T11" },
      { date: vn("2026-11-20T00:00:00"), categoryId: "shipping", amount: 1_000_000, description: "Ship T11 sau ngày 15" },
      { date: vn("2026-12-04T00:00:00"), categoryId: "ads", amount: 4_000_000, description: "Ads T12" },
      // Ghi TRƯỚC cho ngày chưa tới — trọn tháng phải gồm.
      { date: vn("2026-12-25T00:00:00"), categoryId: "fixed", amount: 12_000_000, description: "Mặt bằng tháng 12" },
    ],
  });
  await prisma.thuNhap.create({
    data: { date: vn("2026-11-15T12:00:00"), kind: "LAI_TIET_KIEM", amount: 98_000, description: "Lãi sổ VCB" },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const THANG_12 = { from: startOfMonth(vn("2026-12-01T00:00:00")), to: endOfMonth(vn("2026-12-01T00:00:00")) };

describe("chuỗi Lãi/Lỗ khớp calcPnl", () => {
  it("điểm tháng 12 = calcPnl TRỌN tháng 12 (gồm mặt bằng 25/12 ghi trước)", async () => {
    const chuoi = await docChuoiLaiLo(6);
    expect(chuoi.map((d) => d.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    const t12 = chuoi[5];
    const b12 = await calcPnl(THANG_12);
    expect(b12.fixed).toBe(12_000_000);
    // 50tr − phí sàn 5tr − ads 4tr − mặt bằng 12tr (giá vốn 0: đơn không dòng hàng).
    expect(b12.netProfit).toBe(29_000_000);
    expect(t12.netProfit).toBe(b12.netProfit);
    expect(t12.doanhThu).toBe(pnlPercentBase(b12));
    expect(t12.chiPhiVanHanh).toBe(giaTriDongOpex(b12));
    expect(t12.chiPhiVanHanh).toBe(16_000_000);
  });

  it("thẻ Lợi nhuận ròng Tổng quan: b = đúng điểm tháng 12; bSoSanh = calcPnl(kySoSanh) = cùng kỳ 1–15/11", async () => {
    const kyChon = { from: vn("2026-12-01T00:00:00"), to: vn("2026-12-15T00:00:00") };
    const tq = await docLaiLoTongQuan(kyChon, NOW);
    const chuoi = await tq.chuoi6;
    expect(tq.b.netProfit).toBe(chuoi[5].netProfit);
    expect(tq.b).toEqual(await calcPnl(THANG_12));
    expect(tq.ky.tinh).toEqual(THANG_12);

    const soSanh = kySoSanh(THANG_12, NOW);
    expect(tq.ky.soSanh).toEqual(soSanh);
    expect(tq.bSoSanh).toEqual(await calcPnl(soSanh));
    // Cùng kỳ 1–15/11: đơn 05/11 (40tr) + ads 10/11 + lãi 15/11; KHÔNG có đơn 25/11, ship 20/11.
    expect(tq.bSoSanh.revenue).toBe(40_000_000);
    expect(tq.bSoSanh.netProfit).toBe(40_000_000 - 4_000_000 - 3_000_000 + 98_000);
  });
});
