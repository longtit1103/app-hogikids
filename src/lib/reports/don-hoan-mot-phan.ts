import { endOfDay } from "date-fns";

import { Prisma } from "@/generated/prisma/client";
import { giaoDichTiktokSql } from "@/lib/bronze/ban-lap-tiktok";
import type { DateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";

/**
 * ĐƠN TIKTOK HOÀN MỘT PHẦN — nơi DUY NHẤT định nghĩa luật nhận.
 *
 * Pancake chỉ có MỘT trạng thái cho cả đơn: khách trả một món trong đơn nhiều món thì cả đơn thành "hoàn", và Lãi/Lỗ
 * loại trọn doanh thu dù TikTok vẫn trả shop tiền phần khách giữ. Ở đây chỉ GẮN NHÃN và ước số tiền để người đọc biết;
 * TUYỆT ĐỐI không sửa `Order.status`, không cộng số TikTok quyết toán vào Lãi/Lỗ (số quyết toán chỉ để đối chiếu).
 *
 * Luật: đơn kênh TikTok đang RETURNED, và đủ hai điều kiện
 *  1. có phiếu hoàn đã xong (`completed`, không tính yêu cầu HỦY đơn) — chưa xong thì TikTok thường trả trước rồi trừ
 *     lại, chưa kết luận được;
 *  2. 0 < Σ doanh thu TikTok < tiền hàng − voucher. Bằng 0 là hoàn hết; còn đủ là TikTok chưa trừ lại đồng nào.
 *
 * Kênh khác không nhận được: ví Shopee không có doanh thu theo đơn.
 */

type DonHoan = { id: string; pancakeId: string; thuan: number; returnedFee: number };
type MotPhan = DonHoan & { doanhThu: number; tienRong: number };

async function docMotPhan(where: Prisma.OrderWhereInput): Promise<MotPhan[]> {
  const don = await prisma.order.findMany({
    where: { AND: [where, { channelId: "tiktok", status: "RETURNED" }] },
    select: { id: true, pancakeId: true, itemsTotal: true, discount: true, returnedFee: true },
  });
  // Trang không có đơn hoàn TikTok nào ⇒ không quét kho thô.
  if (don.length === 0) return [];
  const ma = don.map((d) => d.pancakeId);
  const rows = await prisma.$queryRaw<{ ma: string; doanh_thu: bigint; tien_rong: bigint }[]>`
    WITH phieu_xong AS (
      SELECT DISTINCT ma FROM (
        SELECT DISTINCT ON ("shopId", "externalId") payload->>'original_order' AS ma, payload->>'type' AS loai, payload->>'status' AS tt
        FROM "RawPancakeReverseOrder"
        WHERE payload->>'original_order' = ANY(${ma})
        ORDER BY "shopId", "externalId", "fetchedAt" DESC, "id" DESC
      ) p
      WHERE tt = 'completed' AND loai IS DISTINCT FROM 'cancel_request'
    )
    SELECT don AS ma, COALESCE(SUM(doanh_thu), 0)::bigint AS doanh_thu, COALESCE(SUM(rong), 0)::bigint AS tien_rong
    FROM (${giaoDichTiktokSql(Prisma.sql`(SELECT * FROM "RawTiktokShopTransaction" WHERE payload->>'order_id' = ANY(${ma}))`)}) gd
    -- Bản bắn lại có thể rớt trường type; giao dịch quảng cáo không có order_id nên không lọt vào đây.
    WHERE NOT lap AND (loai = 'ORDER' OR loai IS NULL) AND don IN (SELECT ma FROM phieu_xong)
    GROUP BY 1`;
  const theoMa = new Map(rows.map((r) => [r.ma, r]));
  return don.flatMap((d) => {
    const r = theoMa.get(d.pancakeId);
    const doanhThu = Number(r?.doanh_thu ?? 0);
    const thuan = d.itemsTotal - d.discount;
    if (!r || doanhThu <= 0 || doanhThu >= thuan) return [];
    return [{ id: d.id, pancakeId: d.pancakeId, thuan, returnedFee: d.returnedFee, doanhThu, tienRong: Number(r.tien_rong) }];
  });
}

/** `Order.id` của các đơn hoàn một phần trong danh sách đưa vào (đơn nào không phải thì bỏ qua). Không mang giá vốn. */
export async function idDonHoanMotPhan(ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  return new Set((await docMotPhan({ id: { in: [...ids] } })).map((d) => d.id));
}

/** Nhãn cho danh sách đã đọc: chỉ hỏi đơn hoàn TikTok; lỗi đọc kho thô ⇒ không nhãn, danh sách đơn vẫn hiện. */
export async function idHoanMotPhanCuaDanhSach(
  don: readonly { id: string; status: string; channelId: string }[],
): Promise<ReadonlySet<string>> {
  try {
    return await idDonHoanMotPhan(don.filter((d) => d.status === "RETURNED" && d.channelId === "tiktok").map((d) => d.id));
  } catch (e) {
    console.error("[don-hang] không đọc được đơn hoàn một phần — ẩn nhãn", e);
    return new Set();
  }
}

export type LaiChuaTinhHoanMotPhan = {
  soDon: number;
  /** Ước tính, có dấu: tiền ròng TikTok + phí hoàn Lãi/Lỗ đang trừ − giá vốn phần khách giữ. */
  soTien: number;
  /** Đơn có dòng hàng chưa có giá vốn ⇒ số ước tính đang cao hơn thật. */
  soDonThieuGiaVon: number;
};

/**
 * Phần lãi mà Lãi/Lỗ của kỳ CHƯA gồm do đơn hoàn một phần. Cùng trục ngày đặt và cùng giá vốn hiện hành với Lãi/Lỗ.
 *
 * Giá vốn phần khách giữ = giá vốn cả đơn × (doanh thu TikTok giữ lại ÷ tiền hàng sau voucher). Là ƯỚC TÍNH: Pancake đánh
 * dấu hoàn cho mọi món nên không biết khách giữ món nào.
 */
export async function laiChuaTinhHoanMotPhan(range: DateRange): Promise<LaiChuaTinhHoanMotPhan> {
  const don = await docMotPhan({ orderedAt: { gte: range.from, lte: endOfDay(range.to) } });
  if (don.length === 0) return { soDon: 0, soTien: 0, soDonThieuGiaVon: 0 };
  const hang = await prisma.orderItem.findMany({
    where: { orderId: { in: don.map((d) => d.id) } },
    select: { orderId: true, quantity: true, variant: { select: { costPrice: true } } },
  });
  const giaVon = new Map<string, number>();
  const thieu = new Set<string>();
  for (const h of hang) {
    const gia = h.variant?.costPrice ?? 0;
    if (gia === 0) thieu.add(h.orderId);
    giaVon.set(h.orderId, (giaVon.get(h.orderId) ?? 0) + h.quantity * gia);
  }
  const soTien = don.reduce(
    (s, d) => s + d.tienRong + d.returnedFee - ((giaVon.get(d.id) ?? 0) * d.doanhThu) / d.thuan,
    0,
  );
  return { soDon: don.length, soTien: Math.round(soTien), soDonThieuGiaVon: thieu.size };
}
