/**
 * Khối gập "Cách đọc bảng" cuối tab Lãi/Lỗ (spec §3): ba câu giữ từ tab cũ — doanh số đặt hàng (số riêng, không
 * thuộc cây dòng), phí sàn là số Pancake trả về, giá vốn theo đơn bán không gồm tiền nhập hàng.
 */
import { formatVnd } from "@/lib/format";

export function CachDocBang({ doanhSoDatHang }: { doanhSoDatHang: number }) {
  return (
    <details className="group rounded-xl bg-tq-the shadow-tq-the print:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-tq-chu-dam [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="size-[7px] flex-none -rotate-45 border-r-2 border-b-2 border-[#4d4d4d] transition-transform group-open:rotate-45"
        />
        Cách đọc bảng
      </summary>
      <div className="flex flex-col gap-1.5 px-4 pb-3.5 text-[13px] leading-relaxed text-tq-chu">
        <p>
          Doanh số đặt hàng {formatVnd(doanhSoDatHang)} — tổng tiền mọi đơn khách đặt trong kỳ, kể cả đơn sau đó bị
          hủy/hoàn, nên lớn hơn doanh thu.
        </p>
        <p>Phí sàn là số thật Pancake trả về trên đơn hợp lệ — chưa phải số đối soát cuối kỳ của sàn.</p>
        <p>Lãi/Lỗ trừ giá vốn theo đơn bán, không trừ tiền nhập hàng (đó là dòng tiền).</p>
      </div>
    </details>
  );
}
