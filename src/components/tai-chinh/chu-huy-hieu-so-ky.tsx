import type { HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/**
 * Chữ trong huy hiệu so kỳ. Mức đổi quá lớn hiện "▲ hơn 10 lần"; số đủ nằm ở `title` (rê chuột) và chữ ẩn cho trình
 * đọc màn hình. Mọi nơi vẽ `HuyHieu` dùng component này, không in thẳng `chu`. `relative` giữ chữ ẩn (đặt tuyệt đối)
 * trong huy hiệu, không làm khung cuộn quanh nó rộng thêm.
 */
export function ChuHuyHieuSoKy({ chu, day }: Pick<HuyHieu, "chu" | "day">) {
  if (day === undefined) return chu;
  return (
    <span title={day} className="relative">
      <span aria-hidden="true">{chu}</span>
      <span className="sr-only">{day}</span>
    </span>
  );
}
