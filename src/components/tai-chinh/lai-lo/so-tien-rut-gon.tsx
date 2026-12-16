/**
 * Số tiền đầy đủ từ 768px ("166.250.000 ₫"), rút gọn trên điện thoại ("166,3 tr") — spec §7. Cả hai bản cùng nằm
 * trong DOM (CSS chọn bản hiện), nên trình đọc màn hình và test đều thấy số đầy đủ qua `formatVnd`.
 */
import { formatVnd } from "@/lib/format";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import { cn } from "@/lib/utils";

export function SoTienRutGon({ vnd, className }: { vnd: number; className?: string }) {
  return (
    <>
      <span className={cn("hidden md:inline", className)}>{formatVnd(vnd)}</span>
      <span aria-hidden className={cn("md:hidden", className)}>
        {rutTrieu(vnd)}
      </span>
    </>
  );
}
