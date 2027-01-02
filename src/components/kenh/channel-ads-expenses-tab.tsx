"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";

import { ExpenseDeleteDialog } from "@/components/expenses/expense-delete-dialog";
import { ExpenseFormModal } from "@/components/expenses/expense-form-modal";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adsSourceLabel } from "@/lib/ads-source-label";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { laChiPhiNapAdsViShopee } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";
import { formatVnd } from "@/lib/format";

/** Route "Xem log" cho dòng ADS_API — GIỐNG HỆT `expense-table.tsx` (phase 4), không tự chế văn án khác. */
const ADS_LOG_HREF = "/cai-dat#ket-noi";

/** Badge nguồn ghi — copy NGUYÊN VĂN `expense-table.tsx` để nhãn khớp tuyệt đối phase 4 (không tự đổi chữ "Tự động"/"Nhập tay"). */
function sourceBadge(row: Pick<ExpenseRow, "source" | "refId">) {
  if (laChiPhiNapAdsViShopee(row)) return <Badge className="bg-surface-cream-strong text-ink">Ví Shopee</Badge>;
  switch (row.source) {
    case "ADS_API":
      return <Badge className="bg-surface-cream-strong text-ink">Ads API</Badge>;
    case "RECURRING":
      return <Badge variant="outline">Định kỳ</Badge>;
    case "IMPORT":
      return <Badge variant="outline">Import</Badge>;
    default:
      return null; // MANUAL — trống theo brief
  }
}

/**
 * Tab "Chi phí quảng cáo" của `/kenh/:id` — mọi khoản danh mục "ads" gắn ĐÚNG kênh
 * trong kỳ. Sửa/Xóa tái dùng nguyên `ExpenseFormModal`/`ExpenseDeleteDialog`
 * (phase 4) + khóa dòng ADS_API y hệt `expense-table.tsx` (text-link "Xem
 * log" thay ✎, 🗑 disabled cùng tooltip nguyên văn).
 */
export function ChannelAdsExpensesTab({
  rows,
  categories,
  channels,
  doanhThuTrenQc,
  choPhepSua,
  adsTinDungTang = 0,
  nutGhi,
  mocKhoaSo,
  coHoSoViShopeeAds,
}: {
  rows: ExpenseRow[];
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  /** Mỗi 1 đ quảng cáo đi kèm bao nhiêu đ doanh thu (số của thẻ Quảng cáo ở đầu trang); `null` = không quảng cáo. */
  doanhThuTrenQc: number | null;
  /** `chi-phi:sua` — thiếu thì không nút sửa/xoá (action cũng tự từ chối). */
  choPhepSua: boolean;
  /** Tín dụng TikTok tặng Lãi/Lỗ đã trừ trong kỳ — > 0 thì nói rõ bảng này là chi tiêu sàn báo, chưa trừ. */
  adsTinDungTang?: number;
  /** Nút "+ Ghi chi phí quảng cáo" ở trạng thái trống (null/vắng khi không có quyền `chi-phi:sua`). */
  nutGhi?: React.ReactNode;
  /** Xem `ExpenseFormModalProps.mocKhoaSo`. */
  mocKhoaSo: string | null;
  /** Xem `ExpenseFormModalProps.coHoSoViShopeeAds`. */
  coHoSoViShopeeAds: boolean;
}) {
  const [editingRow, setEditingRow] = useState<ExpenseRow | null>(null);
  const [deletingRow, setDeletingRow] = useState<ExpenseRow | null>(null);

  const totalAds = rows.reduce((sum, r) => sum + r.amount, 0);

  function renderRowActions(row: ExpenseRow) {
    if (!choPhepSua) return null;
    if (row.source === "ADS_API") {
      const tuViShopee = laChiPhiNapAdsViShopee(row);
      return (
        <div className="flex items-center justify-end gap-1 md:gap-3">
          {!tuViShopee && (
            <Link href={ADS_LOG_HREF} className="inline-flex min-h-11 items-center text-sm text-primary hover:underline md:min-h-0">
              Xem log
            </Link>
          )}
          <button
            type="button"
            disabled
            title={
              tuViShopee
                ? "Tự ghi từ file ví Shopee đã nhập — không xóa tay"
                : "Số ads tự về từ Meta/TikTok, chốt mỗi đêm — không xóa tay"
            }
            className="grid min-h-11 min-w-11 cursor-not-allowed place-items-center text-muted-foreground opacity-50 md:min-h-0 md:min-w-0"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      );
    }
    return (
      <div className="flex items-center justify-end gap-1 md:gap-3">
        <button type="button" aria-label="Sửa" onClick={() => setEditingRow(row)} className="grid min-h-11 min-w-11 place-items-center text-muted-foreground hover:text-ink md:min-h-0 md:min-w-0">
          <Pencil className="size-4" />
        </button>
        <button type="button" aria-label="Xóa" onClick={() => setDeletingRow(row)} className="grid min-h-11 min-w-11 place-items-center text-muted-foreground hover:text-error md:min-h-0 md:min-w-0">
          <Trash2 className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
          <b className="text-[15px] font-semibold text-ink">Chưa có chi phí quảng cáo nào gắn kênh này</b>
          <span>Kỳ này chưa có khoản quảng cáo nào gắn kênh.</span>
          {nutGhi}
        </div>
      ) : (
        <div>
          {/* Desktop: bảng */}
          <Table className="hidden md:table">
            <TableHeader>
              <TableRow>
                <TableHead>Ngày</TableHead>
                <TableHead>Nguồn quảng cáo</TableHead>
                <TableHead>Mô tả</TableHead>
                <TableHead className="text-right">Số tiền</TableHead>
                <TableHead>Nguồn ghi</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-sm">{formatNgayVn(row.date, "dd/MM/yyyy")}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{adsSourceLabel(row.adsSource)}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate" title={row.description}>
                    {row.description || "—"}
                  </TableCell>
                  <TableCell className="text-right text-sm">{formatVnd(row.amount)}</TableCell>
                  <TableCell>{sourceBadge(row)}</TableCell>
                  <TableCell>{renderRowActions(row)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Mobile: card dọc */}
          <div className="flex flex-col gap-2 p-3 md:hidden">
            {rows.map((row) => (
              <div key={row.id} className="flex flex-col gap-1.5 rounded-lg border border-hairline p-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline">{adsSourceLabel(row.adsSource)}</Badge>
                  <span className="text-sm font-medium text-ink">{formatVnd(row.amount)}</span>
                </div>
                <p className="text-sm text-ink">{row.description || "—"}</p>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{formatNgayVn(row.date, "dd/MM/yyyy")}</span>
                  {sourceBadge(row) ?? <span />}
                </div>
                <div className="flex justify-end">{renderRowActions(row)}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-1 border-t border-hairline px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>Tổng quảng cáo: {formatVnd(totalAds)}</span>
            <span>
              {doanhThuTrenQc === null
                ? "Kênh này không chạy quảng cáo"
                : `mỗi 1 đ quảng cáo đi kèm ${doanhThuTrenQc.toFixed(1).replace(".", ",")} đ doanh thu`}
            </span>
          </div>
          {adsTinDungTang > 0 && (
            <p className="border-t border-hairline px-4 py-2 text-xs text-muted-foreground" data-testid="bang-ads-chua-tru-tin-dung">
              Bảng = chi tiêu sàn báo — chưa trừ tín dụng TikTok tặng ({formatVnd(adsTinDungTang)} trong kỳ). Tỉ lệ doanh
              thu trên mỗi 1 đ quảng cáo tính trên chi phí quảng cáo của Lãi/Lỗ (đã trừ khoản đó).
            </p>
          )}
        </div>
      )}

      <ExpenseFormModal
        ghiNapTheOSoChiPhi
        open={Boolean(editingRow)}
        onOpenChange={(o) => !o && setEditingRow(null)}
        categories={categories}
        channels={channels}
        expense={editingRow ?? undefined}
        mocKhoaSo={mocKhoaSo}
        coHoSoViShopeeAds={coHoSoViShopeeAds}
      />
      <ExpenseDeleteDialog
        open={Boolean(deletingRow)}
        onOpenChange={(o) => !o && setDeletingRow(null)}
        expense={deletingRow}
      />
    </div>
  );
}
