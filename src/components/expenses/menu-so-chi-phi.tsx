"use client";

import { useState } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";

import { AdsImportModal } from "@/components/expenses/ads-import-modal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const MUC_MENU =
  "flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-tq-chu hover:bg-surface-soft md:min-h-9";

/**
 * Menu "⋯" của tab Sổ chi phí: lối vào TRANG con "Chi phí nhập hàng từ Pancake" (luôn có — lối cố định không
 * phụ thuộc banner nhắc, kèm số phiếu chờ/cần kiểm lại để không bị giấu trong menu), và khi có `chi-phi:sua`
 * thêm "Import CSV ads" + "Thùng rác". Modal import nằm NGOÀI popover để còn sống sau khi menu đóng.
 */
export function MenuSoChiPhi({
  channels,
  choPhepSua,
  huyHieuNhapHang = null,
}: {
  channels: { id: string; name: string; color: string }[];
  choPhepSua: boolean;
  /** "(2 phiếu chờ) (1 phiếu cần kiểm lại)" — null = không có phiếu nào lệch. */
  huyHieuNhapHang?: string | null;
}) {
  const [moMenu, setMoMenu] = useState(false);
  const [moImport, setMoImport] = useState(false);

  return (
    <>
      <Popover open={moMenu} onOpenChange={setMoMenu}>
        <PopoverTrigger
          aria-label={huyHieuNhapHang ? "Thêm thao tác (có phiếu nhập cần xem)" : "Thêm thao tác"}
          className={cn(
            "relative inline-grid size-11 place-items-center rounded-lg border border-hairline bg-white text-tq-chu hover:bg-surface-soft md:size-9",
          )}
        >
          <MoreHorizontal aria-hidden="true" className="size-4" />
          {huyHieuNhapHang && (
            <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#e8a55a]" />
          )}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 gap-0.5 p-1.5">
          <Link href="/tai-chinh/chi-phi-nhap-hang" className={MUC_MENU}>
            <span>
              Chi phí nhập hàng từ Pancake
              {huyHieuNhapHang && <span className="block text-xs text-tq-chu-phu">{huyHieuNhapHang}</span>}
            </span>
          </Link>
          {choPhepSua && (
            <>
              <button
                type="button"
                className={MUC_MENU}
                onClick={() => {
                  setMoMenu(false);
                  setMoImport(true);
                }}
              >
                Import CSV ads
              </button>
              <Link href="/tai-chinh/thung-rac" className={MUC_MENU}>
                Thùng rác
              </Link>
            </>
          )}
        </PopoverContent>
      </Popover>
      {choPhepSua && <AdsImportModal open={moImport} onOpenChange={setMoImport} channels={channels} />}
    </>
  );
}
