/**
 * Dải vàng "Chưa có hoá đơn TikTok trừ thẻ từ dd/MM": chi tiêu TikTok Ads vẫn về mà không có hoá đơn trừ thẻ ⇒ dư
 * nợ ước tính của thẻ đang THIẾU. `tuNgay` là khoá ngày `yyyy-MM-dd` từ `docCanhBaoHoaDonTiktok` (không qua `Date`
 * để khỏi lệch múi giờ khi render).
 */
import { cn } from "@/lib/utils";

export function CanhBaoHoaDonTiktokTre({ tuNgay, className }: { tuNgay: string; className?: string }) {
  const [, thang, ngay] = tuNgay.split("-");
  return (
    <p
      className={cn("rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning", className)}
      data-testid="the-canh-bao-hoa-don-tiktok"
    >
      Chưa có hoá đơn TikTok trừ thẻ từ {ngay}/{thang} — dư nợ ước tính đang THIẾU (xem lỗi lượt TikTok Business ở Cài
      đặt / kiểm quyền finance BC / chạy dựng lại Silver hoá đơn)
    </p>
  );
}
