"use client";

/**
 * Thẻ số của tab Tổng quan (spec §7): MỘT khối bấm được sang tab tương ứng, làm bằng LINK PHỦ — `<a>` phủ kín thẻ
 * (anh em với phần nội dung, không bao quanh) để dấu "?" bên trong là nút thật nằm TRÊN lớp link: bấm "?" mở giải
 * thích, không điều hướng. Không có nút nào lồng trong `<a>`.
 *
 * Href dựng qua `hrefTaiChinh` từ URL hiện tại (giữ kỳ `tu/den/range` như thanh tab). Nội dung thẻ không nhận chuột
 * (`pointer-events-none`) để mọi chạm rơi xuống link; phần tử cần bấm (dấu "?") tự bật lại bằng `LOP_BAM_DUOC`.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { hrefTaiChinh, type TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";
import type { KhoaTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

/** Class cho phần tử bấm được nằm trong thẻ (đặt trên lớp link). */
export const LOP_BAM_DUOC = "pointer-events-auto z-10";

/** Nhãn nhóm hiện TRONG thẻ khi chưa có nhãn nhóm trên lưới (dưới 1024): đầy đủ từ 768, rút gọn trên điện thoại. */
export function NhanNhomTrongThe({
  day,
  ngan,
  khoa,
}: {
  day: string;
  ngan: string;
  /** Chỉ thẻ đầu mỗi nhóm có "?" (như bản mẫu). */
  khoa?: KhoaTuDien;
}) {
  return (
    <span className="flex items-center text-[11px] font-semibold tracking-[0.4px] text-tq-chu-phu uppercase lg:hidden">
      <span className="hidden md:inline">{day}</span>
      <span className="md:hidden">{ngan}</span>
      {khoa ? <DauHoiThuatNgu khoa={khoa} nhan={day} className={LOP_BAM_DUOC} /> : null}
    </span>
  );
}

export function TheSoTongQuan({
  tab,
  ariaLabel,
  className,
  children,
}: {
  tab: TabTaiChinh;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const sp = thamSoDauTienTuUrl(useSearchParams());
  return (
    <div
      data-the-tong-quan={tab}
      className={cn(
        "relative flex min-w-0 flex-col rounded-xl bg-tq-the p-3.5 shadow-tq-the transition-colors hover:bg-[#fafafa]",
        className,
      )}
    >
      <Link
        href={hrefTaiChinh(sp, { tab })}
        aria-label={ariaLabel}
        className="absolute inset-0 z-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      />
      <ChevronRight aria-hidden className="absolute top-3 right-2.5 size-3.5 text-[#8a8a8a]" />
      <div className="pointer-events-none relative flex min-w-0 flex-col gap-1.5">{children}</div>
    </div>
  );
}
