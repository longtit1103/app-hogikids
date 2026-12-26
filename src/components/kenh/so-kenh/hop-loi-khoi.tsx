"use client";

/**
 * Hộp lỗi + khung chờ của một khối đọc bằng `use()` trong `<Suspense>`: một khối lỗi chỉ hiện hộp này, các khối
 * khác (và cả trang) vẫn dùng bình thường. Nút "Tải lại" gọi `router.refresh()` — đọc lại dữ liệu server.
 */
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";

export function HopLoiKhoi({ loi, ten }: { loi: string; ten: string }) {
  const router = useRouter();
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-lg bg-tq-xau-nen p-3 text-[13px] text-tq-xau-chu">
      <p className="m-0 font-semibold">Chưa đọc được phần “{ten}”.</p>
      <p className="m-0">{loi}</p>
      <button
        type="button"
        onClick={() => router.refresh()}
        className="inline-flex min-h-11 items-center rounded-lg border border-tq-xau-chu/40 bg-white px-3 text-[13px] font-medium text-tq-xau-chu hover:bg-tq-nen md:min-h-9"
      >
        Tải lại
      </button>
    </div>
  );
}

/** Khung chờ: giữ chỗ đúng chiều cao để trang không nhảy khi dữ liệu về. */
export function KhungChoKhoi({ className, nhan }: { className?: string; nhan: string }) {
  return (
    <div
      role="status"
      aria-label={`Đang tải ${nhan}`}
      className={cn("animate-pulse rounded-lg bg-tq-nen", className)}
    />
  );
}
