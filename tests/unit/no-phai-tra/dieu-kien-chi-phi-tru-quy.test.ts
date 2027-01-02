import { describe, expect, it } from "vitest";

import { KHONG_PHAI_NAP_ADS_VI_SHOPEE } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import {
  dieuKienChiPhiTruQuy,
  dieuKienViTiktokCongLai,
} from "@/lib/no-phai-tra/dieu-kien-chi-phi-tru-quy";
import type { NguCanhLoc } from "@/lib/no-phai-tra/the-cua-dong-chi";

/**
 * Phần THUẦN của bộ lọc "chi phí trừ quỹ": công tắc tắt (`mocM` null) chỉ được lọc theo ngày + bỏ tiền nạp quảng cáo lấy
 * từ ví Shopee (tiền đó chưa bao giờ vào quỹ, bật hay tắt đều không được trừ) — bảo chứng "chưa bật thì hồ sơ thẻ/ví
 * không đổi quỹ" ở mức cấu trúc. Hành vi khi bật (NOT/OR, biên
 * ngày, null của `adsSource`) do test DB `dieu-kien-chi-phi-tru-quy.integration.test.ts` làm trọng tài —
 * so object Prisma chi tiết ở đây chỉ khoá cách viết, không khoá nghĩa.
 */
const vn = (ymd: string) => new Date(`${ymd}T00:00:00+07:00`);
const KHOANG = { gte: vn("2026-11-01"), lte: new Date("2026-11-30T16:59:59.999Z") };

/** Bộ lọc khi chưa bật: khoảng ngày + bỏ tiền nạp quảng cáo lấy từ ví Shopee, KHÔNG điều kiện nào về thẻ/ví. */
const boLocKhiTat = (khoang: { gte?: Date; lte: Date }) => ({ AND: [{ date: khoang }, KHONG_PHAI_NAP_ADS_VI_SHOPEE] });

describe("dieuKienChiPhiTruQuy / dieuKienViTiktokCongLai — công tắc tắt", () => {
  it("mocM null ⇒ chỉ lọc ngày + bỏ nạp ads từ ví Shopee, dù đã gắn thẻ", () => {
    const ctx: NguCanhLoc = {
      mocM: null,
      viAds: [],
      gan: [{ cardId: "A", nenTang: "META", tuNgay: vn("2026-10-01") }],
    };
    expect(dieuKienChiPhiTruQuy(ctx, KHOANG)).toEqual(boLocKhiTat(KHOANG));
    expect(dieuKienViTiktokCongLai(ctx, KHOANG)).toEqual({ orderCreateTime: KHOANG });
  });

  it("mocM null, không gắn ⇒ cùng bộ lọc đó; khoảng không chặn dưới giữ nguyên", () => {
    const ctx: NguCanhLoc = { mocM: null, gan: [], viAds: [] };
    const khongChanDuoi = { lte: KHOANG.lte };
    expect(dieuKienChiPhiTruQuy(ctx, khongChanDuoi)).toEqual(boLocKhiTat(khongChanDuoi));
    expect(dieuKienViTiktokCongLai(ctx, khongChanDuoi)).toEqual({ orderCreateTime: khongChanDuoi });
  });

  it("có M nhưng TIKTOK_ADS chưa gắn ⇒ ví cộng lại không cắt", () => {
    const ctx: NguCanhLoc = {
      mocM: vn("2026-11-01"),
      viAds: [],
      gan: [{ cardId: "A", nenTang: "META", tuNgay: vn("2026-11-01") }],
    };
    expect(dieuKienViTiktokCongLai(ctx, KHOANG)).toEqual({ orderCreateTime: KHOANG });
  });

  it("có M + gắn ⇒ không còn là bộ lọc lúc tắt (bật thật sự đổi điều kiện)", () => {
    const ctx: NguCanhLoc = {
      mocM: vn("2026-11-01"),
      viAds: [],
      gan: [{ cardId: "B", nenTang: "TIKTOK_ADS", tuNgay: vn("2026-11-15") }],
    };
    expect(dieuKienChiPhiTruQuy(ctx, KHOANG)).not.toEqual(boLocKhiTat(KHOANG));
    // Ví cắt tại T_TIKTOK_ADS = max(M, 15/11) = 15/11 00:00 VN.
    expect(dieuKienViTiktokCongLai(ctx, KHOANG)).toEqual({
      AND: [{ orderCreateTime: KHOANG }, { orderCreateTime: { lt: vn("2026-11-15") } }],
    });
  });
});
