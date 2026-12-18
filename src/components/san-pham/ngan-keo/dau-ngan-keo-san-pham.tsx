"use client";
/**
 * Đầu ngăn kéo: "Quay lại" (chỉ màn hẹp), tiêu đề, nút sản phẩm trước/sau TRONG TẬP ĐANG LỌC của bảng, nút đóng
 * (chỉ từ 768px — màn hẹp đóng bằng "Quay lại"). Mọi nút đi qua cổng hỏi "Bỏ thay đổi chưa lưu?" của cha.
 */
import { ArrowLeft, ChevronLeft, ChevronRight, X } from "lucide-react";

type Props = {
  coTruoc: boolean;
  coSau: boolean;
  khiTruoc: () => void;
  khiSau: () => void;
  khiDong: () => void;
};

const NUT_ICON = "inline-grid size-9 place-items-center rounded-lg border border-[#d4d4d4] bg-white text-tq-chu-dam disabled:opacity-40 max-md:size-11";

export function DauNganKeo({ coTruoc, coSau, khiTruoc, khiSau, khiDong }: Props) {
  return (
    <div className="flex items-center gap-2 border-b border-[#ebebeb] py-2.5 pr-3 pl-4">
      <button type="button" onClick={khiDong} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#d4d4d4] bg-white px-3 text-sm font-medium md:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        Quay lại
      </button>
      <h2 className="min-w-0 flex-1 truncate font-sans text-[15px] font-semibold max-md:hidden">Chi tiết sản phẩm</h2>
      <span className="flex items-center gap-1.5 max-md:ml-auto">
        <button type="button" className={NUT_ICON} aria-label="Sản phẩm trước trong bảng" disabled={!coTruoc} onClick={khiTruoc}>
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <button type="button" className={NUT_ICON} aria-label="Sản phẩm sau trong bảng" disabled={!coSau} onClick={khiSau}>
          <ChevronRight className="size-4" aria-hidden />
        </button>
        <button type="button" className={`${NUT_ICON} max-md:hidden`} aria-label="Đóng" onClick={khiDong}>
          <X className="size-4" aria-hidden />
        </button>
      </span>
    </div>
  );
}
