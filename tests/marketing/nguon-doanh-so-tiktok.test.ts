import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { KHOI_NGUON, type KhoiNguon } from "@/lib/reports/marketing/nguon-doanh-so-tiktok";
import { sanPhamNguonTiktok } from "@/lib/reports/marketing/san-pham-nguon-tiktok";

import { landFixture } from "./helpers/land-fixture";

/**
 * Bảng ánh xạ tên trường của 8 khối nguồn, soi qua chính bộ đọc dùng nó (`sanPhamNguonTiktok`) trên fixture thật.
 *
 * Tên trường TIỀN/ĐƠN KHÁC NHAU theo khối: `total` dùng gmv/orders (không phải attributed_*), affiliate_video dùng
 * attributed_video_gmv, affiliate_live dùng live_attributed_gmv, shop_tab dùng bộ tên riêng và không có "đơn".
 */
const KY = { from: new Date("2026-08-19T00:00:00+07:00"), to: new Date("2026-08-19T00:00:00+07:00") };

/** Cộng mọi sản phẩm của một khối. Một dòng thiếu số, hoặc không có dòng nào ⇒ null: đọc sai tên trường không được ra 0. */
async function tong(khoi: KhoiNguon) {
  const { dong } = await sanPhamNguonTiktok(KY, khoi);
  const cong = (k: "gmvSan" | "donSan" | "hienThi" | "click") =>
    dong.length === 0 ? null : dong.reduce<number | null>((s, d) => (s === null || d[k] === null ? null : s + d[k]), 0);
  return { gmvSan: cong("gmvSan"), donSan: cong("donSan"), hienThi: cong("hienThi"), click: cong("click") };
}

beforeEach(async () => {
  await prisma.rawTiktokShopAnalyticsProduct.deleteMany();
  await landFixture("tiktok/analytics_products", "shop-products.json", "2026-08-19");
});

afterAll(async () => {
  await prisma.rawTiktokShopAnalyticsProduct.deleteMany();
  await prisma.$disconnect();
});

describe("KHOI_NGUON", () => {
  it("mỗi khối đọc ĐÚNG tên trường của nó (số tuyệt đối từ fixture 19/08)", async () => {
    expect(await tong("total")).toEqual({ gmvSan: 330_000, donSan: 1, hienThi: 5_217, click: 375 });
    expect(await tong("seller_video")).toEqual({ gmvSan: 330_000, donSan: 1, hienThi: 2_361, click: 186 });
    // Không có "đơn" ⇒ null chứ không phải 0.
    expect(await tong("shop_tab")).toEqual({ gmvSan: 0, donSan: null, hienThi: 2_013, click: 106 });
    expect(await tong("affiliate_video")).toEqual({ gmvSan: 0, donSan: null, hienThi: 7, click: 0 });
    // Fixture có đúng một sản phẩm mang khối live của KOC, mọi chỉ số bằng 0 THẬT.
    expect(await tong("affiliate_live")).toEqual({ gmvSan: 0, donSan: null, hienThi: 0, click: 0 });
  });

  it("chỉ cộng dòng của shop TikTok Shop đang cấu hình", async () => {
    // INSERT thẳng: đường ghi Bronze chặn shopId ngoài danh sách, mà ca cần mô phỏng là DB có shop KHÁC.
    await prisma.rawTiktokShopAnalyticsProduct.create({
      data: {
        shopId: "9999999999999999999",
        externalId: "2026-08-19:8888888888888888888",
        payloadHash: "h-shop-la",
        payload: {
          _ngay: "2026-08-19",
          id: "8888888888888888888",
          total_performance: {
            gmv: { amount: "77000000.00", currency: "VND" },
            orders: 42,
            product_impressions: 60_000,
            product_clicks: 900,
          },
        },
      },
    });

    expect(await tong("total")).toMatchObject({ gmvSan: 330_000, hienThi: 5_217 });
  });

  it("bảng ánh xạ khối là HẰNG: total dùng gmv/orders, affiliate_video/live dùng tên riêng và không có đơn", () => {
    expect(KHOI_NGUON.total.truongGmv).toBe("gmv");
    expect(KHOI_NGUON.total.truongDon).toBe("orders");
    expect(KHOI_NGUON.affiliate_video.truongGmv).toBe("attributed_video_gmv");
    expect(KHOI_NGUON.affiliate_video.truongDon).toBeNull();
    expect(KHOI_NGUON.affiliate_live.truongGmv).toBe("live_attributed_gmv");
    expect(KHOI_NGUON.shop_tab.truongHienThi).toBe("shop_tab_product_impressions");
    expect(KHOI_NGUON.seller_video.truongGmv).toBe("attributed_gmv");
    // Hai dòng GỘP CHỒNG với các dòng khác.
    expect(Object.entries(KHOI_NGUON).filter(([, d]) => d.gopChong).map(([k]) => k)).toEqual(["total", "affiliate_total"]);
  });
});
