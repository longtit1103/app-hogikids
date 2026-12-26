"use client";

import { ArrowDownLeft, ArrowUpRight, ClipboardCheck, CreditCard, Package, Wallet, type LucideIcon } from "lucide-react";
import { Fragment, useEffect, useRef } from "react";

import { dongPhuGhiNhanh } from "@/lib/tai-chinh/dong-phu-ghi-nhanh";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { MucGhiNhanh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { cn } from "@/lib/utils";

/** Nhãn + biểu tượng từng mục, theo bản mẫu. Thứ tự hiển thị lấy từ `DuLieuGhiNhanh.muc` (đã đúng thứ tự spec). */
const THONG_TIN_MUC: Record<MucGhiNhanh, { nhan: string; Icon: LucideIcon }> = {
  "chi-phi": { nhan: "Chi phí", Icon: Wallet },
  "tien-vao": { nhan: "Tiền vào", Icon: ArrowDownLeft },
  "tien-ra": { nhan: "Tiền ra", Icon: ArrowUpRight },
  "tra-the": { nhan: "Trả thẻ tín dụng", Icon: CreditCard },
  "tra-tien-hang": { nhan: "Trả tiền hàng nhà cung cấp", Icon: Package },
  "chot-so-du": { nhan: "Chốt số dư cuối tháng", Icon: ClipboardCheck },
};

/**
 * Danh sách mục của "+ Ghi": mỗi mục là một dòng ≥44px có biểu tượng, tên và câu phụ động; "Chốt số dư" nằm
 * dưới vạch ngăn + nhãn "Việc cuối tháng". Dùng chung cho hộp menu (máy tính) và tờ đáy (điện thoại).
 * `tuLayTieuDiem`: tự đưa tiêu điểm vào mục đầu khi vừa mở (hộp menu máy tính không có bẫy tiêu điểm riêng).
 */
export function MenuGhiNhanh({
  du,
  onChon,
  tuLayTieuDiem = false,
  className,
}: {
  du: DuLieuGhiNhanh;
  onChon: (m: MucGhiNhanh) => void;
  tuLayTieuDiem?: boolean;
  className?: string;
}) {
  const goc = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tuLayTieuDiem) goc.current?.querySelector<HTMLButtonElement>("button[data-muc]")?.focus();
  }, [tuLayTieuDiem]);

  return (
    <div ref={goc} role="menu" aria-label="Ghi nhanh" data-testid="menu-ghi-nhanh" className={cn("flex flex-col", className)}>
      {du.muc.map((m) => {
        const { nhan, Icon } = THONG_TIN_MUC[m];
        const phu = dongPhuGhiNhanh(m, du);
        return (
          <Fragment key={m}>
            {m === "chot-so-du" && (
              <>
                <hr className="my-1.5 border-hairline" />
                <p className="px-3 pt-1 pb-0.5 text-[11px] font-semibold tracking-wide text-tq-chu-phu uppercase">
                  Việc cuối tháng
                </p>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              data-muc={m}
              onClick={() => onChon(m)}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 md:min-h-12"
            >
              <span className="grid size-9 flex-none place-items-center rounded-full bg-tq-nen text-tq-chu-dam">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0">
                <b className="block text-sm leading-snug font-semibold text-tq-chu-dam">{nhan}</b>
                {phu ? <small className="block text-xs leading-snug text-tq-chu-phu">{phu}</small> : null}
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
