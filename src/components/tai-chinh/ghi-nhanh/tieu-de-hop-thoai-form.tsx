"use client";

import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogClose, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Đầu hộp thoại của bốn form ghi tiền: tiêu đề + nút đóng chạm ≥44px ở điện thoại (nút đóng mặc định của
 * `DialogContent` chỉ 28px). Dùng cùng `showCloseButton={false}` trên `DialogContent`. Đóng bằng nút này đi
 * qua `onOpenChange(false)` của hộp thoại ⇒ form vẫn hỏi "Bỏ thay đổi?" khi có thay đổi chưa lưu.
 */
export function TieuDeHopThoaiForm({ children }: { children: React.ReactNode }) {
  return (
    <DialogHeader className="flex-row items-center justify-between gap-2">
      <DialogTitle className="text-base leading-snug">{children}</DialogTitle>
      <DialogClose
        render={<Button type="button" variant="ghost" size="icon" aria-label="Đóng" className="-mr-1 max-md:size-11" />}
      >
        <XIcon aria-hidden />
      </DialogClose>
    </DialogHeader>
  );
}
