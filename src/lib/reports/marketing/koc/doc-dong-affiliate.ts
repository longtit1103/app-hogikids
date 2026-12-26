/**
 * Dòng đơn KOC TikTok báo cho một tập mã đơn, gom theo mã đơn. SERVER-ONLY.
 *
 * Lọc theo MÃ ĐƠN chứ không theo ngày TikTok ghi: tập đơn do Pancake quyết, lệch ngày giữa hai nguồn không được làm rơi
 * nhãn. Mỗi dòng lấy bản kéo về mới nhất (TikTok chỉnh số hồi tố). Đọc ra để GẮN NHÃN và chọn KOC chính của đơn nhiều KOC;
 * không số tiền nào ở đây được cộng vào tiền của đơn.
 */
import { shopIdsChoVai } from "@/lib/ket-noi/cau-hinh-shop";
import { docDemSan, docTienSan } from "@/lib/marketing/doc-so-san";
import type { DongAffiliate } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { prisma } from "@/lib/prisma";

type Hang = { don_id: string; koc: unknown; loai: unknown; gia: unknown; so_luong: unknown };

const chuoi = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export async function docDongAffiliate(maDon: readonly string[]): Promise<Map<string, DongAffiliate[]>> {
  const ra = new Map<string, DongAffiliate[]>();
  if (maDon.length === 0) return ra;
  const shopIds = await shopIdsChoVai(["tiktokShop"]);
  const hang = await prisma.$queryRaw<Hang[]>`
    SELECT DISTINCT ON ("shopId", "externalId")
      payload->>'_don_id' AS don_id,
      payload->'creator_username' AS koc,
      payload->'content_type' AS loai,
      payload->'price' AS gia,
      payload->'quantity' AS so_luong
    FROM "RawTiktokShopAffiliateOrder"
    WHERE "shopId" = ANY(${shopIds}::text[])
      AND payload->>'_don_id' = ANY(${[...maDon]}::text[])
    ORDER BY "shopId", "externalId", "fetchedAt" DESC, "id" DESC
  `;
  for (const h of hang) {
    const gia = docTienSan(h.gia);
    const soLuong = docDemSan(h.so_luong);
    const dong: DongAffiliate = {
      donId: h.don_id,
      koc: chuoi(h.koc) ?? "",
      loaiNoiDung: chuoi(h.loai),
      giaTri: gia === null || soLuong === null ? null : gia * soLuong,
    };
    const co = ra.get(h.don_id);
    if (co) co.push(dong);
    else ra.set(h.don_id, [dong]);
  }
  return ra;
}
