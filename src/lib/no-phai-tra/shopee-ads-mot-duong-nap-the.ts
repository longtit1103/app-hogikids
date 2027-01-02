import type { Prisma } from "@/generated/prisma/client";

import { LoiHoSoNo } from "@/lib/no-phai-tra/ho-so-dong-tien-no";
import { prisma } from "@/lib/prisma";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import { khoaDongTienCoHan } from "@/lib/so-quy/khoa-dong-tien-co-han";

/**
 * LUẬT LOẠI TRỪ: nạp Shopee Ads bằng THẺ chỉ có MỘT đường ghi tại một thời điểm.
 *  - Chưa có hồ sơ ví ads trả trước ⇒ khoản chi Shopee Ads ghi tay kèm thẻ (`Expense.cardId`).
 *  - Đã có hồ sơ ví ⇒ "Nạp ví quảng cáo" bằng thẻ (`ADS_TOPUP`), khoản chi không chọn thẻ (ví gánh).
 * Cả hai đều cộng dư nợ thẻ; để mở cùng lúc thì một lần nạp ghi ở hai chỗ là nợ thẻ cộng HAI lần mà không số nào đỏ.
 *
 * Bất biến giữ được: có hồ sơ ví ⇒ không khoản chi Shopee Ads nào mang thẻ từ ngày sau neo. Khoản có thẻ từ trước khi có
 * hồ sơ (ngày ≤ neo) giữ nguyên, vẫn sửa được số tiền/mô tả và gỡ được thẻ.
 */

const NGUON_SHOPEE_ADS = "SHOPEE_ADS";

export const LOI_DA_CO_HO_SO_VI_SHOPEE_ADS =
  "Đã có hồ sơ Ví Shopee Ads: ghi lần nạp bằng thẻ ở Nạp ví quảng cáo, khoản chi không chọn thẻ.";

/** Phần của một khoản chi mà luật này xét. */
export type KhoanChiXetThe = { categoryId: string; adsSource: string | null; cardId: string | null; date: Date };

const MS_MOT_NGAY = 24 * 60 * 60 * 1000;
/** 00:00 giờ VN của ngày SAU ngày neo — neo là số dư CUỐI ngày nên ví gánh từ ngày kế tiếp. */
const dauNgaySauNeo = (ngayNeo: Date) => new Date(new Date(`${khoaNgayVn(ngayNeo)}T00:00:00+07:00`).getTime() + MS_MOT_NGAY);

/**
 * Đã có hồ sơ Ví Shopee Ads chưa, cho form chi phí biết đường nạp nào đang mở. Chỉ hỏi SAU khi bật theo dõi nợ: trước đó
 * "Nạp ví quảng cáo" còn bị từ chối và khoản chi vẫn trừ quỹ như thường.
 */
export async function coHoSoViShopeeAds(): Promise<boolean> {
  return (await prisma.viAdsTraTruoc.count({ where: { nenTang: NGUON_SHOPEE_ADS } })) > 0;
}

/** Khoản chi này có phải lần nạp Shopee Ads bằng thẻ không. */
export function laNapShopeeAdsBangThe(d: KhoanChiXetThe): boolean {
  return d.categoryId === "ads" && d.adsSource === NGUON_SHOPEE_ADS && d.cardId !== null;
}

/**
 * Khoá tư vấn cấp transaction loại trừ "ghi khoản chi Shopee Ads có thẻ" với "dựng hồ sơ ví": mỗi bên đọc bảng của bên
 * kia rồi mới ghi, mà dòng cần khoá thì CHƯA tồn tại ⇒ không khoá dòng được; khoá SHARED của bước bật không chặn hai bên.
 * Gọi NGAY SAU `khoaChiaSeBatNoPhaiTra`, TRƯỚC mọi khoá dòng (khoản vay, thẻ, ví) ở mọi đường ⇒ không có chu trình chờ.
 */
export async function khoaDuongNapTheShopeeAds(tx: Prisma.TransactionClient): Promise<void> {
  await khoaDongTienCoHan(tx, [() => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"nap-the-shopee-ads"}::text))`]);
}

/**
 * Đã có hồ sơ ví ⇒ từ chối khoản chi TRỞ THÀNH lần nạp bằng thẻ (`cu` null = tạo mới / khôi phục), hoặc khoản có thẻ sẵn
 * bị dời ngày qua khỏi ngày neo. Ném `LoiHoSoNo` ở ô thẻ. Đường ghi gọi SAU `khoaDuongNapTheShopeeAds`.
 */
export async function kiemTheKhiCoHoSoViShopeeAds(
  db: Pick<Prisma.TransactionClient, "viAdsTraTruoc">,
  cu: KhoanChiXetThe | null,
  moi: KhoanChiXetThe,
): Promise<void> {
  if (!laNapShopeeAdsBangThe(moi)) return;
  const vi = await db.viAdsTraTruoc.findUnique({ where: { nenTang: NGUON_SHOPEE_ADS }, select: { ngayNeo: true } });
  if (vi === null) return;
  const sauNeo = dauNgaySauNeo(vi.ngayNeo);
  if (cu !== null && laNapShopeeAdsBangThe(cu) && (moi.date < sauNeo || cu.date >= sauNeo)) return;
  throw new LoiHoSoNo(LOI_DA_CO_HO_SO_VI_SHOPEE_ADS, "cardId", "DA_CO_HO_SO_VI_ADS");
}

/**
 * Số khoản chi của nền tảng đang mang thẻ từ ngày sau neo — dựng hồ sơ ví lúc đó là mở đường nạp thứ hai song song với
 * các khoản này. Đường ghi gọi SAU `khoaDuongNapTheShopeeAds`.
 */
export async function demChiAdsCoTheSauNeo(
  db: Pick<Prisma.TransactionClient, "expense">,
  nenTang: string,
  ngayNeo: Date,
): Promise<number> {
  return db.expense.count({
    where: { categoryId: "ads", adsSource: nenTang, cardId: { not: null }, date: { gte: dauNgaySauNeo(ngayNeo) } },
  });
}

/** Câu từ chối dựng hồ sơ ví — tạo mới và khôi phục dùng chung. */
export function cauViVuongChiCoThe(soKhoan: number, ngaySauNeo: string): string {
  return (
    `Đã có ${soKhoan} khoản chi Shopee Ads trừ vào thẻ từ ${ngaySauNeo}: có hồ sơ ví thì lần nạp bằng thẻ phải ghi ở ` +
    "Nạp ví quảng cáo, để cả hai là nợ thẻ cộng hai lần. Bỏ thẻ hoặc xoá các khoản đó trước"
  );
}
