/**
 * Nhãn nhỏ "Mới" cạnh 3 tính năng mới của trang Tài chính (biểu đồ 12 tháng, lịch tiền 60 ngày, "+ Ghi").
 * Tự tắt sau HẾT ngày 31/01/2027 giờ VN. `homNay` do server truyền (không đọc đồng hồ ở client ⇒ không lệch
 * hydrate quanh nửa đêm).
 */
import { cn } from "@/lib/utils";

/** Khoảnh khắc cuối cùng còn hiện nhãn: 31/01/2027 23:59:59.999 giờ VN. */
const HET_HAN = new Date("2027-01-31T23:59:59.999+07:00").getTime();

export function NhanMoi({ homNay, className }: { homNay: Date; className?: string }) {
  if (homNay.getTime() > HET_HAN) return null;
  return (
    <span
      className={cn(
        "ml-1.5 inline-flex items-center rounded-full border border-[#8fd9b0] bg-tq-tot-nen px-1.5 py-[3px] align-middle text-[10px] leading-none font-bold whitespace-nowrap text-tq-tot-chu",
        className,
      )}
    >
      Mới
    </span>
  );
}
