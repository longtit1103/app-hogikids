import { endOfDay } from "date-fns";

import type { DateRange } from "@/lib/date-range";

import type { ChienDichQuangCao, QuangCaoTheoChienDich } from "./quang-cao-chien-dich-kieu-du-lieu";
import { ghepChienDich, tongHopQuangCao } from "./quang-cao-chien-dich-tinh-toan";
import {
  truyVanChiSoMeta,
  truyVanChiTieuAds,
  truyVanDonTiktokGmvMax,
} from "./quang-cao-chien-dich-truy-van";

/**
 * HIỆU QUẢ QUẢNG CÁO THEO CHIẾN DỊCH — Meta + TikTok Ads.
 *
 * Tiền lấy từ `Expense` (danh mục `ads`) chứ KHÔNG lấy từ kho thô: sổ chi phí là
 * nguồn tiền duy nhất của app, đã gồm VAT và đã khớp P&L. Lấy `spend` thô ở đây
 * là dựng con số thứ hai cho cùng một khoản chi — đúng lớp lỗi "đuổi theo con số
 * ở hai nơi" mà repo đã dính nhiều lần.
 *
 * Chỉ số hiển thị/click lấy từ Bronze `RawMetaAdsReport` — nơi DUY NHẤT có chúng.
 * Đo 2026-08-18: Meta có đủ impressions/clicks/reach (1353/1353 dòng). TikTok:
 * probe thật API 2026-08-21 — `/gmv_max/report/get/` TỪ CHỐI impressions/clicks/
 * ctr/cpm (code 40002) ⇒ dấu "—" hiển thị/click của TikTok là GIỚI HẠN SÀN, không
 * phải app chưa kéo. GMV Max CÓ `orders` (số đơn sàn tự attribute) ⇒ cột Đơn + CPO
 * lấy từ Bronze `RawTiktokBusinessReport`. Trống vẫn là null chứ không bịa 0
 * (0 và "không có dữ liệu" là hai chuyện khác nhau).
 *
 * ⚠️ KHÔNG có ROAS quy về doanh thu THẬT ở cấp chiến dịch, và đó là CỐ Ý: app
 * không có cách nào quy doanh thu Pancake về từng chiến dịch (bất biến #2). Bịa
 * một cột như thế ở đây là mời người đọc ra quyết định tiền trên số sai. ROAS cấp
 * KÊNH đã có sẵn và đúng ở `/kenh` (`computeChannelPnl`).
 *
 * Quyết định 2026-08-25 LẬT quyết định 18/08 (và nới quyết định 21/08): `gross_revenue`
 * + `roi` của GMV Max ĐƯỢC kéo và hiển thị TRONG KHU RIÊNG mang nhãn "sàn báo"
 * (`gmvSan`/`roiSan`). Đây là số sàn TỰ NHẬN CÔNG — chuyện KHÁC hẳn ROAS ở trên:
 * nó không quy về doanh thu thật, TUYỆT ĐỐI không vào `pnl.ts`, không sửa phí sàn,
 * không đối chiếu với đơn Pancake. `orders` cũng vậy (số ĐẾM ĐƠN sàn nhận công).
 * `metrics.roi` sàn trả là tỉ số THEO NGÀY nên KHÔNG cộng dồn được — `roiSan` phải
 * là THƯƠNG SỐ Σgross_revenue / Σcost, xem chỗ tính ở `quang-cao-chien-dich-tinh-toan.ts`.
 *
 * Cấu trúc module (tách thuần, không đổi hành vi): kiểu dữ liệu ở `quang-cao-chien-dich-kieu-du-lieu.ts`,
 * ba truy vấn SQL ở `quang-cao-chien-dich-truy-van.ts`, phần ghép/tính thuần ở `quang-cao-chien-dich-tinh-toan.ts`.
 * File này giữ nguyên đường import công khai (`quangCaoTheoChienDich` + hai kiểu).
 */

export type { ChienDichQuangCao, QuangCaoTheoChienDich };

/**
 * Gom chi tiêu quảng cáo theo chiến dịch trong kỳ, kèm chỉ số nơi nào có.
 *
 * Khoá chiến dịch là mảnh CUỐI của `Expense.refId`, KHÔNG phải mảnh thứ 3:
 * `prepareAdsExpenseRow` sinh HAI khuôn — `"{NGUỒN}:{ngày}:{campaignId}"` và, riêng
 * TikTok Ads đấu giá, `"TIKTOK_ADS:auction:{ngày}:{campaignId}"` (4 mảnh). Lấy mảnh
 * thứ 3 sẽ nhặt được NGÀY ở khuôn auction ⇒ mọi chiến dịch đấu giá trong cùng một
 * ngày bị gộp thành MỘT dòng mang tên một chiến dịch bất kỳ, mà tổng vẫn đúng nên
 * không có tín hiệu nào báo sai. Đo 2026-08-18: prod chưa có dòng auction nào
 * (shop chạy GMV Max), nhưng đường sinh đã sống nên chặn trước.
 *
 * Dòng ads KHÔNG có `refId` (import file / nhập tay — `ads-import.ts` ghi
 * `refId: null`) không tra được chiến dịch. Chúng gom vào MỘT dòng mang nhãn cố định
 * "(không rõ chiến dịch)" kèm số dòng gộp — KHÔNG mượn tên của một chiến dịch cụ thể
 * (mượn tên là nói với chủ shop rằng chiến dịch đó tiêu cả cụm tiền). Vẫn phải hiện,
 * vì tiền biến mất khỏi bảng là lỗi nặng hơn một dòng xấu xí.
 */
export async function quangCaoTheoChienDich(range: DateRange): Promise<QuangCaoTheoChienDich> {
  const to = endOfDay(range.to);

  const [chiRows, chiSoRows, donTiktokRows] = await Promise.all([
    truyVanChiTieuAds(range, to),
    truyVanChiSoMeta(range, to),
    truyVanDonTiktokGmvMax(range, to),
  ]);

  const chienDich: ChienDichQuangCao[] = ghepChienDich(chiRows, chiSoRows, donTiktokRows);
  return tongHopQuangCao(chienDich);
}
