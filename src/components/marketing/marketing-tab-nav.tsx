import Link from "next/link";

import type { TabMarketing } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { cn } from "@/lib/utils";

/**
 * Thanh tab của `/marketing`, mỗi nguồn ra đơn một tab. Đổi tab chỉ mang theo kỳ đang xem (luật ở `hrefMarketing`).
 * Màn hẹp: thanh tab tự cuộn trong khung của nó.
 */

export type MarketingTab = TabMarketing;

const TAB_ITEMS: { key: MarketingTab; label: string }[] = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "koc", label: "KOC" },
  { key: "video-shop", label: "Video shop" },
  { key: "live-shop", label: "Live shop" },
  { key: "the-san-pham", label: "Thẻ sản phẩm" },
  { key: "quang-cao", label: "Quảng cáo" },
];

export function MarketingTabNav({ tab, sp }: { tab: MarketingTab; sp: Record<string, string | undefined> }) {
  return (
    <nav className="flex min-w-0 gap-1 overflow-x-auto border-b border-hairline" aria-label="Lăng kính marketing">
      {TAB_ITEMS.map((t) => (
        <Link
          key={t.key}
          // Tab mặc định không ghi `?tab=`.
          href={hrefMarketing(sp, { tab: t.key === "tong-quan" ? null : t.key })}
          aria-current={tab === t.key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
            tab === t.key
              ? "border-tq-chu-dam font-semibold text-tq-chu-dam"
              : "border-transparent text-tq-chu-phu hover:text-tq-chu-dam"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
