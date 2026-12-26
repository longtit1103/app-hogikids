/**
 * Thanh tỉ lệ chi phí theo danh mục (thay biểu đồ tròn/cột): một thanh 100% + chip "Tên số · %". Chip là LINK
 * bật/tắt bộ lọc `danh_muc` (giữ mọi tham số khác, bỏ `trang`) nên không cần JS phía client. Đoạn thanh chỉ bấm
 * được từ 768 (dưới đó đoạn quá hẹp để chạm đúng — chỉ còn chip).
 *
 * Thuần hiển thị, không hook: dùng được ở server component.
 */
import Link from "next/link";

import { mauDanhMuc } from "@/lib/expenses/mau-danh-muc-chi-phi";
import { hrefSoChiPhi } from "@/lib/expenses/so-chi-phi-dieu-huong";
import type { ExpenseSummary } from "@/lib/expenses/expense-queries";
import { formatPercent, formatVnd } from "@/lib/format";
import type { SearchParamsTho } from "@/lib/tai-chinh/tham-so-tai-chinh";
import { cn } from "@/lib/utils";

/**
 * Bề rộng từng đoạn thanh theo % (một chữ số thập phân), TỔNG ĐÚNG 100: các đoạn trước làm tròn tới 0,1 còn
 * đoạn cuối nhận phần dư (không thì thanh hụt/tràn vài phần mười pixel). Chữ % trên chip KHÔNG dùng số này —
 * chip luôn là số làm tròn thật của chính danh mục đó.
 */
export function chiaTiLeDoan(soTien: readonly number[]): number[] {
  const tong = soTien.reduce((a, b) => a + b, 0);
  if (soTien.length === 0 || !(tong > 0)) return soTien.map(() => 0);
  const phanMuoi: number[] = [];
  let daChia = 0;
  soTien.forEach((x, i) => {
    const v = i === soTien.length - 1 ? Math.max(0, 1000 - daChia) : Math.round((x / tong) * 1000);
    phanMuoi.push(v);
    daChia += v;
  });
  return phanMuoi.map((v) => v / 10);
}

/** "32.700.000" — số tiền của chip không kèm ký hiệu (cả hàng chip chung một đơn vị, câu dưới thanh đã ghi ₫). */
function soTienTrongChip(vnd: number): string {
  return formatVnd(vnd).replace(/\s?₫$/, "");
}

export function ThanhTiLeDanhMuc({
  breakdown,
  tong,
  dangLoc,
  sp,
  phiSan = null,
}: {
  breakdown: ExpenseSummary["breakdown"];
  tong: number;
  /** Id danh mục đang lọc (`danh_muc` đã đối chiếu với danh sách thật). */
  dangLoc: readonly string[];
  sp: SearchParamsTho;
  /** Phí sàn của kỳ (số Pancake trên đơn) — số, hiện dòng "không nằm trong sổ"; `null` = kỳ không có đơn, ẩn. */
  phiSan?: number | null;
}) {
  if (breakdown.length === 0 || !(tong > 0)) return null;
  const doRong = chiaTiLeDoan(breakdown.map((b) => b.amount));
  const coLoc = dangLoc.length > 0;

  const hrefBatTat = (id: string): string => {
    const tiep = dangLoc.includes(id) ? dangLoc.filter((x) => x !== id) : [...dangLoc, id];
    return hrefSoChiPhi(sp, { danh_muc: tiep.length > 0 ? tiep.join(",") : undefined });
  };

  return (
    <section
      aria-label="Tỉ lệ chi phí theo danh mục"
      className="rounded-xl border border-hairline bg-white p-4 md:px-5 md:py-4"
    >
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-soft">
        {breakdown.map((b, i) => {
          const bat = dangLoc.includes(b.categoryId);
          return (
            <Link
              key={b.categoryId}
              href={hrefBatTat(b.categoryId)}
              aria-hidden="true"
              tabIndex={-1}
              scroll={false}
              title={`${b.name} ${formatVnd(b.amount)}`}
              data-doan-danh-muc={b.categoryId}
              className="pointer-events-none block h-full md:pointer-events-auto"
              style={{
                width: `${doRong[i]}%`,
                backgroundColor: mauDanhMuc(b.categoryId),
                opacity: coLoc && !bat ? 0.3 : 1,
              }}
            />
          );
        })}
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {breakdown.map((b) => {
          const bat = dangLoc.includes(b.categoryId);
          return (
            <li key={b.categoryId}>
              <Link
                href={hrefBatTat(b.categoryId)}
                aria-pressed={bat}
                scroll={false}
                data-chip-danh-muc={b.categoryId}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-[13px] whitespace-nowrap md:min-h-8",
                  bat
                    ? "border-tq-chu-dam bg-tq-chu-dam text-white"
                    : "border-hairline bg-white text-tq-chu hover:border-tq-chu-phu",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-2 flex-none rounded-full"
                  style={{ backgroundColor: mauDanhMuc(b.categoryId) }}
                />
                {`${b.name} ${soTienTrongChip(b.amount)} · ${formatPercent((b.amount / tong) * 100)}`}
              </Link>
            </li>
          );
        })}
      </ul>

      {phiSan !== null && (
        <p className="mt-2.5 text-xs text-tq-chu-phu">
          Phí sàn {formatVnd(phiSan)} không nằm trong sổ — trừ thẳng từ đơn, xem ở Lãi/Lỗ.
        </p>
      )}
    </section>
  );
}
