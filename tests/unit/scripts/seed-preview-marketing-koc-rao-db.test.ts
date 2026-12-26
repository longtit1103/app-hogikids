/**
 * Script dữ liệu xem thử trang Marketing: (1) rào DB chạy TRƯỚC mọi lời gọi Prisma — chỉ DB `*_test` / `*_dev_local` ở
 * 127.0.0.1 hoặc localhost; (2) bộ số dựng đúng các ca của trang khi đọc lại bằng CHÍNH bộ đọc tab KOC, và lãi khớp
 * `calcPnl`; (3) chạy lại không cộng dồn, không xoá dòng của người khác.
 */
import { startOfDay, subDays } from "date-fns";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { docDuLieuTabKoc } from "@/lib/reports/marketing/koc/doc-du-lieu-tab-koc";
import { calcPnl } from "@/lib/reports/pnl";

import { chaySeedXemThuMarketingKoc, kiemDbKocXemThu, seedPreviewMarketingKoc, xoaDuLieuKocXemThu } from "../../../scripts/seed-preview-marketing-koc";
import { seedReference, truncateBusinessTables } from "../../helpers/test-db";

/** Rạng sáng là ca khó nhất: đơn hôm nay và lượt đêm 02:30 đều không được rơi vào tương lai. */
const RANG_SANG = new Date("2026-12-24T00:40:00+07:00");
const HOM_NAY = new Date("2026-12-24T10:00:00+07:00");
const MA_DON_KHAC = "DON-KHONG-PHAI-CUA-SCRIPT";

describe("rào DB của script dữ liệu xem thử trang Marketing", () => {
  it("từ chối máy khác 127.0.0.1 / localhost và DB thật trước khi tạo Prisma client", async () => {
    const taoClient = vi.fn();
    for (const url of [
      undefined,
      "khong-phai-url",
      "postgresql://u:p@127.0.0.1:5432/hogikids?schema=app",
      "postgresql://u:p@db.example.com:5432/hogikids_test?schema=app",
      "postgresql://u:p@[::1]:5432/hogikids_test",
      "postgresql:///hogikids_test?host=/var/run/postgresql",
      "postgresql://u:p@127.0.0.1:5432/hogikids_test?host=db.example.com",
    ]) {
      await expect(chaySeedXemThuMarketingKoc(url, taoClient), String(url)).rejects.toThrow(/từ chối|Từ chối/);
    }
    expect(taoClient).not.toHaveBeenCalled();
  });

  it("nhận DB test và dev local ở 127.0.0.1 hoặc localhost", () => {
    expect(kiemDbKocXemThu("postgresql://u:p@127.0.0.1:55483/hogikids_dev_local?schema=app")).toBe("hogikids_dev_local");
    expect(kiemDbKocXemThu("postgresql://u:p@localhost:5432/hogikids_test")).toBe("hogikids_test");
  });
});

describe("bộ số xem thử trang Marketing", () => {
  const demDong = () =>
    Promise.all([
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.product.count(),
      prisma.expense.count(),
      prisma.syncLog.count({ where: { id: { startsWith: "xkoc-" } } }),
      prisma.rawTiktokShopAffiliateOrder.count(),
      prisma.rawTiktokShopTransaction.count(),
      prisma.rawTiktokShopAnalyticsProduct.count(),
      prisma.rawTiktokBusinessGmvMaxItem.count(),
    ]);

  beforeAll(async () => {
    await seedReference();
    await truncateBusinessTables();
    await xoaDuLieuKocXemThu(prisma);
    await prisma.order.create({
      data: { pancakeId: MA_DON_KHAC, code: MA_DON_KHAC, channelId: "shopee", status: "COMPLETED", orderedAt: HOM_NAY, itemsTotal: 1000, syncedAt: HOM_NAY },
    });
  }, 60_000);

  afterAll(async () => {
    await xoaDuLieuKocXemThu(prisma);
    await truncateBusinessTables();
  }, 60_000);

  it("chạy lúc rạng sáng không tạo đơn hay mốc đồng bộ ở tương lai", async () => {
    await seedPreviewMarketingKoc(prisma, RANG_SANG);
    expect(await prisma.order.count({ where: { orderedAt: { gt: RANG_SANG } } })).toBe(1); // chỉ đơn gài sẵn
    expect(await prisma.syncLog.count({ where: { id: { startsWith: "xkoc-" }, finishedAt: { gt: RANG_SANG } } })).toBe(0);
  }, 60_000);

  it("chạy lại ra y hệt và giữ nguyên dòng không do script tạo", async () => {
    await seedPreviewMarketingKoc(prisma, HOM_NAY);
    const lan1 = await demDong();
    await seedPreviewMarketingKoc(prisma, HOM_NAY);
    expect(await demDong()).toEqual(lan1);
    expect(await prisma.order.count({ where: { id: { startsWith: "xkoc-" } } })).toBe(1050);
    expect(await prisma.order.count({ where: { pancakeId: MA_DON_KHAC } })).toBe(1);
  }, 60_000);

  it("tab KOC đọc ra đủ ca và lãi khớp Lãi/Lỗ kênh TikTok", async () => {
    const ky = { from: startOfDay(subDays(HOM_NAY, 29)), to: HOM_NAY };
    const d = await docDuLieuTabKoc(ky, HOM_NAY, { coQuyenGiaVon: true });
    const pnl = await calcPnl(ky, { channelId: "tiktok" });
    expect(d.nay.tong.don).toBe(600);
    expect(d.truoc.tong.don).toBe(450);
    expect(d.nay.tong.tien?.lai).toBe(pnl.grossProfit - pnl.returnedOrderFee);
    expect(d.phuThuoc?.koc).toBe("koc_minhhoa_01");
    expect(d.canXemLai[0]).toMatchObject({ koc: "koc_minhhoa_05", lyDo: ["lo"] });
    expect(d.canXemLai.find((k) => k.koc === "koc_minhhoa_02")).toMatchObject({ mucHoan: "cao", lyDo: ["hoan-nhieu"] });
    expect(d.nay.donNhieuKoc).toBe(1);
    expect(d.nay.nhom.find((n) => n.nhom === "chua-ro")?.don).toBeGreaterThan(0);
    expect(d.nay.koc.map((k) => k.koc)).toEqual(expect.arrayContaining(["", "koc_minhhoa_06 mẹ & bé 100%"]));
  }, 60_000);
});
