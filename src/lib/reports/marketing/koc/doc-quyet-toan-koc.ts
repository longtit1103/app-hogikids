/**
 * Số TikTok quyết toán cho NHIỀU đơn trong MỘT truy vấn — chỉ để xem cạnh lãi, KHÔNG BAO GIỜ cộng vào lãi. SERVER-ONLY.
 *
 * Cùng luật với `layQuyetToanDon` (`tiktok-quyet-toan-don.ts`): bản mới nhất mỗi giao dịch, bỏ giao dịch TikTok gửi lại dưới mã mới, cộng dồn mọi giao dịch của đơn,
 * nhận loại `ORDER` hoặc bản thiếu `type`, chuỗi tiền dị tính 0. Đơn chưa có giao dịch nào thì vắng khỏi Map — "chưa quyết
 * toán" khác với 0. Dấu giữ như TikTok gửi: khoản trừ là số âm.
 */
import { Prisma } from "@/generated/prisma/client";
import { maGiaoDichLapSql } from "@/lib/bronze/ban-lap-tiktok";
import type { QuyetToanDonHoan } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { prisma } from "@/lib/prisma";

const SO_HOP_LE = "^-?[0-9]+(\\.[0-9]+)?$";

/** Một khoản tiền dạng chữ của payload; soi khuôn trước khi ép kiểu để một giá trị dị không làm văng cả câu. */
const khoan = (ten: string) =>
  Prisma.sql`COALESCE(SUM(CASE WHEN payload->>${ten} ~ ${SO_HOP_LE} THEN (payload->>${ten})::numeric END), 0)::text`;

const KHOA_HOA_HONG = ["affiliate_commission_amount", "affiliate_ads_commission_amount"] as const;

function soTien(v: unknown): number {
  const chu = typeof v === "number" ? String(v) : v;
  return typeof chu === "string" && new RegExp(SO_HOP_LE).test(chu) ? Number(chu) : 0;
}

/**
 * Σ khoá `ten` ở tầng NÔNG NHẤT có khoá đó trong một giao dịch, bỏ mọi bản ở tầng sâu hơn.
 *
 * Chưa có tài liệu nào ghi khoản này nằm ở tầng nào của giao dịch nên phải tìm theo tên khoá; cộng mọi chỗ tìm thấy thì
 * ngày TikTok lặp nó ở tầng con (từng nhóm phí, từng sản phẩm) là hoa hồng gấp đôi. Đo 24/12/2026 trên đơn hoàn của KOC
 * thì chưa bị lặp — luật này chặn trước.
 */
function hoaHongTangNong(giaoDich: unknown, ten: string): number {
  let tang: object[] = [giaoDich].filter((x) => typeof x === "object" && x !== null);
  while (tang.length > 0) {
    const co = tang.filter((x) => Object.hasOwn(x, ten));
    if (co.length > 0) return co.reduce((s, x) => s + soTien((x as Record<string, unknown>)[ten]), 0);
    tang = tang.flatMap((x) => Object.values(x).filter((v): v is object => typeof v === "object" && v !== null));
  }
  return 0;
}

type Hang = { don_id: string; doanh_thu: string; phi: string; ship: string; dieu_chinh: string; giao_dich: unknown[] };

export async function docQuyetToanKoc(maDon: readonly string[]): Promise<Map<string, QuyetToanDonHoan>> {
  if (maDon.length === 0) return new Map();
  const hang = await prisma.$queryRaw<Hang[]>`
    WITH cua_don AS (
      SELECT * FROM "RawTiktokShopTransaction" WHERE payload->>'order_id' = ANY(${[...maDon]}::text[])
    ),
    moi_nhat AS (
      SELECT DISTINCT ON ("shopId", "externalId") payload
      FROM cua_don
      -- TikTok có lúc gửi lại sao kê cũ dưới MÃ MỚI: cùng một lần bán nằm trong kho hai mã, chỉ giữ bản vào kho trước.
      WHERE "externalId" NOT IN (${maGiaoDichLapSql(Prisma.raw("cua_don"))})
      ORDER BY "shopId", "externalId", "fetchedAt" DESC, "id" DESC
    )
    SELECT
      payload->>'order_id' AS don_id,
      ${khoan("revenue_amount")} AS doanh_thu,
      ${khoan("fee_tax_amount")} AS phi,
      ${khoan("shipping_cost_amount")} AS ship,
      ${khoan("adjustment_amount")} AS dieu_chinh,
      jsonb_agg(payload) AS giao_dich
    FROM moi_nhat
    WHERE payload->>'type' = 'ORDER' OR payload->>'type' IS NULL
    GROUP BY 1
  `;
  const so = (v: string) => Math.round(Number(v));
  return new Map(
    hang.map((h) => {
      const [doanhThu, phi, ship] = [so(h.doanh_thu), so(h.phi), so(h.ship)];
      // `before_pit` là CÙNG khoản đó trước thuế, không nằm trong danh sách khoá: cộng thêm là đếm hai lần.
      const hoaHong = Math.round(h.giao_dich.reduce<number>((s, g) => s + KHOA_HOA_HONG.reduce((t, k) => t + hoaHongTangNong(g, k), 0), 0));
      return [h.don_id, { doanhThu, phi, hoaHong, ship, rong: doanhThu + phi + ship + so(h.dieu_chinh) }];
    }),
  );
}
