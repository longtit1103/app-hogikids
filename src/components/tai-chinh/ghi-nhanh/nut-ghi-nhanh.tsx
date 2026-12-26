"use client";

import { Plus, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { MucGhiNhanh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { cn } from "@/lib/utils";

import { useMenuGhiNhanh } from "./ghi-nhanh-provider";
import { MenuGhiNhanh } from "./menu-ghi-nhanh";

/**
 * Nút "+ Ghi" của trang Tài chính (đặt ở ô phải thanh tab). Cùng một nút hiện theo cỡ màn:
 *  - từ 768px: nút chữ "Ghi" kèm nhãn "Mới", bấm mở hộp menu dưới nút;
 *  - dưới 768px: nút tròn 56px nổi trên thanh tab đáy, bấm mở tờ đáy.
 * Số mục theo quyền: 0 ⇒ không render; đúng 1 ⇒ bấm là mở thẳng form; từ 2 ⇒ menu. Dữ liệu chưa về ⇒ nút ở
 * trạng thái chờ (khoá, `aria-busy`); dữ liệu lỗi ⇒ ẩn nút. Không có `GhiNhanhProvider` ⇒ không render.
 *
 * `homNay` (server truyền, giờ VN) quyết định nhãn "Mới" còn hiện hay đã hết hạn; vắng ⇒ không nhãn.
 */
export function NutGhiNhanh({ homNay }: { homNay?: Date }) {
  const { trangThai, chonMuc } = useMenuGhiNhanh();
  const [moMenu, setMoMenu] = useState(false);
  const [moToDay, setMoToDay] = useState(false);
  const vungNut = useRef<HTMLDivElement>(null);
  const nutPc = useRef<HTMLButtonElement>(null);

  // Hộp menu máy tính: Esc / bấm ra ngoài thì đóng (trả tiêu điểm về nút khi đóng bằng Esc).
  useEffect(() => {
    if (!moMenu) return;
    const khiBam = (e: PointerEvent) => {
      if (vungNut.current && !vungNut.current.contains(e.target as Node)) setMoMenu(false);
    };
    const khiPhim = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoMenu(false);
        nutPc.current?.focus();
      }
    };
    document.addEventListener("pointerdown", khiBam);
    document.addEventListener("keydown", khiPhim);
    return () => {
      document.removeEventListener("pointerdown", khiBam);
      document.removeEventListener("keydown", khiPhim);
    };
  }, [moMenu]);

  if (trangThai.kieu === "khong-co" || trangThai.kieu === "loi") return null;

  if (trangThai.kieu === "cho") {
    return (
      <div data-testid="nut-ghi-nhanh-cho" data-trang-thai="cho">
        <Button
          type="button"
          disabled
          aria-busy="true"
          className="hidden min-h-11 animate-pulse bg-[#1a1a1a] px-4 text-white md:inline-flex"
        >
          <Plus aria-hidden /> Ghi
        </Button>
      </div>
    );
  }

  const { du } = trangThai;
  if (du.muc.length === 0) return null;
  const chiMotMuc = du.muc.length === 1;

  function chon(m: MucGhiNhanh) {
    setMoMenu(false);
    setMoToDay(false);
    chonMuc(m);
  }

  function bamNutPc() {
    if (chiMotMuc) chon(du.muc[0]);
    else setMoMenu((v) => !v);
  }

  function bamNutNoi() {
    if (chiMotMuc) chon(du.muc[0]);
    else setMoToDay(true);
  }

  return (
    <div data-testid="nut-ghi-nhanh-vung" data-trang-thai="san" ref={vungNut} className="relative flex items-center">
      {/* Máy tính: nút chữ + hộp menu dưới nút */}
      <button
        ref={nutPc}
        type="button"
        data-testid="nut-ghi-nhanh"
        aria-haspopup={chiMotMuc ? undefined : "menu"}
        aria-expanded={chiMotMuc ? undefined : moMenu}
        onClick={bamNutPc}
        className="hidden min-h-11 items-center gap-1.5 rounded-lg bg-[#1a1a1a] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#303030] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:inline-flex"
      >
        <Plus className="size-4" aria-hidden />
        Ghi
        {homNay ? <NhanMoi homNay={homNay} className="border-white/40" /> : null}
      </button>
      {moMenu && !chiMotMuc ? (
        <div className="absolute top-full right-0 z-30 mt-2 hidden w-[320px] rounded-xl bg-popover p-1.5 shadow-lg ring-1 ring-foreground/10 md:block">
          <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-tq-chu-phu uppercase">Ghi nhanh</p>
          <MenuGhiNhanh du={du} onChon={chon} tuLayTieuDiem />
        </div>
      ) : null}

      {/* Điện thoại: nút tròn nổi trên thanh tab đáy (56px) + tờ đáy */}
      <button
        type="button"
        data-testid="nut-ghi-nhanh-noi"
        aria-label="Ghi nhanh"
        aria-haspopup={chiMotMuc ? undefined : "dialog"}
        onClick={bamNutNoi}
        className={cn(
          "fixed right-4 bottom-[calc(56px+env(safe-area-inset-bottom)+16px)] z-30 grid size-14 place-items-center rounded-full bg-[#1a1a1a] text-white shadow-[0_6px_18px_rgba(0,0,0,0.3)] md:hidden print:hidden",
          "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        )}
      >
        <Plus className="size-[26px]" strokeWidth={2.2} aria-hidden />
        {homNay ? <NhanMoi homNay={homNay} className="absolute -top-1.5 -right-1 m-0" /> : null}
      </button>
      {!chiMotMuc ? (
        <Sheet open={moToDay} onOpenChange={setMoToDay}>
          <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] overflow-y-auto rounded-t-2xl md:hidden">
            <SheetHeader className="flex-row items-center justify-between pb-0">
              <SheetTitle>Ghi nhanh</SheetTitle>
              <SheetClose
                render={<Button type="button" variant="ghost" size="icon" aria-label="Đóng" className="-mr-2 size-11" />}
              >
                <XIcon aria-hidden />
              </SheetClose>
            </SheetHeader>
            <div className="px-2 pb-3">
              <MenuGhiNhanh du={du} onChon={chon} />
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
