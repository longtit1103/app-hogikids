import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { calcPnl } from "@/lib/reports/pnl";
import { docCanhBaoSapCan, docDuBaoQuy } from "@/lib/so-quy/du-bao-quy-queries";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";
import { docLichTien60Ngay } from "@/lib/tai-chinh/lich-tien-60-ngay";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Lịch tiền 60 ngày CHỈ hiển thị: không đổi dự báo 30 ngày (banner, tab Sổ quỹ), không cộng sổ tiết kiệm đáo hạn
 * vào đường dự báo, không ghi gì (quỹ tháng + P&L y nguyên sau khi đọc). DB test thật, chỉ giả `Date`.
 */
const vn = (iso: string) => new Date(`${iso}+07:00`);
const NOW = vn("2026-12-15T09:00:00");

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await prisma.cashMovement.create({
    data: { date: vn("2026-11-01T08:00:00"), kind: "CAPITAL_IN", amount: 100_000_000, description: "Mở sổ" },
  });
  // Định kỳ ngày 10 đã sinh dòng tháng 12 ⇒ lần kế 10/01 và 10/02.
  const mau = await prisma.recurringExpense.create({
    data: { categoryId: "other", amount: 1_200_000, dayOfMonth: 10, description: "Internet" },
  });
  await prisma.expense.create({
    data: { date: vn("2026-12-10T00:00:00"), categoryId: "other", amount: 1_200_000, description: "Internet", recurringId: mau.id, recurringMonth: "2026-12" },
  });
  // Sổ tiết kiệm gửi 02/11, đáo hạn 28/12 — tiền gốc đã ra khỏi quỹ lúc gửi.
  const so = await prisma.soTietKiem.create({
    data: {
      name: "ACB 3 tháng",
      bank: "ACB",
      principal: 50_000_000,
      startDate: vn("2026-11-02T00:00:00"),
      termMonths: 3,
      maturityDate: vn("2026-12-28T00:00:00"),
      annualRateBp: 620,
    },
  });
  await prisma.cashMovement.create({
    data: { date: vn("2026-11-02T08:00:00"), kind: "SAVINGS_OUT", amount: 50_000_000, savingsId: so.id, description: "Gửi ACB" },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Lịch tiền 60 ngày không rò vào quỹ / dự báo 30 ngày", () => {
  it("30 điểm đầu của lịch 60 ngày = dự báo 30 ngày; sổ đáo hạn đứng riêng, đường dự báo KHÔNG nhảy ngày 28/12", async () => {
    const truoc = await docDuBaoQuy();
    const banner = await docCanhBaoSapCan();
    const lich = await docLichTien60Ngay();
    if (lich.trangThai !== "CO_SO" || truoc.trangThai !== "CO_SO") throw new Error("phải CO_SO");

    expect(lich.duBao).toHaveLength(60);
    expect(lich.duBao.slice(0, 30)).toEqual(truoc.duBao);
    expect(lich.quyHomNay).toBe(50_000_000 - 1_200_000);

    expect(lich.tietKiemDaoHan).toHaveLength(1);
    expect(lich.tietKiemDaoHan[0].ngay).toBe("2026-12-28");
    expect(lich.tietKiemDaoHan[0].soTien).toBeGreaterThan(50_000_000);
    const ngay27 = lich.duBao.find((d) => d.ngay === "2026-12-27")!;
    const ngay28 = lich.duBao.find((d) => d.ngay === "2026-12-28")!;
    expect(ngay28.soDu).toBe(ngay27.soDu);
    expect(lich.khoanDuKien.every((k) => !k.moTa.includes("ACB"))).toBe(true);

    // Đọc bản 60 ngày không làm đổi bản 30 ngày / banner trong cùng request.
    expect(await docDuBaoQuy()).toEqual(truoc);
    expect(await docCanhBaoSapCan()).toEqual(banner);
  });

  it("định kỳ ngày 10 xuất hiện 10/01 và 10/02 (chỉ 10/01 trong bản 30 ngày)", async () => {
    const lich = await docLichTien60Ngay();
    const ba0 = await docDuBaoQuy();
    if (lich.trangThai !== "CO_SO" || ba0.trangThai !== "CO_SO") throw new Error("phải CO_SO");
    const ngayDinhKy = (ds: { ngay: string; loai: string }[]) => ds.filter((k) => k.loai === "DINH_KY").map((k) => k.ngay);
    expect(ngayDinhKy(lich.khoanDuKien)).toEqual(["2027-01-10", "2027-02-10"]);
    expect(ngayDinhKy(ba0.khoanDuKien)).toEqual(["2027-01-10"]);
    expect(lich.thapNhat).toEqual({ ngay: "2027-02-10", soDu: 48_800_000 - 2_400_000 });
  });

  it("chỉ đọc: quỹ tháng + P&L y nguyên sau khi đọc lịch", async () => {
    const thang = { from: vn("2026-12-01T00:00:00"), to: vn("2026-12-31T23:59:59") };
    const [quyTruoc, pnlTruoc] = await Promise.all([tinhSoQuyThang(thang), calcPnl(thang)]);
    await docLichTien60Ngay();
    const [quySau, pnlSau] = await Promise.all([tinhSoQuyThang(thang), calcPnl(thang)]);
    expect(quySau).toEqual(quyTruoc);
    expect(pnlSau).toEqual(pnlTruoc);
  });
});
