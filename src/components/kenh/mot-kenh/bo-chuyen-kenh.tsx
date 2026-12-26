/**
 * Bộ chuyển kênh (B1): các kênh đang bật + kênh đang xem, link giữ kỳ, kênh đang xem `aria-current="page"`.
 * Điện thoại cuộn ngang trong chính nhóm nút (trang không cuộn ngang).
 */
import Link from "next/link";

import { hrefMotKenh } from "@/lib/kenh/tham-so-kenh";
import type { ThamSoKy, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cn } from "@/lib/utils";

export function BoChuyenKenh({ cacKenh, dangXem, ky }: { cacKenh: ThongTinKenh[]; dangXem: string; ky: ThamSoKy }) {
  return (
    <nav
      aria-label="Chuyển kênh"
      className="flex max-w-full overflow-x-auto md:flex-wrap md:overflow-visible rounded-[10px] border border-[#d4d4d4] bg-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {cacKenh.map((k) => {
        const dang = k.id === dangXem;
        return (
          <Link
            key={k.id}
            href={hrefMotKenh(k.id, ky)}
            aria-current={dang ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-[7px] border-r border-[#e8e8e8] px-3.5 text-[13px] whitespace-nowrap last:border-r-0 md:min-h-[34px]",
              dang ? "bg-tq-chu-dam font-semibold text-white" : "text-tq-chu hover:bg-[#f7f7f7]",
            )}
          >
            <i
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", dang && "ring-[1.5px] ring-white/75")}
              style={{ backgroundColor: k.mau }}
            />
            {k.ten}
          </Link>
        );
      })}
    </nav>
  );
}
