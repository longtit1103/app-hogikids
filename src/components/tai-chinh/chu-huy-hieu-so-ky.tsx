import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import type { HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/**
 * `pointer-events-auto` + `z-[2]`: nhiều thẻ/hàng bấm được bằng lớp phủ đứng cạnh nội dung — chạm huy hiệu không được
 * mở luôn hàng. `before` nới vùng chạm mà không đổi bố cục. `relative` giữ chữ ẩn (đặt tuyệt đối) trong nút, không
 * làm khung cuộn quanh nó rộng thêm.
 */
const LOP_NUT =
  "pointer-events-auto relative z-[2] cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] print:no-underline";

/**
 * Chữ trong huy hiệu so kỳ. Mức đổi quá lớn hiện "▲ hơn 10 lần" và là một nút: chạm, rê chuột hoặc focus bàn phím thì
 * hiện số đủ; trình đọc màn hình đọc thẳng số đủ. Mọi nơi vẽ `HuyHieu` dùng component này, không in thẳng `chu`, và
 * KHÔNG đặt nó trong `<a>`/`<button>`.
 */
export function ChuHuyHieuSoKy({ chu, day }: Pick<HuyHieu, "chu" | "day">) {
  if (day === undefined) return chu;
  return (
    <DauHoiThuatNgu nhan={day} noiDung={`Số đầy đủ: ${day}`} className={LOP_NUT}>
      <span aria-hidden="true">{chu}</span>
      <span className="sr-only">{day}</span>
    </DauHoiThuatNgu>
  );
}
