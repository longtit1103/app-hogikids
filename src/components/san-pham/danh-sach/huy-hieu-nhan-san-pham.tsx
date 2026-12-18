/**
 * Huy hiệu nhãn tình trạng của sản phẩm ("Hết hàng", "Sắp hết", "Bán chạy"…). Chữ lấy từ `NHAN_TEN`, tông màu từ
 * `NHAN_TONE` của lớp thuần — component không tự quyết nhãn nào hiện. Bản che không bao giờ nhận hai nhãn giá vốn
 * (kiểu `NhanSanPhamChe` không có), nên không cần lọc ở đây.
 */
import { NHAN_TEN, NHAN_TONE, type ToneNhan } from "@/lib/san-pham/tinh-nhan-san-pham";
import type { NhanSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

const MAU: Record<ToneNhan, string> = {
  tot: "bg-tq-tot-nen text-tq-tot-chu",
  xau: "bg-tq-xau-nen text-tq-xau-chu",
  cam: "bg-[#ffe8cc] text-[#7a3e00]",
  vang: "bg-[#fff1d6] text-[#7a4f01]",
  bang: "bg-tq-nen text-tq-chu-phu",
};

export function HuyHieuNhan({ nhan, className }: { nhan: NhanSanPham; className?: string }) {
  return (
    <span
      data-nhan={nhan}
      className={cn("inline-flex w-max items-center rounded-full px-[7px] py-px text-[11.5px] font-medium whitespace-nowrap", MAU[NHAN_TONE[nhan]], className)}
    >
      {NHAN_TEN[nhan]}
    </span>
  );
}

/** Tối đa hai huy hiệu + "+N" cho phần còn lại (đúng bản mẫu). */
export function DanhSachNhan({ nhan }: { nhan: readonly NhanSanPham[] }) {
  return (
    <>
      {nhan.slice(0, 2).map((n) => (
        <HuyHieuNhan key={n} nhan={n} />
      ))}
      {nhan.length > 2 ? (
        <span className="inline-flex w-max items-center rounded-full bg-tq-nen px-[7px] py-px text-[11.5px] font-medium whitespace-nowrap text-tq-chu-phu">+{nhan.length - 2}</span>
      ) : null}
    </>
  );
}
