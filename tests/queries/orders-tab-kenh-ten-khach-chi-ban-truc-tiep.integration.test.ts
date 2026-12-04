import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { getOrderListPage } from "@/lib/queries/orders";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Danh sách đơn của tab Kênh (`getOrderListPage`) chỉ trả và chỉ so TÊN KHÁCH với đơn bán trực tiếp
 * (kênh `direct`) — cùng luật với trang Đơn hàng. Nếu đơn sàn vẫn mang tên ra client hoặc vẫn khớp theo tên
 * thì gõ một cái tên là dò được đơn sàn của người đó dù màn đã ẩn tên. Mã đơn / mã sàn (`pancakeId`) vẫn
 * tìm được ở mọi kênh. Thẻ số (`totals`) và `total` đi cùng bộ lọc nên đơn sàn trùng tên không được cộng vào.
 */

const NOW = new Date(2026, 10, 27, 12, 0, 0);
const TEN = "Le Van Ten Rieng";

type Don = {
  ma: string;
  pancakeId: string;
  channelId: string;
  status: "COMPLETED" | "RETURNED";
  customerName: string | null;
  itemsTotal: number;
};

const DON: Don[] = [
  { ma: "TT-SHOPEE", pancakeId: "260813TTSHOPEE01", channelId: "shopee", status: "COMPLETED", customerName: TEN, itemsTotal: 100_000 },
  { ma: "TT-TIKTOK", pancakeId: "579172014854TT001", channelId: "tiktok", status: "COMPLETED", customerName: TEN, itemsTotal: 200_000 },
  { ma: "TT-TIKTOK-HOAN", pancakeId: "579172014854TT002", channelId: "tiktok", status: "RETURNED", customerName: TEN, itemsTotal: 400_000 },
  { ma: "TT-DIRECT", pancakeId: "TT-DIRECT-PK", channelId: "direct", status: "COMPLETED", customerName: TEN, itemsTotal: 800_000 },
  { ma: "TT-SHOPEE-KHAC", pancakeId: "260813TTSHOPEE02", channelId: "shopee", status: "COMPLETED", customerName: "Nguoi Khac", itemsTotal: 1_600_000 },
];

const TRANG_1 = (p: { q?: string; channels?: string[] } = {}) => ({ ...p, page: 1 });
const ma = (rows: { code: string }[]) => rows.map((r) => r.code).sort();

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  let i = 0;
  for (const d of DON) {
    await prisma.order.create({
      data: {
        pancakeId: d.pancakeId,
        code: d.ma,
        channelId: d.channelId,
        status: d.status,
        orderedAt: new Date(2026, 9, 1 + i, 10, 0, 0),
        itemsTotal: d.itemsTotal,
        platformFeeEst: 0,
        customerName: d.customerName,
        syncedAt: NOW,
      },
    });
    i++;
  }
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("getOrderListPage — tên khách chỉ có ở kênh bán trực tiếp", () => {
  it("trả customerName = null cho đơn Shopee/TikTok dù DB có tên, trả tên cho đơn direct", async () => {
    const { rows } = await getOrderListPage(TRANG_1());
    expect(rows).toHaveLength(DON.length);
    const theoMa = new Map(rows.map((r) => [r.code, r.customerName]));
    expect(theoMa.get("TT-SHOPEE")).toBeNull();
    expect(theoMa.get("TT-TIKTOK")).toBeNull();
    expect(theoMa.get("TT-TIKTOK-HOAN")).toBeNull();
    expect(theoMa.get("TT-SHOPEE-KHAC")).toBeNull();
    expect(theoMa.get("TT-DIRECT")).toBe(TEN);
  });

  it("không lọt tên khách đơn sàn vào bất kỳ chỗ nào của kết quả (kể cả khi lọc theo kênh sàn)", async () => {
    const kq = await getOrderListPage(TRANG_1({ channels: ["shopee", "tiktok"] }));
    expect(kq.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(kq)).not.toContain(TEN);
  });

  it.each([TEN, TEN.toUpperCase(), TEN.toLowerCase()])("q = %j ⇒ chỉ khớp đơn direct, không khớp đơn sàn mang cùng tên", async (q) => {
    const kq = await getOrderListPage(TRANG_1({ q }));
    expect(ma(kq.rows)).toEqual(["TT-DIRECT"]);
  });

  it("q = tên khách + lọc kênh sàn ⇒ rỗng (không dò được đơn sàn theo tên)", async () => {
    const kq = await getOrderListPage(TRANG_1({ q: TEN, channels: ["shopee", "tiktok"] }));
    expect(kq.rows).toEqual([]);
    expect(kq.total).toBe(0);
    expect(kq.totals).toEqual({ itemsTotal: 0, platformFee: 0, discount: 0 });
  });

  it("tab kênh direct: q = tên khách ⇒ ra đúng đơn direct, kèm tên", async () => {
    const kq = await getOrderListPage(TRANG_1({ q: TEN, channels: ["direct"] }));
    expect(ma(kq.rows)).toEqual(["TT-DIRECT"]);
    expect(kq.rows[0].customerName).toBe(TEN);
    expect(kq.totals.itemsTotal).toBe(800_000);
  });

  it("q = mã đơn vẫn khớp đơn sàn", async () => {
    const kq = await getOrderListPage(TRANG_1({ q: "TT-SHOPEE-KHAC" }));
    expect(ma(kq.rows)).toEqual(["TT-SHOPEE-KHAC"]);
    expect(kq.rows[0].customerName).toBeNull();
  });

  it("q = mã sàn (pancakeId) vẫn khớp đơn sàn", async () => {
    const kq = await getOrderListPage(TRANG_1({ q: "579172014854TT001" }));
    expect(ma(kq.rows)).toEqual(["TT-TIKTOK"]);
    expect(kq.rows[0].maSan).toBe("579172014854TT001");
    expect(kq.rows[0].customerName).toBeNull();
  });

  it("total và totals theo cùng bộ lọc: đơn sàn trùng tên không được cộng vào", async () => {
    const kq = await getOrderListPage(TRANG_1({ q: TEN }));
    expect(kq.total).toBe(1);
    expect(kq.totals.itemsTotal).toBe(800_000); // chỉ đơn direct — 100k + 200k + 400k của đơn sàn trùng tên bị loại
    // Đối chứng: không q thì tổng gồm cả năm đơn.
    const tatCa = await getOrderListPage(TRANG_1());
    expect(tatCa.total).toBe(DON.length);
    expect(tatCa.totals.itemsTotal).toBe(DON.reduce((s, d) => s + d.itemsTotal, 0));
  });
});
