import { endOfDay } from "date-fns";

import { Prisma } from "@/generated/prisma/client";
import { giaoDichTiktokSql } from "@/lib/bronze/ban-lap-tiktok";
import type { DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";

/**
 * PHÍ ĐƠN HOÀN PANCAKE GHI NHẦM (TikTok) — nơi DUY NHẤT định nghĩa luật nhận.
 *
 * Lãi/Lỗ trừ `Order.returnedFee` = `returned_fee` của Pancake, đúng ra là phí sàn giữ lại. Đôi khi Pancake lấy nhầm TIỀN
 * HÀNG TikTok trừ lại ở giao dịch hoàn làm phí ⇒ mỗi đơn bị trừ oan cả tiền hàng (đã gặp thật trên prod).
 * CHỈ CẢNH BÁO: không sửa `returnedFee`, không đổi số nào của Lãi/Lỗ (phí của Lãi/Lỗ chỉ lấy từ Pancake).
 *
 * Luật cố ý HẸP, đủ cả ba điều kiện:
 *  1. đơn TikTok RETURNED đã hoàn hết (Σ doanh thu TikTok = 0) — khi đó phí thật đúng bằng số ròng TikTok đã trừ;
 *  2. phí app đang trừ BẰNG ĐÚNG tiền ròng của một giao dịch hoàn (doanh thu âm);
 *  3. phí đó lớn hơn phí thật.
 * Đơn chỉ có giao dịch hoàn (TikTok chưa từng trả tiền) thỏa 2 nhưng không thỏa 3, nên không báo nhầm.
 */

export type DonPhiHoanGhiNham = {
  id: string;
  code: string;
  /** Mã đơn TikTok — `code` có thể trùng giữa hai đơn. */
  pancakeId: string;
  /** `returnedFee` Lãi/Lỗ đang trừ. */
  phiApp: number;
  /** Phí TikTok giữ thật; TikTok không giữ đồng nào ⇒ 0. */
  phiThat: number;
  /** phiApp − phiThat, luôn dương. */
  truThua: number;
};

async function doc(where: Prisma.OrderWhereInput): Promise<DonPhiHoanGhiNham[]> {
  const don = await prisma.order.findMany({
    where: { AND: [where, { channelId: "tiktok", status: "RETURNED", returnedFee: { gt: 0 } }] },
    select: { id: true, code: true, pancakeId: true, returnedFee: true },
  });
  if (don.length === 0) return [];
  const ma = don.map((d) => d.pancakeId);
  const rows = await prisma.$queryRaw<{ id: string; phi_that: bigint }[]>`
    SELECT o.id, (-SUM(gd.rong))::bigint AS phi_that
    FROM "Order" o
    JOIN (${giaoDichTiktokSql(Prisma.sql`(SELECT * FROM "RawTiktokShopTransaction" WHERE payload->>'order_id' = ANY(${ma}))`)}) gd
      ON gd.don = o."pancakeId"
    WHERE o.id = ANY(${don.map((d) => d.id)}) AND NOT gd.lap AND (gd.loai = 'ORDER' OR gd.loai IS NULL)
    GROUP BY o.id, o."returnedFee"
    HAVING SUM(gd.doanh_thu) = 0
      AND BOOL_OR(gd.doanh_thu < 0 AND -gd.rong = o."returnedFee")
      AND o."returnedFee" > -SUM(gd.rong)`;
  const theoId = new Map(rows.map((r) => [r.id, Math.max(0, Number(r.phi_that))]));
  return don
    .flatMap((d) => {
      const phiThat = theoId.get(d.id);
      if (phiThat === undefined) return [];
      return [{ id: d.id, code: d.code, pancakeId: d.pancakeId, phiApp: d.returnedFee, phiThat, truThua: d.returnedFee - phiThat }];
    })
    .sort((a, b) => b.truThua - a.truThua);
}

/** Mọi đơn ĐẶT trong kỳ (cùng trục với Lãi/Lỗ), trừ oan nhiều nhất trước. */
export function phiHoanGhiNhamTrongKy(range: DateRange): Promise<DonPhiHoanGhiNham[]> {
  return doc({ orderedAt: { gte: range.from, lte: endOfDay(range.to) } });
}

/** Một đơn cho khung chi tiết. Lỗi đọc kho thô ⇒ null, khung đơn vẫn mở được. */
export async function phiHoanGhiNhamCuaDon(don: { id: string; status: string; channelId: string }): Promise<DonPhiHoanGhiNham | null> {
  if (don.status !== "RETURNED" || don.channelId !== "tiktok") return null;
  try {
    return (await doc({ id: don.id }))[0] ?? null;
  } catch (e) {
    console.error("[don-hang] không kiểm được phí hoàn ghi nhầm — ẩn cảnh báo", e);
    return null;
  }
}
