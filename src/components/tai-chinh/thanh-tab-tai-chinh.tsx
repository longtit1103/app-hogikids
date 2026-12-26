"use client";

/**
 * Thanh 5 tab của trang Tài chính (spec §1, §7): dính đầu màn ở mọi cỡ, cuộn ngang trên điện thoại (tab đang
 * chọn tự cuộn vào tầm lúc mở), mỗi tab cao ≥ 44px. Ô bên phải để nút "+ Ghi" (component nút tự lo cách hiện
 * theo cỡ màn).
 *
 * Href đổi tab dựng từ URL hiện tại qua `hrefTaiChinh` (giữ kỳ `tu/den/range`, bỏ bộ lọc Sổ chi phí) — đọc
 * tham số lặp theo giá trị ĐẦU như server (`thamSoDauTienTuUrl`).
 *
 * Thanh trên của app KHÔNG dính (cuộn đi cùng trang) nên thanh tab dính ở `top-0`; thanh mục con dính ngay
 * dưới (`top-12` = chiều cao thanh tab).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { hrefTaiChinh, type TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";
import { cn } from "@/lib/utils";

export type MucTabTaiChinh = { tab: TabTaiChinh; nhan: string; huyHieu?: React.ReactNode };

export function ThanhTabTaiChinh({
  tab,
  tabs,
  nutGhi,
}: {
  tab: TabTaiChinh;
  tabs: readonly MucTabTaiChinh[];
  nutGhi?: React.ReactNode;
}) {
  const searchParams = useSearchParams();
  const sp = thamSoDauTienTuUrl(searchParams);
  const tabChonRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const el = tabChonRef.current;
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  // z-20: trên lớp bấm được của thẻ số (`LOP_BAM_DUOC` z-10) — cùng z-10 thì "?" của thẻ đè lên menu "+ Ghi"
  // và lên chính thanh tab khi cuộn.
  return (
    <nav
      aria-label="Các mục Tài chính"
      className="sticky top-0 z-20 -mx-4 mb-4 flex h-12 items-stretch gap-2 bg-tq-nen px-4 shadow-[0_1px_0_var(--hairline)] md:-mx-6 md:mb-5 md:px-6 print:hidden"
    >
      <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((m) => {
          const chon = m.tab === tab;
          return (
            <Link
              key={m.tab}
              ref={chon ? tabChonRef : undefined}
              href={hrefTaiChinh(sp, { tab: m.tab })}
              aria-current={chon ? "page" : undefined}
              data-tab={m.tab}
              className={cn(
                "inline-flex h-full min-h-11 flex-none items-center gap-1.5 border-b-2 px-3.5 text-[13.5px] whitespace-nowrap",
                chon
                  ? "border-[#1a1a1a] font-semibold text-tq-chu-dam"
                  : "border-transparent text-tq-chu-phu hover:text-tq-chu-dam",
              )}
            >
              {m.nhan}
              {m.huyHieu}
            </Link>
          );
        })}
      </div>
      {nutGhi ? <div className="flex flex-none items-center">{nutGhi}</div> : null}
    </nav>
  );
}
