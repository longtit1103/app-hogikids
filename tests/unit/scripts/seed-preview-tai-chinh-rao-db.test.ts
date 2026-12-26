/**
 * Script dữ liệu xem thử trang Tài chính: (1) rào tên DB chạy TRƯỚC mọi lời gọi Prisma — URL DB thật bị
 * từ chối mà không mở kết nối; (2) bộ số ghi ra đúng hai con số neo của bản mẫu đã duyệt (lãi ròng tháng
 * hiện tại, tiền trong quỹ hôm nay) khi đọc lại bằng CHÍNH hàm báo cáo của app.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { endOfMonth, startOfMonth } from "date-fns";

import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import { docPhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { prisma } from "@/lib/prisma";
import { calcPnl } from "@/lib/reports/pnl";
import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";

import { chaySeedXemThu, kiemDbXemThu, seedPreviewTaiChinh } from "../../../scripts/seed-preview-tai-chinh";
import { seedReference, truncateBusinessTables } from "../../helpers/test-db";

const KHOA_SETTING_SEED = [
  "purchaseCheckedAt",
  "purchaseUnbookedCount",
  "purchaseFollowUpCount",
  "costPriceCheckedAt",
  "costPriceMismatchCount",
  "soQuyQuyToiThieu",
];

describe("rào DB của script dữ liệu xem thử", () => {
  it("từ chối DB thật trước khi tạo Prisma client", async () => {
    const taoClient = vi.fn();
    await expect(chaySeedXemThu("postgresql://u:p@127.0.0.1:5432/hogikids?schema=app", taoClient)).rejects.toThrow(
      /không phải \*_test/,
    );
    await expect(chaySeedXemThu("postgresql://u:p@127.0.0.1:5432/postgres?schema=app", taoClient)).rejects.toThrow();
    await expect(chaySeedXemThu(undefined, taoClient)).rejects.toThrow(/Thiếu DATABASE_URL/);
    await expect(chaySeedXemThu("khong-phai-url", taoClient)).rejects.toThrow(/không phải URL/);
    expect(taoClient).not.toHaveBeenCalled();
  });

  it("nhận DB test và DB dev local, kể cả có tham số schema", () => {
    expect(kiemDbXemThu("postgresql://u:p@127.0.0.1:5432/hogikids_test?schema=app")).toBe("hogikids_test");
    expect(kiemDbXemThu("postgresql://u:p@127.0.0.1:55459/hogikids_dev_local?schema=app")).toBe("hogikids_dev_local");
    expect(() => kiemDbXemThu("postgresql://u:p@h:5432/hogikids_test_ban_sao")).toThrow();
  });
});

describe("bộ số xem thử khớp bản mẫu", () => {
  // Ngày neo của bản mẫu: giữa tháng 12, tháng đang chạy.
  const HOM_NAY = new Date("2026-12-15T10:00:00+07:00");

  beforeAll(async () => {
    await seedReference();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(HOM_NAY);
    await seedPreviewTaiChinh(prisma, HOM_NAY);
  });

  afterEach(() => {
    vi.setSystemTime(HOM_NAY);
  });

  afterAll(async () => {
    vi.useRealTimers();
    await truncateBusinessTables();
    await prisma.nhaCungCap.deleteMany();
    await prisma.rawPancakePurchase.deleteMany();
    await prisma.setting.deleteMany({ where: { key: { in: KHOA_SETTING_SEED } } });
  });

  it("lãi ròng tháng hiện tại = 19.190.000 đ", async () => {
    const pnl = await calcPnl({ from: startOfMonth(HOM_NAY), to: endOfMonth(HOM_NAY) });
    expect(pnl.netProfit).toBe(19_190_000);
  });

  it("tiền trong quỹ hôm nay = 185.600.000 đ", async () => {
    const quy = await tinhSoQuyThang({ from: startOfMonth(HOM_NAY), to: endOfMonth(HOM_NAY) });
    expect(quy.quyHomNay).toBe(185_600_000);
  });

  it("khối Nhà cung cấp: bốn nơi, #243 đã chia và trả một lần, ba phiếu mới chờ ghi", async () => {
    const phieu = await docPhieuConNo();
    const p243 = phieu.find((p) => p.maPhieu === "#243");
    expect(p243?.conNo).toBe(18_000_000);
    expect(p243?.chuaTach).toBe(0);
    expect(await prisma.nhaCungCap.count()).toBe(4);
    const moi = await docPhieuChoGhiNo();
    expect(moi.map((p) => p.soTien).sort((a, b) => a - b)).toEqual([9_500_000, 26_413_000, 28_000_000]);
  });

  it("chạy lại seed ra đúng số cũ (xoá sạch rồi ghi lại, không cộng dồn)", async () => {
    await seedPreviewTaiChinh(prisma, HOM_NAY);
    const pnl = await calcPnl({ from: startOfMonth(HOM_NAY), to: endOfMonth(HOM_NAY) });
    expect(pnl.netProfit).toBe(19_190_000);
  });
});
