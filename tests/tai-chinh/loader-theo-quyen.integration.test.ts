import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { calcPnl } from "@/lib/reports/pnl";
import { computeCashFlow } from "@/lib/reports/cash-flow";
import { dongTienKhongLaiTietKiem } from "@/lib/reports/cash-flow-theo-quyen";
import { docDuLieuTienQuy } from "@/lib/tai-chinh/doc-du-lieu-tien-quy";
import { docDuLieuTongQuan } from "@/lib/tai-chinh/doc-du-lieu-tong-quan";
import { quyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { khoangThangChua } from "@/lib/tai-chinh/tham-so-tai-chinh";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

// Bọc `calcPnl` THẬT để đếm lượt gọi — mọi module import `@/lib/reports/pnl` nhận bản bọc.
vi.mock("@/lib/reports/pnl", async (goc) => {
  const m = await goc<typeof import("@/lib/reports/pnl")>();
  return { ...m, calcPnl: vi.fn(m.calcPnl) };
});

/**
 * Loader trang Tài chính theo quyền: thiếu quyền ⇒ khối `null` VÀ không truy vấn nguồn đó (không `calcPnl` cho người
 * không xem Lãi/Lỗ); người xem dòng tiền thiếu Sổ quỹ không thấy lãi tiết kiệm (y tab cũ). DB test thật.
 */
const vn = (iso: string) => new Date(`${iso}+07:00`);
const NOW = vn("2026-12-15T09:00:00");
const THANG_12 = { from: vn("2026-12-01T00:00:00"), to: vn("2026-12-15T23:59:59") };
const LAI = 773_000;

const vai = (...quyen: Quyen[]) => nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(quyen) });

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  vi.mocked(calcPnl).mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await prisma.cashMovement.create({
    data: { date: vn("2026-11-01T08:00:00"), kind: "CAPITAL_IN", amount: 80_000_000, description: "Mở sổ" },
  });
  const so = await prisma.soTietKiem.create({
    data: {
      name: "Sổ 1 tháng",
      principal: 20_000_000,
      startDate: vn("2026-11-05T00:00:00"),
      termMonths: 1,
      maturityDate: vn("2026-12-05T00:00:00"),
      annualRateBp: 460,
      closedAt: vn("2026-12-05T10:00:00"),
    },
  });
  await prisma.cashMovement.createMany({
    data: [
      { date: vn("2026-11-05T08:00:00"), kind: "SAVINGS_OUT", amount: 20_000_000, savingsId: so.id, description: "Gửi" },
      { date: vn("2026-12-05T10:00:00"), kind: "SAVINGS_IN", amount: 20_000_000, savingsId: so.id, description: "Tất toán" },
    ],
  });
  await prisma.thuNhap.create({
    data: { date: vn("2026-12-05T10:00:00"), kind: "LAI_TIET_KIEM", amount: LAI, savingsId: so.id, refId: `TIETKIEM:${so.id}` },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Tổng quan theo quyền", () => {
  it("chỉ chi-phi:xem ⇒ không Lãi/Lỗ, không Quỹ, KHÔNG gọi calcPnl", async () => {
    const nd = vai("chi-phi:xem");
    const d = await docDuLieuTongQuan(THANG_12, quyenTaiChinh(nd), nd, NOW);
    await d.viec;
    expect(d.laiLo).toBeNull();
    expect(d.quy).toBeNull();
    expect(calcPnl).not.toHaveBeenCalled();
  });

  it("so-quy:xem thiếu Lãi/Lỗ ⇒ có Quỹ, laiLo null, KHÔNG gọi calcPnl", async () => {
    const nd = vai("tai-chinh-so-quy:xem");
    const d = await docDuLieuTongQuan(THANG_12, quyenTaiChinh(nd), nd, NOW);
    await d.viec;
    if (d.quy) await d.quy.lich;
    expect(d.laiLo).toBeNull();
    // Lãi tiết kiệm nhận lúc tất toán là tiền thật vào quỹ (khác lăng kính dòng tiền thiếu quyền Sổ quỹ).
    expect(d.quy?.soQuy.quyHomNay).toBe(80_000_000 + LAI);
    expect(calcPnl).not.toHaveBeenCalled();
  });

  it("đủ Lãi/Lỗ (loi-lo + gia-von) ⇒ có khối Lãi/Lỗ, thu nhập tài chính có lãi tiết kiệm", async () => {
    const nd = vai("tai-chinh-loi-lo:xem", "gia-von-loi-nhuan:xem");
    const d = await docDuLieuTongQuan(THANG_12, quyenTaiChinh(nd), nd, NOW);
    await d.viec;
    expect(d.quy).toBeNull();
    expect(d.laiLo?.b.financialIncome).toBe(LAI);
    expect(calcPnl).toHaveBeenCalled();
  });
});

describe("Tiền & quỹ theo quyền", () => {
  it("thiếu dong-tien:xem ⇒ dongTien + chot null; có quy + ghi tay bản đầy đủ", async () => {
    const q = quyenTaiChinh(vai("tai-chinh-so-quy:xem"));
    const d = await docDuLieuTienQuy(THANG_12, q, NOW);
    if (d.quy?.lich) await d.quy.lich;
    expect(d.dongTien).toBeNull();
    expect(d.chot).toBeNull();
    expect(d.quy).not.toBeNull();
    expect(d.ghiTay?.length).toBe(1);
    expect(d.ghiTay?.[0]).toHaveProperty("savingsName", "Sổ 1 tháng");
  });

  it("dong-tien:xem thiếu so-quy:xem ⇒ lãi tiết kiệm bị bỏ khỏi dòng tiền; quy/chot null; ghi tay bản cơ bản", async () => {
    const q = quyenTaiChinh(vai("tai-chinh-dong-tien:xem"));
    const d = await docDuLieuTienQuy(THANG_12, q, NOW);
    const khoang = khoangThangChua(THANG_12);
    const dayDu = await computeCashFlow(khoang);
    expect(dayDu.thuNhapTaiChinh).toBe(LAI);
    expect(d.dongTien?.cashFlow.thuNhapTaiChinh).toBe(0);
    expect(d.dongTien?.cashFlow).toEqual(dongTienKhongLaiTietKiem(dayDu));
    expect(d.quy).toBeNull();
    expect(d.chot).toBeNull();
    expect(d.ghiTay?.length).toBe(1);
    expect(Object.keys(d.ghiTay?.[0] ?? {}).sort()).toEqual(["amount", "date", "description", "id", "kind"]);
  });
});
