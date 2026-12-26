/**
 * Bảng của các mục Nội dung: khung đủ rộng (≥ 900px) là bảng, hẹp hơn thì mỗi dòng một thẻ hai cột — một lớp đánh dấu
 * duy nhất, không cuộn ngang. Khối bọc phải có `@container`. Ngưỡng cao hơn bảng KOC vì số ở đây mang thêm nhãn "sàn báo".
 */
import { cn } from "@/lib/utils";

export const BANG_ND = "block w-full text-[13px] @min-[900px]:table";
export const DAU_ND = "hidden @min-[900px]:table-header-group";
export const THAN_ND = "block @min-[900px]:table-row-group";
export const DONG_ND = "grid grid-cols-2 gap-x-3.5 gap-y-1.5 border-b border-hairline py-3 last:border-0 @min-[900px]:table-row";

export function Cot({ children, trai }: { children: React.ReactNode; trai?: boolean }) {
  return (
    <th className={cn("border-b border-hairline px-1 py-1.5 align-bottom text-xs font-normal text-muted-foreground first:pl-0 last:pr-0", trai ? "text-left" : "text-right")}>
      {children}
    </th>
  );
}

/** Ô tên đầu dòng: ở dạng bảng cắt một dòng (rê chuột xem đủ), ở dạng thẻ xuống dòng cho đọc hết. */
export function OTen({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <td
      title={title}
      className="col-span-2 block min-w-0 font-medium break-words text-ink @min-[900px]:table-cell @min-[900px]:max-w-[240px] @min-[900px]:truncate @min-[900px]:py-1.5 @min-[900px]:pr-1 @min-[900px]:align-top @min-[900px]:font-normal"
    >
      {children}
    </td>
  );
}

/** Một ô dữ liệu; `nhan` là tên cột, đứng trước giá trị ở dạng thẻ. `chu` = cột chữ, được xuống dòng. */
export function ODong({ nhan, chu, rong, children }: { nhan: string; chu?: boolean; rong?: boolean; children: React.ReactNode }) {
  return (
    <td
      data-n={nhan}
      className={cn(
        "flex min-w-0 flex-wrap items-baseline justify-between gap-x-1 before:text-xs before:text-muted-foreground before:content-[attr(data-n)]",
        "@min-[900px]:table-cell @min-[900px]:px-1 @min-[900px]:py-1.5 @min-[900px]:align-top @min-[900px]:before:content-none @min-[900px]:last:pr-0",
        chu ? "@min-[900px]:text-left" : "@min-[900px]:text-right",
        rong && "col-span-2",
      )}
    >
      <span
        className={cn(
          "ml-auto block text-right tabular-nums text-ink @min-[900px]:text-muted-foreground",
          // Nhãn "sàn báo" được xuống dòng dưới số; số và "₫" thì không bao giờ tách nhau.
          chu ? "break-words @min-[900px]:text-left" : "whitespace-nowrap [&>span]:flex-wrap [&>span]:justify-end",
        )}
      >
        {children}
      </span>
    </td>
  );
}
