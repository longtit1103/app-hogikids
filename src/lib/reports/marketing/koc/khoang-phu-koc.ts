/**
 * Khoảng ngày đã có ĐỦ dữ liệu KOC. SERVER-ONLY.
 *
 * Lượt đêm chạy lúc 02:30 kéo tới hết ngày HÔM QUA, nên phủ tới ngày liền trước lúc lượt OK gần nhất chạy xong — tính
 * thêm cả ngày chạy là ghi "không qua KOC" cho đơn hôm nay mà TikTok chưa kịp báo. Tháng 3/2026 trở về trước ghép thiếu.
 */
import type { KhoangPhuKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { prisma } from "@/lib/prisma";
import { khoaNgayPnl } from "@/lib/reports/pnl";

/** Ngày đầu tiên dữ liệu KOC ghép đủ với đơn Pancake. */
export const NGAY_DAU_DU_LIEU_KOC = "2026-04-01";
const GIO_MS = 3600 * 1000;
/** Lượt đêm chạy mỗi 24 giờ; quá mức này là đã lỡ ít nhất một đêm. */
const HAN_DONG_BO_MS = 48 * GIO_MS;

/** ISO theo giờ VN, không lệ thuộc múi giờ máy chạy. */
const isoVn = (d: Date) => `${new Date(d.getTime() + 7 * GIO_MS).toISOString().slice(0, 19)}+07:00`;

export async function docKhoangPhuKoc(now: Date): Promise<KhoangPhuKoc> {
  const [luot] = await prisma.$queryRaw<{ finishedAt: Date }[]>`
    SELECT "finishedAt"
    FROM "SyncLog"
    WHERE kind = 'TIKTOK_SHOP_ANALYTICS'
      AND status = 'OK'
      AND stats->>'stream' = ${"tiktok/affiliate_orders"}
      AND "finishedAt" IS NOT NULL
    ORDER BY "finishedAt" DESC, id DESC
    LIMIT 1
  `;
  if (!luot) return { tu: NGAY_DAU_DU_LIEU_KOC, den: null, dongBoLuc: null, dongBoHong: true };
  const xong = luot.finishedAt;
  return {
    tu: NGAY_DAU_DU_LIEU_KOC,
    // Lượt chạy TAY vắt qua nửa đêm có thể nhận dư một ngày (dữ liệu kéo tới hôm qua của lúc BẮT ĐẦU, còn mốc tính theo
    // lúc xong); lượt đêm kế tiếp tự sửa.
    den: khoaNgayPnl(new Date(xong.getTime() - 24 * GIO_MS)),
    dongBoLuc: isoVn(xong),
    dongBoHong: now.getTime() - xong.getTime() > HAN_DONG_BO_MS,
  };
}
