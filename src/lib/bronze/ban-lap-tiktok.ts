import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

import { TIKTOK_ADS_TYPE } from "./transform-raw-helpers";

/**
 * BẢN LẶP của tiền TikTok Shop — nơi DUY NHẤT định nghĩa luật.
 *
 * TikTok có thể gửi lại một sao kê cũ cùng mọi giao dịch của nó dưới MÃ MỚI (đã gặp thật
 * trên prod). Kho thô khoá theo mã nên giữ cả hai bản, và mọi phép cộng thẳng trên kho thô đếm đôi. Luật nhận bản lặp
 * theo NỘI DUNG, giữ bản vào kho TRƯỚC, ở hai cấp:
 *
 *  - Giao dịch: cùng shop, đơn, giờ tạo, tiền ròng, doanh thu với một mã khác vào kho trước ≥ 1 giờ.
 *  - Sao kê: cùng shop, mốc sao kê, tiền ròng, doanh thu với một mã khác vào kho trước ≥ 1 giờ, và doanh thu ≠ 0.
 *
 * Vì sao sao kê đòi doanh thu ≠ 0: nhiều sao kê chỉ có quảng cáo mang cùng mốc, cùng số tiền là khoản THẬT (prod có
 * nhiều). Khoản quảng cáo lặp vẫn bị bắt ở cấp giao dịch, vì giờ tạo của hai khoản thật luôn khác nhau.
 *
 * Vì sao không so phí / ship / điều chỉnh: TikTok xếp lại tiền giữa các khoản này ở bản gửi lại, tiền ròng thì không đổi.
 *
 * Hàm tính lại từ kho thô mỗi lần, không ghi dấu: dựng lại hay xoá dữ liệu đều ra cùng kết quả. `doiChieuBanLap` so tổng
 * tiền hai cấp — lệch là có ca luật chưa hiểu, phải để người xem.
 *
 * GIỚI HẠN đã biết (prod 24/12/2026: 0 ca):
 *  - Hai cấp cùng khoá theo tiền ròng + doanh thu ⇒ bản gửi lại đổi MỌI khoản tiền thì cả hai cùng không nhận.
 *  - Hai khoản THẬT giống hệt ở hai lượt (hoàn hai lần cùng số tiền, hai sao kê thật cùng mốc cùng tiền) bị coi là lặp:
 *    khoản sau bị bỏ khỏi quyết toán theo đơn / "Tiền đã về" và báo lệch mỗi đêm. Gặp thì phải thêm luật, không gỡ tay được.
 *  - Gửi lại trong vòng 1 giờ (chạy tay sát lượt đêm) không nhận.
 *  - Sao kê CHỈ có quảng cáo gửi lại: khoản quảng cáo bị bắt (Sổ quỹ đúng), dòng sao kê thì không ⇒ báo lệch. Vì vậy
 *    đừng kéo rộng cửa sổ (`tiktokShopManualDays`) về các ngày nhiều quảng cáo khi chưa có cách xử lý ca này.
 */

/** Hai lần vào kho cách nhau ít nhất chừng này mới là hai lượt kéo; sát hơn là cùng lượt ⇒ hai khoản thật. */
export const CACH_LUOT_TOI_THIEU = "1 hour";

/**
 * Một khoản tiền dạng chữ: vắng / rỗng ⇒ 0; sai khuôn ⇒ NULL (không ép kiểu, và NULL không bao giờ là bản lặp — thà
 * giữ dư còn hơn bỏ khoản đọc không ra). `cot` là hằng trong tệp này.
 */
const tien = (cot: "settlement_amount" | "revenue_amount") => Prisma.raw(`CASE
  WHEN COALESCE(${cot}, '') = '' THEN 0
  WHEN ${cot} ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN ${cot}::numeric END`);

const BANG_GIAO_DICH = Prisma.raw(`"RawTiktokShopTransaction"`);

/**
 * MỘT dòng mỗi giao dịch (bản mới nhất) kèm cờ `lap`: "shopId", "externalId", don, loai, tao, rong, doanh_thu, dau, goc_id (bản vào kho đầu tiên cùng nội dung), lap.
 *
 * `nguon`: tên CTE hoặc câu con đã lọc sẵn (vd mọi giao dịch của một đơn), bỏ trống = toàn bảng. TUYỆT ĐỐI không lọc theo
 * mã giao dịch vừa nạp: bản gốc rơi ra ngoài và không bản nào còn là bản lặp.
 *
 * Rút trường bằng MỘT lượt `jsonb_to_record` (đo 20.000 dòng ~2,3 KB: 77 ms, năm lần `->>` là 320 ms) và rút TRƯỚC khi
 * sắp xếp: kéo cả `payload` qua bước sort là tràn bộ nhớ sort.
 */
export function giaoDichTiktokSql(nguon: Prisma.Sql = BANG_GIAO_DICH): Prisma.Sql {
  return Prisma.sql`
    SELECT "shopId", "externalId", don, loai, tao, rong, doanh_thu, dau, first_value("externalId") OVER goc AS goc_id,
      COALESCE(dau >= first_value(dau) OVER goc + ${CACH_LUOT_TOI_THIEU}::interval
        AND tao IS NOT NULL AND (rong <> 0 OR doanh_thu <> 0) AND rong IS NOT NULL AND doanh_thu IS NOT NULL, false) AS lap
    FROM (
      SELECT DISTINCT ON ("shopId", "externalId") "shopId", "externalId", don, loai, tao, rong, doanh_thu,
        min("fetchedAt") OVER (PARTITION BY "shopId", "externalId") AS dau
      FROM (
        SELECT t."id", t."shopId", t."externalId", t."fetchedAt", NULLIF(r.order_id, '') AS don, r."type" AS loai,
          r.order_create_time AS tao, ${tien("settlement_amount")} AS rong, ${tien("revenue_amount")} AS doanh_thu
        FROM ${nguon} t, LATERAL jsonb_to_record(t.payload)
          AS r(order_id text, "type" text, order_create_time text, settlement_amount text, revenue_amount text)
      ) tho
      ORDER BY "shopId", "externalId", "fetchedAt" DESC, "id" DESC
    ) moi_nhat
    WINDOW goc AS (PARTITION BY "shopId", don, tao, rong, doanh_thu ORDER BY dau, "externalId")`;
}

/** Câu con trả các `"externalId"` giao dịch LẶP — cho bộ đọc cần cả `payload`. `nguon` như `giaoDichTiktokSql`. */
export function maGiaoDichLapSql(nguon?: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`SELECT "externalId" FROM (${giaoDichTiktokSql(nguon)}) gd WHERE lap`;
}

/**
 * Câu con trả khoản QUẢNG CÁO trừ ví lặp: `"externalId"`, `"gocId"`. CHỈ so quảng cáo với quảng cáo (mã từng có `type`
 * quảng cáo ở bất kỳ phiên bản nào — cùng cách nhận với `latestAdsPayloads`): bản gốc mà bước dựng không nhận ra là quảng
 * cáo thì không nằm trong Silver, bỏ bản mới theo nó là mất trắng khoản đó khỏi Sổ quỹ.
 */
export function quangCaoLapSql(): Prisma.Sql {
  const nguon = Prisma.sql`(SELECT * FROM "RawTiktokShopTransaction" WHERE ("shopId", "externalId") IN (
    SELECT "shopId", "externalId" FROM "RawTiktokShopTransaction" WHERE payload->>'type' = ${TIKTOK_ADS_TYPE}))`;
  return Prisma.sql`SELECT "externalId", goc_id AS "gocId" FROM (${giaoDichTiktokSql(nguon)}) gd WHERE lap`;
}

/**
 * Câu con trả sao kê LẶP: `"externalId"`, `"gocId"` (bản được giữ), `rong`. Bản gốc phải ĐÃ CHỐT (`SETTLED`): gốc còn
 * dở mà bỏ bản mới đã chốt thì ô "Còn ở ví" mất trọn sao kê đó ⇒ giữ cả hai, `doiChieuBanLap` báo lệch.
 */
export function saoKeLapSql(): Prisma.Sql {
  return Prisma.sql`
    SELECT "externalId", "gocId", rong FROM (
      SELECT *, first_value("externalId") OVER goc AS "gocId", first_value(dau) OVER goc AS goc_dau,
        first_value(trang_thai) OVER goc AS goc_trang_thai
      FROM (
        SELECT DISTINCT ON (t."shopId", t."externalId") t."shopId", t."externalId", r.statement_time AS moc,
          r.payment_status AS trang_thai, ${tien("settlement_amount")} AS rong, ${tien("revenue_amount")} AS doanh_thu,
          min(t."fetchedAt") OVER (PARTITION BY t."shopId", t."externalId") AS dau
        FROM "RawTiktokShopStatement" t, LATERAL jsonb_to_record(t.payload)
          AS r(statement_time text, payment_status text, settlement_amount text, revenue_amount text)
        ORDER BY t."shopId", t."externalId", t."fetchedAt" DESC, t."id" DESC
      ) moi_nhat
      WINDOW goc AS (PARTITION BY "shopId", moc, rong, doanh_thu ORDER BY dau, "externalId")
    ) sk
    WHERE dau >= goc_dau + ${CACH_LUOT_TOI_THIEU}::interval
      AND moc IS NOT NULL AND rong IS NOT NULL AND doanh_thu <> 0 AND goc_trang_thai = 'SETTLED'`;
}

export type DoiChieuBanLap = {
  soSaoKe: number;
  tienSaoKe: number;
  soGiaoDich: number;
  tienGiaoDich: number;
  /** Tổng tiền ròng bản lặp ở hai cấp bằng nhau. */
  khop: boolean;
};

/** So tổng tiền ròng bản lặp ở cấp sao kê với cấp giao dịch, toàn kho thô. CHỈ ĐỌC. `db`: truyền `tx` khi đang trong transaction. */
export async function doiChieuBanLap(db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma): Promise<DoiChieuBanLap> {
  const [r] = await db.$queryRaw<{ so_sk: number; tien_sk: string; so_gd: number; tien_gd: string }[]>`
    SELECT sk.*, gd.* FROM
      (SELECT count(*)::int AS so_sk, COALESCE(SUM(rong), 0)::text AS tien_sk FROM (${saoKeLapSql()}) a) sk,
      (SELECT count(*)::int AS so_gd, COALESCE(SUM(rong), 0)::text AS tien_gd FROM (${giaoDichTiktokSql()}) b WHERE lap) gd`;
  const [tienSaoKe, tienGiaoDich] = [Math.round(Number(r.tien_sk)), Math.round(Number(r.tien_gd))];
  return { soSaoKe: r.so_sk, tienSaoKe, soGiaoDich: r.so_gd, tienGiaoDich, khop: tienSaoKe === tienGiaoDich };
}
