import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { computeVoucherBreakdown } from "@/lib/reports/voucher-breakdown";
import { seedReference, truncateBusinessTables } from "./helpers/test-db";

/**
 * `computeVoucherBreakdown` phải giữ thời gian TUYẾN TÍNH theo số đơn kể cả khi thống kê Postgres sai bét.
 *
 * Tái hiện trạng thái của DB test trên CI sau cả bộ test: `truncateBusinessTables` dọn bằng DELETE (không
 * TRUNCATE) nên bảng còn trang cũ, rồi ANALYZE lúc bảng rỗng ⇒ `reltuples = 0` trên `relpages > 0` ⇒ planner
 * ước mọi lần quét `Order`/`OrderItem` ra ~1 dòng. Bản truy vấn cũ (CTE `don` nối với hai CTE gom theo đơn)
 * khi đó chọn nested loop chạy lại cả khối gom `OrderItem` × `don` cho MỖI đơn ⇒ bậc ba: 1.500 đơn × 3.000
 * dòng × 1.500 = gần 7 tỉ phép so, vượt xa hạn test. Bản hiện tại tra dòng hàng từng đơn qua chỉ mục ⇒ vài
 * chục ms. Lượt đỏ thật: test đo loader trang Kênh kẹt 145 s trên CI public 17/12/2026.
 */

const SO_DON = 1_500;

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();

  // Trang cũ + thống kê "0 dòng": nạp rồi DELETE rồi ANALYZE khi bảng đã rỗng.
  await prisma.$executeRaw`
    INSERT INTO "Order"(id, "pancakeId", code, "channelId", status, "orderedAt", "syncedAt", raw)
    SELECT 'CU-' || g, 'CU-' || g, 'CU-' || g, 'shopee', 'COMPLETED', TIMESTAMP '2025-03-01', NOW(), '{}'::jsonb
    FROM generate_series(1, 5000) g`;
  await prisma.$executeRaw`
    INSERT INTO "OrderItem"(id, "orderId", sku, "productName", quantity, "unitPrice")
    SELECT 'CU-' || g || '-' || k, 'CU-' || g, 'SKU', 'SP', 1, 1
    FROM generate_series(1, 5000) g, generate_series(1, 4) k`;
  await truncateBusinessTables();
  await prisma.$executeRaw`ANALYZE "Order"`;
  await prisma.$executeRaw`ANALYZE "OrderItem"`;

  // Khối đơn cần đo — KHÔNG ANALYZE lại. Mỗi đơn hai dòng: thô 2×1.000 + 1×500 = 2.500, shop chịu 1.500 + 500.
  await prisma.$executeRaw`
    INSERT INTO "Order"(id, "pancakeId", code, "channelId", status, "orderedAt", "syncedAt", raw)
    SELECT 'TK-' || g, 'TK-' || g, 'TK-' || g, (ARRAY['shopee', 'tiktok'])[1 + g % 2], 'COMPLETED',
      TIMESTAMP '2026-06-01 08:00' + (g % 30) * INTERVAL '1 day', NOW(),
      jsonb_build_object('items', jsonb_build_array(
        jsonb_build_object('quantity', 2, 'discount_each_product', 1000),
        jsonb_build_object('quantity', '1', 'discount_each_product', '500')))
    FROM generate_series(1, ${SO_DON}) g`;
  await prisma.$executeRaw`
    INSERT INTO "OrderItem"(id, "orderId", sku, "productName", quantity, "unitPrice", "lineDiscount")
    SELECT 'TK-' || g || '-' || k, 'TK-' || g, 'SKU', 'SP', 1, 50000, CASE WHEN k = 1 THEN 1500 ELSE 500 END
    FROM generate_series(1, ${SO_DON}) g, generate_series(1, 2) k`;
}, 60_000);

afterAll(async () => {
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("computeVoucherBreakdown khi thống kê bảng báo 0 dòng", () => {
  it("vẫn trả đúng số trong vài giây (không nổ bậc ba theo số đơn)", async () => {
    const kq = await computeVoucherBreakdown({ from: new Date(2026, 5, 1), to: new Date(2026, 5, 30) });
    // shop chịu = Σ lineDiscount = 2.000/đơn; sàn tài trợ = thô 2.500 − 2.000 = 500/đơn.
    expect(kq).toEqual({ shopLineLevel: 2_000 * SO_DON, marketplaceFunded: 500 * SO_DON });
  }, 20_000);
});
