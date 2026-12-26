"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { OrderStatus } from "@/generated/prisma/browser";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { useOTimKiemUrl } from "@/components/shell/use-o-tim-kiem-url";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { KENH_BAN_TRUC_TIEP } from "@/lib/channels/kenh-ban-truc-tiep";
import { usesRealPlatformFee } from "@/lib/channels/real-fee-channels";
import { formatVnd } from "@/lib/format";
import { ORDER_STATUS_META } from "@/lib/orders/order-status-meta";
import type { OrderListRow } from "@/lib/queries/orders";
import { TU_DIEN_KENH } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";
import { PAGE_SIZE } from "@/lib/page-size";

const STATUS_OPTIONS = (Object.entries(ORDER_STATUS_META) as [OrderStatus, { slug: string; label: string }][]).map(
  ([status, meta]) => ({ status, ...meta })
);

/**
 * Hàng của tab: dòng đơn gốc; bản chủ shop có thêm `laiTruocQuangCao` (lãi của riêng đơn). Bản che KHÔNG có trường
 * này ⇒ cột "Lãi trước quảng cáo" không vẽ (kiểm theo dữ liệu thật, không theo cờ riêng).
 */
export type DongDonTab = OrderListRow & { laiTruocQuangCao?: number };

/** Đếm đơn theo trạng thái cho chip (cùng kỳ + kênh + `q`, KHÔNG theo `trang_thai`). */
export type DemTrangThaiTab = { tatCa: number; theoTrangThai: Record<OrderStatus, number> };

/**
 * Tab "Đơn hàng" (mặc định) của `/kenh/:id` — bảng đơn READ-ONLY thuộc đúng
 * kênh trong kỳ toàn cục. Search + chip trạng thái cập nhật `?q=`/`?trang_thai=`
 * (CÙNG slug phase 3 — `ORDER_STATUS_META`) trên URL của TRANG kênh (không
 * phải `/don-hang`) → page.tsx refetch `getOrderListPage`. Chip là link thật
 * (đổi lọc = đổi URL, mở được ở tab khác); giữ nguyên `tu`/`den`/`range`/`tab`, chỉ reset `trang`.
 * Bảng khi khung đủ rộng (`@container`), dưới đó thẻ dọc. Tên khách CHỈ ở kênh bán trực tiếp (#396).
 */
export function ChannelOrdersTab({
  rows,
  total,
  page,
  channelId,
  channelName,
  dem,
}: {
  rows: DongDonTab[];
  total: number;
  page: number;
  channelId: string;
  channelName: string;
  dem: DemTrangThaiTab;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { q, setQ } = useOTimKiemUrl({ scroll: false });

  const selectedSlugs = (searchParams.get("trang_thai") ?? "").split(",").filter(Boolean);

  /** Href chip: bật/tắt một slug (null = "Tất cả" ⇒ bỏ lọc), reset `trang`, giữ mọi tham số khác. */
  function hrefChip(slug: string | null): string {
    const params = new URLSearchParams(searchParams);
    const next =
      slug === null ? [] : selectedSlugs.includes(slug) ? selectedSlugs.filter((s) => s !== slug) : [...selectedSlugs, slug];
    if (next.length) params.set("trang_thai", next.join(","));
    else params.delete("trang_thai");
    params.delete("trang");
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  function pageHref(nextPage: number): string {
    const params = new URLSearchParams(searchParams);
    params.set("trang", String(nextPage));
    return `${pathname}?${params.toString()}`;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  // Tên khách chỉ có (và chỉ tìm được) ở kênh bán trực tiếp; kênh sàn bỏ hẳn cột thay vì hiện "Khách sàn".
  const coTenKhach = channelId === KENH_BAN_TRUC_TIEP;
  const coLai = rows.some((o) => o.laiTruocQuangCao !== undefined);
  const dangLoc = selectedSlugs.length > 0 || q.trim() !== "";

  const chipClass = (dang: boolean): string =>
    cn(
      "inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap md:min-h-[34px]",
      dang ? "border-tq-chu-dam bg-tq-chu-dam text-white" : "border-[#d4d4d4] bg-white hover:bg-[#f7f7f7]"
    );

  const lai = (o: DongDonTab) =>
    o.laiTruocQuangCao === undefined ? null : o.laiTruocQuangCao < 0 ? (
      <span className="text-tq-xau-chu">{formatVnd(o.laiTruocQuangCao)}</span>
    ) : o.laiTruocQuangCao === 0 ? (
      <span className="text-[#6b6b6b]">—</span>
    ) : (
      <span className="text-tq-loi-nhuan-chu">+{formatVnd(o.laiTruocQuangCao)}</span>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
        <label className="min-w-0 flex-[1_1_220px] md:max-w-sm">
          <span className="sr-only">Tìm đơn</span>
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              coTenKhach ? "Tìm mã đơn, tên khách…" : usesRealPlatformFee(channelId) ? "Tìm mã đơn, mã sàn…" : "Tìm mã đơn…"
            }
            className="h-11 w-full text-base md:h-8 md:text-sm"
          />
        </label>
        <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap items-center gap-1.5">
          <Link href={hrefChip(null)} replace scroll={false} aria-current={selectedSlugs.length === 0 ? "true" : undefined} className={chipClass(selectedSlugs.length === 0)}>
            Tất cả <span className="text-xs opacity-85">{dem.tatCa}</span>
          </Link>
          {STATUS_OPTIONS.map((s) => {
            const dang = selectedSlugs.includes(s.slug);
            return (
              <Link key={s.status} href={hrefChip(s.slug)} replace scroll={false} aria-current={dang ? "true" : undefined} className={chipClass(dang)}>
                {s.label} <span className="text-xs opacity-85">{dem.theoTrangThai[s.status] ?? 0}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">
          {dangLoc ? "Không có đơn nào khớp bộ lọc" : `Chưa có đơn nào của ${channelName} trong kỳ`}
        </p>
      ) : (
        <div className="@container">
          {/* Khung rộng: bảng */}
          <Table className="hidden @[50rem]:table">
            <TableHeader>
              <TableRow>
                <TableHead>Mã</TableHead>
                <TableHead>Ngày</TableHead>
                {coTenKhach && <TableHead>Khách</TableHead>}
                <TableHead>SP</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Tổng tiền</TableHead>
                {coLai && (
                  <TableHead className="pr-5 text-right">
                    Lãi trước quảng cáo
                    <DauHoiThuatNgu noiDung={TU_DIEN_KENH["lai-truoc-qc-don"]} nhan="Lãi trước quảng cáo của đơn" />
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/don-hang?kenh=${channelId}&ky=tat_ca&don=${o.id}`} className="font-mono text-sm text-primary hover:underline">
                      {o.code}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">{formatNgayVn(o.orderedAt, "dd/MM HH:mm")}</TableCell>
                  {coTenKhach && <TableCell className="text-sm text-muted-foreground">{o.customerName ?? "—"}</TableCell>}
                  <TableCell className="text-sm">{o.itemCount} sp</TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} hoanMotPhan={o.hoanMotPhan} />
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{formatVnd(o.itemsTotal)}</TableCell>
                  {coLai && <TableCell className="pr-5 text-right text-sm tabular-nums">{lai(o)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Khung hẹp: thẻ dọc */}
          <div className="flex flex-col gap-2 px-3 @[50rem]:hidden">
            {rows.map((o) => (
              <div key={o.id} className="flex flex-col gap-1 rounded-lg border border-hairline p-3">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/don-hang?kenh=${channelId}&ky=tat_ca&don=${o.id}`}
                    className="inline-flex min-h-11 items-center font-mono text-sm break-all text-primary hover:underline"
                  >
                    {o.code}
                  </Link>
                  <OrderStatusBadge status={o.status} hoanMotPhan={o.hoanMotPhan} />
                </div>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>{formatNgayVn(o.orderedAt, "dd/MM HH:mm")}</span>
                  <span>{formatVnd(o.itemsTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>
                    {coTenKhach ? `${o.customerName ?? "—"} · ` : ""}
                    {o.itemCount} sp
                  </span>
                  {coLai ? (
                    <span>
                      lãi trước quảng cáo <b className="font-semibold">{lai(o)}</b>
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ebebeb] px-4 py-2 text-sm text-muted-foreground">
        <span>{rows.length === 0 ? "Chưa có đơn" : `Hiển thị ${from}–${to} / ${total}`}</span>
        <div className="flex items-center gap-1">
          <Link
            href={pageHref(Math.max(1, page - 1))}
            aria-label="Trang trước"
            aria-disabled={page <= 1}
            className={cn("grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-surface-soft md:min-h-8 md:min-w-8", page <= 1 && "pointer-events-none opacity-40")}
          >
            ‹
          </Link>
          <Link
            href={pageHref(Math.min(totalPages, page + 1))}
            aria-label="Trang sau"
            aria-disabled={page >= totalPages}
            className={cn("grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-surface-soft md:min-h-8 md:min-w-8", page >= totalPages && "pointer-events-none opacity-40")}
          >
            ›
          </Link>
        </div>
        <Link
          href={`/don-hang?kenh=${channelId}&ky=tat_ca`}
          className="inline-flex min-h-11 items-center text-[#1d4f91] underline underline-offset-2 md:min-h-8"
        >
          Xem tất cả ở Đơn hàng ›
        </Link>
      </div>
    </div>
  );
}
