"use client";

import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";

import { LOP_CHAN, LOP_HOP, NUT_CHINH, NUT_PHU } from "./lop-ncc";

/** Khung chung của các hộp thoại khối Nhà cung cấp: tiêu đề + nút đóng 44px, thân, chân có Hủy + nút ghi bày như các form ghi tiền. */
export function HopThoaiNcc({
  open,
  onOpenChange,
  tieuDe,
  nhanNut,
  khoaNut,
  dangGui,
  onGui,
  tieuDiemDau,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tieuDe: string;
  nhanNut: string;
  khoaNut: boolean;
  dangGui: boolean;
  onGui: () => void;
  /** Ô nhận con trỏ khi mở; vắng ⇒ phần tử bấm được đầu tiên. */
  tieuDiemDau?: React.RefObject<HTMLInputElement | null>;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={LOP_HOP} initialFocus={tieuDiemDau}>
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="font-sans text-[17px] leading-snug font-semibold text-tq-chu-dam">{tieuDe}</DialogTitle>
          <DialogClose
            render={<Button type="button" variant="ghost" size="icon" aria-label="Đóng" className="-mr-1 size-11" />}
          >
            <XIcon aria-hidden />
          </DialogClose>
        </div>
        <div className="flex min-w-0 flex-col gap-3.5">{children}</div>
        <DialogFooter className={LOP_CHAN}>
          <Button type="button" variant="outline" className={NUT_PHU} disabled={dangGui} onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="button" className={NUT_CHINH} disabled={khoaNut || dangGui} onClick={onGui}>
            {dangGui ? "Đang ghi…" : nhanNut}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
