import { beforeAll, beforeEach, describe, expect, it } from "vitest";

// INGEST_SECRET phải set TRƯỚC khi import route (requireIngestSecret đọc process.env lúc chạy).
const SECRET = "test-ingest-secret";
process.env.INGEST_SECRET = SECRET;

import { POST } from "@/app/api/ingest/raw/route";
import { prisma } from "@/lib/prisma";
import { doiChieuDonKhoVsSan } from "@/lib/reports/doi-chieu-don-kho";
import { calcPnl } from "@/lib/reports/pnl";

import { SHOP_KHO, SHOP_TIKTOK } from "../helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Đơn bị XOÁ trên Pancake POS về lại qua đường API (`include_removed=1`, `status = 7`) phải rời khỏi doanh thu.
 * Chưa đo được lúc xoá Pancake có đổi `updated_at` hay không, nên khoá cả hai ca: đổi và KHÔNG đổi.
 */
const TAO = "2026-07-01T03:00:00.000000";
const SUA = "2026-07-02T03:00:00.000000";
const KY = { from: new Date("2026-07-01T00:00:00+07:00"), to: new Date("2026-07-31T23:59:59.999+07:00") };

const don = (status: number, updatedAt: string, them: Record<string, unknown> = {}) => ({
  id: "DON-XOA-1", system_id: 900901, status, status_name: status === 7 ? "removed" : "delivered",
  inserted_at: TAO, updated_at: updatedAt, status_history: [], order_sources_name: "Tiktok", marketplace_id: "-9",
  total_price: 200000, total_discount: 0, shipping_fee: 0, fee_marketplace: 10000,
  items: [{ quantity: 2, discount_each_product: 0, variation_info: { display_id: "SKU-1", name: "Áo", retail_price: 100000 } }],
  ...them,
});

async function keo(shopId: string, ...dons: object[]): Promise<void> {
  const res = await POST(
    new Request("http://localhost/api/ingest/raw", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ stream: "orders", shopId, payload: JSON.stringify({ success: true, data: dons, total_pages: 1 }) }),
    }),
  );
  expect(res.status).toBe(200);
}
const trangThai = async () => (await prisma.order.findUnique({ where: { pancakeId: "DON-XOA-1" } }))?.status;

beforeAll(async () => {
  await seedReference();
}, 60_000);
beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.syncLog.deleteMany();
  await prisma.rawPancakeOrder.deleteMany();
});

describe("đơn đã xoá trên Pancake", () => {
  it.each([["mốc cập nhật có đổi", SUA], ["mốc cập nhật KHÔNG đổi", TAO]])(
    "đang tính doanh thu mà bị xoá (%s) ⇒ ra khỏi doanh thu, bản ghi còn nguyên",
    async (_ten, updatedAt) => {
      await keo(SHOP_TIKTOK, don(3, TAO));
      expect((await calcPnl(KY)).revenue).toBe(200000);

      await keo(SHOP_TIKTOK, don(7, updatedAt));

      expect(await trangThai()).toBe("CANCELLED");
      const pnl = await calcPnl(KY);
      expect(pnl.revenue).toBe(0);
      expect(pnl.netProfit).toBe(0);
    },
  );

  it("được khôi phục trên POS ⇒ tính doanh thu trở lại", async () => {
    await keo(SHOP_TIKTOK, don(3, TAO));
    await keo(SHOP_TIKTOK, don(7, SUA));
    await keo(SHOP_TIKTOK, don(3, "2026-07-03T03:00:00.000000"));
    expect(await trangThai()).toBe("COMPLETED");
    expect((await calcPnl(KY)).revenue).toBe(200000);
  });

  it("xoá cả đơn gốc lẫn bản sao kho trước khi app kịp thấy ⇒ không doanh thu, không báo thiếu đơn", async () => {
    await keo(SHOP_TIKTOK, don(7, TAO));
    await keo(SHOP_KHO, don(7, TAO, {
      id: `AF${SHOP_TIKTOK}O900901`, order_sources_name: "Affiliate", cod: 200000, fee_marketplace: 0,
    }));
    expect((await calcPnl(KY)).revenue).toBe(0);
    const kq = await doiChieuDonKhoVsSan();
    expect(kq.tongBanSao).toBe(1);
    expect(kq.thieu).toEqual([]);
  });
});
