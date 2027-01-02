import { format } from "date-fns";

import { thuTuPhienBan } from "@/lib/bronze/transform-raw-helpers";
import type { DateRange } from "@/lib/date-range";
import { TIEN_TO_REF_NAP_ADS_VI_SHOPEE } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import { prisma } from "@/lib/prisma";

import type { HangChi, HangChiSo, HangDonTiktok } from "./quang-cao-chien-dich-kieu-du-lieu";

/**
 * Ba truy vấn SQL thô của bảng hiệu quả quảng cáo theo chiến dịch. Mỗi hàm trả thẳng PrismaPromise
 * (KHÔNG bọc async) để người gọi chạy chúng trong một `Promise.all` đúng thứ tự khai báo.
 * `to` là `endOfDay(range.to)` do người gọi tính một lần, dùng chung cả ba.
 */

/** Chi tiêu ads theo (chiến dịch, nguồn) từ sổ chi phí — tiền duy nhất của bảng, đã gồm VAT. */
export function truyVanChiTieuAds(range: DateRange, to: Date) {
  return prisma.$queryRaw<HangChi[]>`
      SELECT
        -- Mảnh CUỐI, không phải mảnh thứ 3 — khuôn auction có 4 mảnh (xem docblock).
        -- Nạp quảng cáo từ ví Shopee không có chiến dịch: khoá là giao dịch ví, lấy mảnh cuối là bịa ra mã.
        CASE WHEN "refId" LIKE ${`${TIEN_TO_REF_NAP_ADS_VI_SHOPEE}%`} THEN NULL
          ELSE NULLIF(substring("refId" from '([^:]+)$'), '') END AS campaign_id,
        -- Tên chiến dịch: Expense.description giữ nguyên tên sàn đặt. Một campaignId
        -- về lý thuyết có thể đổi tên giữa kỳ ⇒ lấy tên của dòng MỚI NHẤT. Thêm
        -- description làm chốt phụ để hai dòng cùng ngày không cho kết quả tuỳ ý.
        (array_agg(description ORDER BY date DESC, description))[1] AS ten,
        COALESCE("adsSource", 'KHAC')           AS nguon,
        SUM(amount)::bigint                     AS chi_tieu,
        COUNT(*)::int                           AS so_dong
      FROM "Expense"
      WHERE "categoryId" = 'ads'
        AND date >= ${range.from}
        AND date <= ${to}
      GROUP BY 1, 3
  `;
}

/** Hiển thị/click theo chiến dịch từ Bronze Meta (bản mới nhất mỗi khoá gốc) — nguồn DUY NHẤT có chúng. */
export function truyVanChiSoMeta(range: DateRange, to: Date) {
  return prisma.$queryRaw<HangChiSo[]>`
      WITH moi_nhat AS (
        -- Bronze khử trùng theo NỘI DUNG nên Meta gửi lại cùng (ngày, chiến dịch)
        -- với số đã chốt lại là THÊM DÒNG chứ không đè. Cộng thẳng ⇒ hiển thị/click
        -- phồng lên. Giữ đúng một bản mới nhất cho mỗi khoá gốc.
        SELECT DISTINCT ON ("shopId", "externalId") payload
        FROM "RawMetaAdsReport"
        -- So bằng CHUỖI "YYYY-MM-DD" tính sẵn theo giờ VN, KHÔNG ép kiểu Date sang
        -- ::date trong SQL: phép ép đó dịch theo GUC TimeZone của session Postgres,
        -- mà prod đang là UTC (đo 2026-08-18) ⇒ mốc 01/05 00:00+07 thành 2026-04-30, kéo thêm
        -- MỘT NGÀY vào đầu kỳ ⇒ hiển thị/click phồng lên, CPM/CPC rẻ đi mà không
        -- có dấu hiệu gì. Chuỗi ISO so đúng thứ tự từ điển nên so trực tiếp là an toàn.
        WHERE payload->>'date_start' >= ${format(range.from, "yyyy-MM-dd")}
          AND payload->>'date_start' <= ${format(to, "yyyy-MM-dd")}
        -- Thứ tự phiên bản CHUNG với lượt dựng lại (mốc lần thấy cuối, rồi id): Meta trả lại
        -- đúng số cũ sau một lần chỉnh (A, B, A) thì bản đứng đầu là A như nguồn, không kẹt ở B.
        ORDER BY "shopId", "externalId", ${thuTuPhienBan("RawMetaAdsReport")}
      )
      SELECT
        payload->>'campaign_id' AS campaign_id,
        -- Số trong payload Meta là CHUỖI; giá trị dị làm văng cả truy vấn mà hàm
        -- này chạy trong Promise.all của trang /kenh ⇒ lọc regex trước khi ép kiểu.
        SUM(CASE WHEN payload->>'impressions' ~ '^[0-9]+$' THEN (payload->>'impressions')::numeric ELSE 0 END)::bigint AS hien_thi,
        SUM(CASE WHEN payload->>'clicks'      ~ '^[0-9]+$' THEN (payload->>'clicks')::numeric      ELSE 0 END)::bigint AS click
      FROM moi_nhat
      WHERE payload->>'campaign_id' IS NOT NULL
      GROUP BY 1
  `;
}

/** Đơn/GMV/chi sàn báo của TikTok GMV Max theo chiến dịch — nối sổ chi phí với Bronze theo (chiến dịch, ngày). */
export function truyVanDonTiktokGmvMax(range: DateRange, to: Date) {
  return prisma.$queryRaw<HangDonTiktok[]>`
      WITH gmv_chi AS (
        -- Phía TIỀN, đi theo TỪNG NGÀY: chỉ dòng sổ GMV Max — khuôn refId 3 mảnh
        -- "TIKTOK_ADS:{ngày}:{campaignId}"; dòng auction mang infix 'auction:' nên không
        -- khớp mẫu. Ngày lấy từ CHÍNH refId (chuỗi n8n sinh, khớp từng byte với khoá
        -- Bronze), KHÔNG đi qua cột date — né mọi phép đổi múi giờ.
        --
        -- Vì sao phải theo ngày chứ không gom thẳng theo campaign (review đối kháng 21/08
        -- xác nhận cả hai lỗ): (a) campaign chạy CẢ auction lẫn GMV Max thì chiTieu tổng
        -- gộp 2 loại nhưng orders chỉ có ở GMV Max — chia tổng là CPO thổi phồng câm;
        -- (b) ngày sổ CÓ tiền mà Bronze KHÔNG có dòng (land best-effort hỏng lẻ — ca
        -- "ads mồ côi" demAdsMoCoi đã mô hình hoá) thì tổng đơn cộng THIẾU mà không có
        -- tín hiệu. Join theo (campaign, ngày) từ phía sổ đóng cả hai: tử số CPO là
        -- chi_gmv riêng, ngày nào sổ có mà Bronze thiếu orders hợp lệ thì so_ngay_thieu
        -- bắt được ⇒ lớp trên trả null.
        SELECT
          substring("refId" from '^TIKTOK_ADS:([0-9]{4}-[0-9]{2}-[0-9]{2}):') AS ngay,
          NULLIF(substring("refId" from '([^:]+)$'), '') AS campaign_id,
          SUM(amount)::bigint AS chi_gmv
        FROM "Expense"
        WHERE "categoryId" = 'ads'
          AND "adsSource" = 'TIKTOK_ADS'
          AND "refId" ~ '^TIKTOK_ADS:[0-9]{4}-[0-9]{2}-[0-9]{2}:'
          AND date >= ${range.from}
          AND date <= ${to}
        GROUP BY 1, 2
      ),
      don_bronze AS (
        -- Cùng khuôn khử-bắn-lại với query Meta ở trên: Bronze khử trùng theo NỘI DUNG,
        -- payload giàu metric hơn (thêm key orders từ 21/08) land BẢN MỚI cùng khoá
        -- (externalId = campaign_id:ngày) — giữ đúng một bản mới nhất cho mỗi khoá gốc.
        -- CHỈ GMV Max (khoá trần): dòng auction xin bộ metric khác, không bao giờ có orders.
        -- So chuỗi ngày ISO, KHÔNG ép ::date — cùng lý do bẫy GUC TimeZone của query Meta;
        -- stat_time_day có thể mang giờ ("YYYY-MM-DD 00:00:00") ⇒ left(...,10), cùng phép
        -- cắt với idExpr của streams.ts.
        SELECT DISTINCT ON ("shopId", "externalId")
          payload->'dimensions'->>'campaign_id' AS campaign_id,
          left(payload->'dimensions'->>'stat_time_day', 10) AS ngay,
          payload->'metrics'->>'orders' AS orders_tho,
          -- Từ 25/08 (spec §5.4). Bản land TRƯỚC ngày đó KHÔNG có 2 key này ⇒ cột NULL ⇒ rơi vào
          -- so_ngay_thieu_gmv ⇒ lớp trên trả null. Đúng cách metric orders đã đi từ 22/06.
          payload->'metrics'->>'gross_revenue' AS gmv_tho,
          -- Mẫu số ROI: chi CHƯA VAT do CHÍNH sàn báo (không phải tiền sổ đã +VAT).
          payload->'metrics'->>'cost' AS chi_san_tho,
          -- ĐỊNH NGHĨA DUY NHẤT của "ngày đọc được số sàn": phải có CẢ tử LẪN mẫu. Kẹp mỗi một vế là
          -- hở CHIỀU NGƯỢC — ngày gmv đọc được mà cost dị/vắng sẽ cộng vào tử, bỏ khỏi mẫu, mà cổng
          -- phủ-ngày không bắt ⇒ roiSan phồng câm. Dùng CHUNG cho cả 3 phép tổng/đếm bên dưới.
          (payload->'metrics'->>'gross_revenue' ~ '^[0-9]+(\\.[0-9]+)?$'
            AND payload->'metrics'->>'cost' ~ '^[0-9]+(\\.[0-9]+)?$') AS doc_duoc_gmv
        FROM "RawTiktokBusinessReport"
        WHERE "externalId" NOT LIKE 'auction:%'
          AND left(payload->'dimensions'->>'stat_time_day', 10) >= ${format(range.from, "yyyy-MM-dd")}
          AND left(payload->'dimensions'->>'stat_time_day', 10) <= ${format(to, "yyyy-MM-dd")}
        ORDER BY "shopId", "externalId", ${thuTuPhienBan("RawTiktokBusinessReport")}
      )
      SELECT
        g.campaign_id,
        SUM(CASE WHEN b.orders_tho ~ '^[0-9]+$' THEN b.orders_tho::numeric ELSE 0 END)::bigint AS don,
        -- Ngày sổ có tiền GMV Max mà Bronze KHÔNG có dòng (b.orders_tho NULL vì LEFT JOIN
        -- hụt) HOẶC có dòng mà orders không đọc được (bản land trước 21/08 chưa backfill,
        -- payload dị). Còn ≥1 ngày như vậy thì tổng đơn của kỳ là THIẾU ⇒ lớp trên trả
        -- null thay vì cộng thiếu — "—" và 0 là hai chuyện khác nhau.
        COUNT(*) FILTER (
          WHERE b.orders_tho IS NULL OR NOT (b.orders_tho ~ '^[0-9]+$')
        )::int AS so_ngay_thieu,
        -- Tử số CPO: CHỈ tiền GMV Max (đã gồm VAT, từ sổ). Campaign chạy kèm auction thì
        -- chiTieu tổng của dòng bảng vẫn gộp cả 2 loại — nhưng chia tổng cho đơn GMV Max
        -- là trộn tử/mẫu hai phạm vi khác nhau.
        SUM(g.chi_gmv)::bigint AS chi_gmv,
        -- Tử VÀ mẫu của ROI sàn cùng chạy trên MỘT tập ngày (doc_duoc_gmv) — cả hai chiều: thiếu gmv
        -- hay thiếu cost đều loại ngày đó khỏi CẢ HAI tổng. Sàn trả tiền dạng CHUỖI, có thể mang phần
        -- thập phân ("209998.00").
        SUM(CASE WHEN b.doc_duoc_gmv THEN b.gmv_tho::numeric ELSE 0 END)::bigint AS gmv_san,
        SUM(CASE WHEN b.doc_duoc_gmv THEN b.chi_san_tho::numeric ELSE 0 END)::bigint AS chi_chua_vat_san,
        -- Cổng phủ-ngày RIÊNG cho GMV: orders có từ 22/06, gross_revenue chỉ có sau backfill 25/08 ⇒
        -- hai vùng phủ khác nhau, dùng chung bộ đếm là bịa số cho một trong hai. IS NOT TRUE gom cả
        -- ca LEFT JOIN hụt (NULL — ads mồ côi) lẫn ca đọc không được một trong hai vế.
        COUNT(*) FILTER (WHERE b.doc_duoc_gmv IS NOT TRUE)::int AS so_ngay_thieu_gmv
      FROM gmv_chi g
      LEFT JOIN don_bronze b ON b.campaign_id = g.campaign_id AND b.ngay = g.ngay
      WHERE g.campaign_id IS NOT NULL
      GROUP BY 1
  `;
}
