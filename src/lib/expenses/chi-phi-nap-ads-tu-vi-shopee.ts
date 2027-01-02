import type { Prisma } from "@/generated/prisma/client";

/**
 * Chi phí quảng cáo Shopee NẠP THẲNG TỪ VÍ BÁN HÀNG — nhận diện DUY NHẤT bằng tiền tố `Expense.refId`.
 *
 * Shopee trừ tiền nạp quảng cáo ngay trong ví bán hàng, trước khi tiền về ngân hàng. Quỹ chỉ nhận tiền lúc RÚT ví
 * (`ShopeeSettlement` WITHDRAWAL) nên phần này CHƯA BAO GIỜ vào quỹ: chi phí vẫn phải vào Lãi/Lỗ và Sổ chi phí, nhưng
 * TUYỆT ĐỐI không trừ quỹ, không cộng nợ thẻ (kể cả khi SHOPEE_ADS được gắn thẻ), không trừ ví `ViAdsTraTruoc`.
 *
 * Module THUẦN (chỉ kiểu Prisma): mọi nơi ghi, lọc, đếm dòng này dùng chung ba thứ dưới đây, không tự viết tiền tố.
 */

/** Dấu phân loại gắn vào dòng ví (payload kho thô). Dòng thường KHÔNG có field `phanLoai`. */
export const PHAN_LOAI_NAP_ADS = "NAP_ADS";

/** Tiền tố khoá `Expense.refId`; phần sau là `externalId` của dòng ví. Đổi là mất dấu mọi dòng đã ghi. */
export const TIEN_TO_REF_NAP_ADS_VI_SHOPEE = "SHOPEE_VI:";

export function refIdNapAdsViShopee(externalId: string): string {
  return `${TIEN_TO_REF_NAP_ADS_VI_SHOPEE}${externalId}`;
}

/** Dòng chi phí này có phải tiền nạp quảng cáo trừ từ ví Shopee không. */
export function laChiPhiNapAdsViShopee(dong: { refId: string | null }): boolean {
  return dong.refId !== null && dong.refId.startsWith(TIEN_TO_REF_NAP_ADS_VI_SHOPEE);
}

/**
 * `where` "KHÔNG phải tiền nạp quảng cáo từ ví Shopee" — ghép vào `AND` của truy vấn `Expense`.
 * Vế `refId: null` BẮT BUỘC: SQL ba trị cho `NOT (NULL LIKE …)` = NULL ⇒ thiếu nó là mọi khoản nhập tay (refId rỗng)
 * bị loại oan khỏi quỹ.
 */
export const KHONG_PHAI_NAP_ADS_VI_SHOPEE = {
  OR: [{ refId: null }, { NOT: { refId: { startsWith: TIEN_TO_REF_NAP_ADS_VI_SHOPEE } } }],
} satisfies Prisma.ExpenseWhereInput;
