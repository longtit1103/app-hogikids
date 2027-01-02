"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { ExpenseDeleteDialog } from "@/components/expenses/expense-delete-dialog";
import { ExpenseFormModal, type ExpenseFormModalProps } from "@/components/expenses/expense-form-modal";
import {
  DanhMucDong,
  KenhDong,
  NgayDong,
  NhanNguonDong,
  NhanTruThe,
  tenDanhMucDong,
  ThaoTacDong,
} from "@/components/expenses/expense-row-parts";
import { ExpenseTableToolbar } from "@/components/expenses/expense-table-toolbar";
import { SuaTienTruocMocModal } from "@/components/expenses/sua-tien-truoc-moc-modal";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import type { ExpenseListParams, ExpenseRow } from "@/lib/expenses/expense-queries";
import { laChuaToiNgay, nhanNgayChi } from "@/lib/expenses/so-chi-phi-dieu-huong";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { lyDoKhongSuaTienTruocMoc } from "@/lib/no-phai-tra/sua-tien-truoc-moc";
import { docSoTrang } from "@/lib/pagination";
import { PAGE_SIZE } from "@/lib/page-size";
import { cn } from "@/lib/utils";

const VALID_SORTS = ["date_desc", "date_asc", "amount_desc", "amount_asc"] as const;

function isValidSort(v: string | null): v is ExpenseListParams["sort"] {
  return (VALID_SORTS as readonly string[]).includes(v ?? "");
}

/**
 * Bảng Sổ chi phí. Bộ lọc đọc thẳng từ URL (nguồn chuẩn duy nhất, cùng cơ chế `ExpenseTableToolbar` và thanh
 * tỉ lệ danh mục) — không cần props lọc từ RSC. Từ 1280: bảng thật 7 cột (tiêu đề dính); dưới đó: thẻ 2 tầng
 * (ngày · danh mục · số tiền / mô tả / kênh · nguồn · thao tác) — bảng 7 cột không vừa mà không cuộn ngang.
 */
type ExpenseTableProps = {
  rows: ExpenseRow[];
  count: number;
  totalAmount: number;
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  /** Có `chi-phi:sua` (server tính). Thiếu/false ⇒ không nút Sửa/Xóa trên dòng (action vẫn tự chặn). */
  choPhepSua?: boolean;
  /** Thẻ cho ô "Trừ vào thẻ" của form sửa (chỉ có sau khi bật theo dõi nợ phải trả). */
  theTinDung?: ExpenseFormModalProps["theTinDung"];
  /** Xem `ExpenseFormModalProps.coHoSoViShopeeAds`. */
  coHoSoViShopeeAds?: boolean;
  /** Mốc M (null/thiếu = chưa bật theo dõi nợ phải trả) — chỉ để quyết định hiện lối "Sửa số tiền (trước ngày bật)". */
  mocM?: Date | null;
  /** Người xem là CHỦ SHOP — lối sửa số tiền trước mốc chỉ dành cho chủ shop (action vẫn tự chặn vai khác). */
  laChuShop?: boolean;
  /** Hôm nay do server truyền (không đọc đồng hồ ở client ⇒ không lệch lúc hydrate quanh nửa đêm). */
  homNay?: Date;
  /** Nút bên phải thanh lọc ("+ Thêm chi phí", menu ⋯). */
  hanhDong?: React.ReactNode;
};

const TH = "sticky top-12 z-[1] bg-white px-3 py-2.5 text-left text-xs font-medium text-tq-chu-phu shadow-[0_1px_0_var(--hairline)]";

export function ExpenseTable({
  rows,
  count,
  totalAmount,
  categories,
  channels,
  choPhepSua = false,
  theTinDung,
  coHoSoViShopeeAds,
  mocM = null,
  laChuShop = false,
  homNay,
  hanhDong,
}: ExpenseTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [homNayMacDinh] = useState(() => new Date());
  const hom = homNay ?? homNayMacDinh;

  const [editingRow, setEditingRow] = useState<ExpenseRow | null>(null);
  const [deletingRow, setDeletingRow] = useState<ExpenseRow | null>(null);
  const [suaTienRow, setSuaTienRow] = useState<ExpenseRow | null>(null);

  const rawSort = searchParams.get("sap_xep");
  const sort: ExpenseListParams["sort"] = isValidSort(rawSort) ? rawSort : "date_desc";
  const page = docSoTrang(searchParams.get("trang"));

  const hasAnyFilter = Boolean(
    searchParams.get("q") || searchParams.get("danh_muc") || searchParams.get("kenh") || searchParams.get("nguon"),
  );

  function setSort(next: ExpenseListParams["sort"]) {
    const params = new URLSearchParams(searchParams);
    if (next === "date_desc") params.delete("sap_xep");
    else params.set("sap_xep", next);
    params.delete("trang");
    params.set("tab", "chi-phi");
    router.replace(`${pathname}?${params.toString()}`);
  }

  function clearFilters() {
    const params = new URLSearchParams(searchParams);
    for (const key of ["q", "danh_muc", "kenh", "nguon", "trang"]) params.delete(key);
    params.set("tab", "chi-phi");
    router.replace(`${pathname}?${params.toString()}`);
  }

  function pageHref(nextPage: number): string {
    const params = new URLSearchParams(searchParams);
    params.set("trang", String(nextPage));
    params.set("tab", "chi-phi");
    return `${pathname}?${params.toString()}`;
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const tuDong = count === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const denDong = Math.min(count, page * PAGE_SIZE);

  // Dòng ngày < M đủ tư cách (cùng luật thuần với server): lối DUY NHẤT đổi số tiền, tự ghi điều chỉnh mở sổ.
  const coTheSuaTienTruocMoc = (row: ExpenseRow) =>
    choPhepSua && laChuShop && row.source !== "ADS_API" && mocM !== null && lyDoKhongSuaTienTruocMoc(row, mocM) === null;

  function thaoTac(row: ExpenseRow) {
    return (
      <ThaoTacDong
        row={row}
        choPhepSua={choPhepSua}
        coTheSuaTienTruocMoc={coTheSuaTienTruocMoc(row)}
        onSua={setEditingRow}
        onXoa={setDeletingRow}
        onSuaTien={setSuaTienRow}
      />
    );
  }

  // Gọi như hàm thường (`{renderX()}`) — KHÔNG dùng thẻ JSX `<RenderX />` — hàm khai báo trong thân component
  // là "kiểu component mới" ở mỗi lần render ⇒ React unmount/remount cả cây (mất focus ô tìm kiếm).
  function renderSortHead(nhan: string, giam: ExpenseListParams["sort"], tang: ExpenseListParams["sort"], canPhai: boolean) {
    const active = sort === giam || sort === tang;
    return (
      <button
        type="button"
        onClick={() => setSort(sort === giam ? tang : giam)}
        className={cn("flex items-center gap-1 hover:text-ink", canPhai && "ml-auto")}
      >
        {nhan}
        {active ? (
          sort === giam ? (
            <ArrowDown className="size-3.5" />
          ) : (
            <ArrowUp className="size-3.5" />
          )
        ) : (
          <ChevronsUpDown className="size-3.5 opacity-40" />
        )}
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-hairline bg-white">
      <div className="flex flex-col gap-2.5 p-3 md:p-4">
        <ExpenseTableToolbar categories={categories} channels={channels} hanhDong={hanhDong} />
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-hairline px-6 py-12 text-center">
          <p className="text-sm font-medium text-tq-chu-dam">Không có khoản chi nào khớp</p>
          <p className="text-sm text-muted-foreground">Thử bỏ bớt bộ lọc hoặc đổi khoảng ngày.</p>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center text-sm text-primary underline"
            >
              Xóa lọc
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Từ 1280: bảng thật */}
          <table className="hidden w-full table-fixed border-t border-hairline text-sm xl:table">
            <colgroup>
              <col className="w-[92px]" />
              <col className="w-[160px]" />
              <col />
              <col className="w-[120px]" />
              <col className="w-[130px]" />
              <col className="w-[104px]" />
              <col className="w-[132px]" />
            </colgroup>
            <thead>
              <tr>
                <th className={TH}>{renderSortHead("Ngày", "date_desc", "date_asc", false)}</th>
                <th className={TH}>Danh mục</th>
                <th className={TH}>Mô tả</th>
                <th className={TH}>
                  Kênh
                  <DauHoiThuatNgu khoa="kenh" nhan="Kênh" />
                </th>
                <th className={cn(TH, "text-right")}>{renderSortHead("Số tiền", "amount_desc", "amount_asc", true)}</th>
                <th className={TH}>
                  Nguồn
                  <DauHoiThuatNgu khoa="nguon-cp" nhan="Nguồn" />
                </th>
                <th className={cn(TH, "text-right")}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-hairline align-top">
                  <td className="px-3 py-2.5">
                    <NgayDong row={row} homNay={hom} />
                  </td>
                  <td className="px-3 py-2.5">
                    <DanhMucDong row={row} />
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="block truncate" title={row.description}>
                      {row.description || "—"}
                    </span>
                    <NhanTruThe tenThe={row.tenThe} />
                  </td>
                  <td className="px-3 py-2.5">
                    <KenhDong row={row} />
                  </td>
                  <td className="px-3 py-2.5 text-right text-sm font-medium whitespace-nowrap text-tq-chu-dam tabular-nums">
                    {formatVnd(row.amount)}
                  </td>
                  <td className="px-3 py-2.5">
                    <NhanNguonDong row={row} />
                  </td>
                  <td className="px-2 py-1.5">{thaoTac(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Dưới 1280: thẻ 2 tầng */}
          <ul className="flex flex-col xl:hidden">
            {rows.map((row) => {
              const dm = tenDanhMucDong(row);
              return (
                <li key={row.id} className="flex flex-col gap-1 border-t border-hairline px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm text-tq-chu-dam">
                      <span className="text-muted-foreground">{nhanNgayChi(row.date, hom)}</span>
                      {" · "}
                      <span className={cn(row.categoryIsHidden && "text-muted-foreground")}>
                        {dm.phu ? `${dm.chinh} (${dm.phu})` : dm.chinh}
                      </span>
                      {laChuaToiNgay(row.date, hom) && (
                        <span className="block text-xs text-muted-foreground">chưa tới ngày</span>
                      )}
                    </p>
                    <span className="flex-none text-sm font-semibold whitespace-nowrap text-tq-chu-dam tabular-nums">
                      {formatVnd(row.amount)}
                    </span>
                  </div>
                  <p className="text-sm text-tq-chu">{row.description || "—"}</p>
                  <NhanTruThe tenThe={row.tenThe} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <KenhDong row={row} khongGan="Không gắn kênh" />
                      <NhanNguonDong row={row} />
                    </span>
                    {thaoTac(row)}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-2 border-t border-hairline px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              <span>
                Tổng: {count} khoản — {formatVnd(totalAmount)}
              </span>
              <span className="ml-2 text-xs">
                {tuDong}–{denDong} / {count}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <Link
                href={pageHref(Math.max(1, page - 1))}
                aria-disabled={page <= 1}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-md px-3 hover:bg-surface-soft md:min-h-9",
                  page <= 1 && "pointer-events-none opacity-40",
                )}
              >
                ‹ Trước
              </Link>
              <span className="px-1 text-xs">
                Trang {Math.min(page, totalPages)}/{totalPages}
              </span>
              <Link
                href={pageHref(Math.min(totalPages, page + 1))}
                aria-disabled={page >= totalPages}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-md px-3 hover:bg-surface-soft md:min-h-9",
                  page >= totalPages && "pointer-events-none opacity-40",
                )}
              >
                Sau ›
              </Link>
            </div>
          </div>
        </>
      )}

      <ExpenseFormModal
        open={Boolean(editingRow)}
        onOpenChange={(o) => !o && setEditingRow(null)}
        categories={categories}
        channels={channels}
        expense={editingRow ?? undefined}
        theTinDung={theTinDung}
        mocKhoaSo={mocM ? formatNgayVn(mocM, "yyyy-MM-dd") : null}
        coHoSoViShopeeAds={coHoSoViShopeeAds}
      />
      <SuaTienTruocMocModal
        open={Boolean(suaTienRow)}
        onOpenChange={(o) => !o && setSuaTienRow(null)}
        expense={suaTienRow}
        mocM={mocM}
      />
      <ExpenseDeleteDialog
        open={Boolean(deletingRow)}
        onOpenChange={(o) => !o && setDeletingRow(null)}
        expense={deletingRow}
      />
    </div>
  );
}
