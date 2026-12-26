/**
 * Đầu trang của ba trang con thuộc mục Tài chính (Chi phí nhập hàng, Nợ phải trả, Thùng rác): link quay lại
 * "‹ Tài chính" (về đúng tab nơi người dùng đi ra) + tiêu đề + dòng phụ. Chỉ là phần đầu trang — thân từng
 * trang giữ nguyên, cổng quyền nằm ở `page.tsx` của trang đó.
 */
import Link from "next/link";

export function DauTrangConTaiChinh({ tieuDe, dongPhu, href }: { tieuDe: string; dongPhu?: string; href: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Link
        href={href}
        data-testid="quay-lai-tai-chinh"
        className="-ml-2 inline-flex min-h-11 w-fit items-center rounded-md px-2 text-sm text-muted-foreground hover:underline"
      >
        ‹ Tài chính
      </Link>
      <h1 className="font-serif text-2xl text-ink">{tieuDe}</h1>
      {dongPhu ? <p className="text-sm text-muted-foreground">{dongPhu}</p> : null}
    </div>
  );
}
