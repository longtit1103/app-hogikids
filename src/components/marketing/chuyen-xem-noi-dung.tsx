/** Nút chuyển `?xem=` của tab KOC. Đổi mục thì giữ kỳ, đóng ngăn chi tiết và về lại trang đầu của mọi bảng. */
import Link from "next/link";

import type { XemKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { cn } from "@/lib/utils";

const MUC: { khoa: XemKoc; nhan: string }[] = [
  { khoa: "nguoi", nhan: "Từng KOC" },
  { khoa: "video", nhan: "Video của KOC" },
  { khoa: "live", nhan: "Live của KOC" },
];

export function ChuyenXemKoc({ xem, sp }: { xem: XemKoc; sp: Record<string, string | undefined> }) {
  return (
    <nav
      aria-label="Chọn cách xem KOC"
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-tq-the p-1 shadow-tq-the"
    >
      {MUC.map((m) => (
        <Link
          key={m.khoa}
          href={hrefMarketing(sp, { xem: m.khoa === "nguoi" ? null : m.khoa, creator: null, trang: null, trangvideo: null, tranglive: null })}
          aria-current={m.khoa === xem ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-lg px-3 text-[13px] whitespace-nowrap md:min-h-9",
            m.khoa === xem ? "bg-tq-chu-dam font-semibold text-white" : "text-tq-chu hover:bg-tq-nen",
          )}
        >
          {m.nhan}
        </Link>
      ))}
    </nav>
  );
}
