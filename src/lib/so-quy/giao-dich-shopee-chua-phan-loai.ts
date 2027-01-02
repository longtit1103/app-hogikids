import type { Prisma } from "@/generated/prisma/client";

import { PHAN_LOAI_NAP_ADS } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import { prisma } from "@/lib/prisma";

/**
 * Giao dịch ví Shopee loại `OTHER` mà app CHƯA hiểu là gì — cảnh báo ở thẻ Quỹ và ô "Tiền đã về".
 *
 * Dòng nạp quảng cáo cũng mang `type = "OTHER"` (loại nằm trong khoá tổng hợp nên không đổi được) nhưng đã phân loại
 * xong: dấu nằm ở `raw.phanLoai`. Đếm bằng HIỆU (mọi OTHER − nạp quảng cáo) thay vì `NOT raw.phanLoai = …`: dòng thường
 * không có khoá `phanLoai` (hoặc `raw` NULL) cho so sánh NULL, phủ định vẫn NULL ⇒ đúng những dòng cần cảnh báo biến mất.
 */
export type GiaoDichShopeeChuaPhanLoai = {
  soDong: number;
  /** Σ có dấu. */
  tong: number;
  /** Mọi dòng `OTHER`, kể cả nạp quảng cáo — chỉ để hỏi "kỳ này có dữ liệu ví chưa". */
  soDongOther: number;
  /** Tiền nạp quảng cáo trừ từ ví, số DƯƠNG. */
  napAds: number;
};

export async function demGiaoDichShopeeChuaPhanLoai(
  txnTime?: Prisma.DateTimeFilter,
): Promise<GiaoDichShopeeChuaPhanLoai> {
  const other: Prisma.ShopeeSettlementWhereInput = { type: "OTHER", ...(txnTime === undefined ? {} : { txnTime }) };
  const [moiOther, napAds] = await Promise.all([
    prisma.shopeeSettlement.aggregate({ where: other, _count: true, _sum: { amount: true } }),
    prisma.shopeeSettlement.aggregate({
      where: { ...other, raw: { path: ["phanLoai"], equals: PHAN_LOAI_NAP_ADS } },
      _count: true,
      _sum: { amount: true },
    }),
  ]);
  return {
    soDong: moiOther._count - napAds._count,
    tong: (moiOther._sum.amount ?? 0) - (napAds._sum.amount ?? 0),
    soDongOther: moiOther._count,
    napAds: 0 - (napAds._sum.amount ?? 0),
  };
}
