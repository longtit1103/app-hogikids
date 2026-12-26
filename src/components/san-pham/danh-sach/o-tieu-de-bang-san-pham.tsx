/**
 * Mảnh của dòng tiêu đề bảng, dùng chung cho bảng sản phẩm và bảng từng cỡ/màu: nút xếp (`aria-pressed`, mũi tên ở cột
 * đang xếp, quay lên khi tăng dần) và ô tiêu đề (nút + "?" + dòng phụ).
 */
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import type { ChieuXep } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { cn } from "@/lib/utils";

export function NutXepCot({ ten, dang, chieu, nho, onBam }: { ten: string; dang: boolean; chieu: ChieuXep; nho?: boolean; onBam: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={dang}
      onClick={onBam}
      className={cn(
        "inline-flex min-h-7 min-w-0 items-center gap-[3px] border-0 bg-transparent p-0 py-0.5 text-left font-medium text-inherit hover:text-tq-chu-dam",
        dang && "font-semibold text-tq-chu-dam",
        nho && "ml-1 min-h-[22px] rounded-md border border-[#d4d4d4] bg-white px-1.5 text-[11px]",
      )}
    >
      {ten}
      {dang ? <ChevronDown aria-hidden className={cn("size-3", chieu === "tang" && "rotate-180")} /> : null}
    </button>
  );
}

type Props = {
  children: ReactNode;
  phai?: boolean;
  hoi?: KhoaTuDienSanPham;
  nhanHoi?: string;
  them?: ReactNode;
  className?: string;
};

export function OTieuDe({ children, phai, hoi, nhanHoi, them, className }: Props) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", phai ? "items-end text-right" : "items-start", className)}>
      <span className={cn("flex min-w-0 items-start gap-0.5", phai && "justify-end")}>
        {children}
        {hoi && nhanHoi ? <HoiSanPham khoa={hoi} nhan={nhanHoi} /> : null}
      </span>
      {them}
    </div>
  );
}

/** Lớp chung của dòng tiêu đề (chỉ hiện từ 1024px, dính đầu khi cuộn). */
export const KHUNG_TIEU_DE =
  "sticky top-0 z-[5] hidden items-end gap-x-2.5 border-b border-[#ececec] bg-[#f7f7f7] px-3 py-[9px] text-xs font-medium text-tq-chu-phu lg:grid lg:@min-[1000px]/bang:gap-x-3 lg:@min-[1000px]/bang:px-4";
