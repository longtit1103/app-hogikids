"use client";

/**
 * Menu ⋯ của một dòng ghi tay trong Sổ quỹ. Chỉ vẽ mục mà `ThaoTacDong` cho phép; không mục nào ⇒ không vẽ
 * cả nút ⋯. Việc sửa/xoá thật nằm ở `CashMovementFormModal` / `CashMovementDeleteDialog` (action cũ giữ mọi cổng).
 */
import { MoreHorizontal } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { ThaoTacDong } from "./thao-tac-dong";

export function DongSoQuyMenu({
  thaoTac,
  onSua,
  onXoa,
}: {
  thaoTac: ThaoTacDong;
  onSua: () => void;
  onXoa: () => void;
}) {
  if (!thaoTac.sua && !thaoTac.xoa) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Thao tác dòng ghi tay"
        className="inline-grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-tq-nen hover:text-tq-chu-dam md:size-9"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {thaoTac.sua && (
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={onSua}>
            Sửa
          </DropdownMenuItem>
        )}
        {thaoTac.xoa && (
          <DropdownMenuItem className="min-h-11 md:min-h-8" variant="destructive" onClick={onXoa}>
            Xoá
          </DropdownMenuItem>
        )}
        {thaoTac.lyDo && <p className="px-1.5 py-1 text-xs text-muted-foreground">{thaoTac.lyDo}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
