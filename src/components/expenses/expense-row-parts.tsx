"use client";

/**
 * Mảnh dùng chung của dòng Sổ chi phí (bảng rộng ≥1280 và thẻ 2 tầng dưới đó) — một nơi quyết nhãn nguồn, chấm
 * danh mục/kênh, nhãn "trừ thẻ" và nút thao tác, để hai bố cục không lệch nhau.
 */
import Link from "next/link";
import { Pencil, PencilLine, Trash2 } from "lucide-react";

import { laChiPhiNapAdsViShopee } from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";
import { mauDanhMuc } from "@/lib/expenses/mau-danh-muc-chi-phi";
import { NHAN_NGUON, nguonHienThi, type NguonHienThi } from "@/lib/expenses/nhan-nguon-chi-phi";
import { laChuaToiNgay, nhanNgayChi } from "@/lib/expenses/so-chi-phi-dieu-huong";
import { cn } from "@/lib/utils";

/** Route "Xem log" cho dòng ADS_API — mục Kết nối màn Cài đặt. */
const ADS_LOG_HREF = "/cai-dat#ket-noi";

const ADS_SOURCE_LABEL: Record<string, string> = {
  META: "Meta",
  TIKTOK_ADS: "TikTok Ads",
  SHOPEE_ADS: "Shopee Ads",
};

const LOP_NGUON: Record<NguonHienThi, string> = {
  "ads-api": "bg-[#e3eefc] text-[#1d4f9c]",
  "dinh-ky": "bg-[#ece7fb] text-[#4a3a9a]",
  "nhap-tay": "bg-surface-soft text-tq-chu",
  import: "bg-[#fdf0dc] text-[#8a5a12]",
  "ky-vay": "bg-[#e6f4ec] text-[#1d6b45]",
};

export function NhanNguonDong({ row }: { row: Pick<ExpenseRow, "source" | "refId"> }) {
  const nguon = nguonHienThi(row);
  return (
    <span
      data-nguon={nguon}
      className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", LOP_NGUON[nguon])}
    >
      {laChiPhiNapAdsViShopee(row) ? "Ví Shopee" : NHAN_NGUON[nguon]}
    </span>
  );
}

/**
 * Nhãn nhỏ "trừ thẻ <tên>" dưới mô tả: khoản chi này cộng vào dư nợ thẻ, quỹ chỉ giảm lúc trả thẻ —
 * nhìn bảng phải biết ngay vì số tiền vẫn vào Lãi/Lỗ như mọi dòng.
 */
export function NhanTruThe({ tenThe }: { tenThe: string | null }) {
  if (tenThe === null) return null;
  return <span className="block text-xs text-muted-foreground">trừ thẻ {tenThe}</span>;
}

/** Tên danh mục + (dòng ads) nền tảng quảng cáo — tách hai tầng để bảng rộng in tầng phụ nhỏ bên dưới. */
export function tenDanhMucDong(row: ExpenseRow): { chinh: string; phu: string | null } {
  if (row.categoryId === "ads" && row.adsSource) {
    return { chinh: row.categoryName, phu: ADS_SOURCE_LABEL[row.adsSource] ?? row.adsSource };
  }
  return { chinh: row.categoryName, phu: null };
}

export function DanhMucDong({ row }: { row: ExpenseRow }) {
  const { chinh, phu } = tenDanhMucDong(row);
  return (
    <span className="flex items-start gap-2">
      <span
        aria-hidden="true"
        className="mt-1.5 size-2 flex-none rounded-full"
        style={{ backgroundColor: mauDanhMuc(row.categoryId) }}
      />
      <span className="min-w-0">
        <span className={cn("block truncate text-sm text-tq-chu-dam", row.categoryIsHidden && "text-muted-foreground")}>
          {chinh}
        </span>
        {phu && <span className="block text-xs text-muted-foreground">{phu}</span>}
      </span>
    </span>
  );
}

export function KenhDong({ row, khongGan = "—" }: { row: ExpenseRow; khongGan?: string }) {
  if (!row.channelName) return <span className="text-sm text-muted-foreground">{khongGan}</span>;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="size-2 flex-none rounded-full" style={{ backgroundColor: row.channelColor ?? undefined }} />
      <span className="truncate">{row.channelName}</span>
    </span>
  );
}

export function NgayDong({ row, homNay }: { row: ExpenseRow; homNay: Date }) {
  return (
    <span className="block text-sm">
      {nhanNgayChi(row.date, homNay)}
      {laChuaToiNgay(row.date, homNay) && <span className="block text-xs text-muted-foreground">chưa tới ngày</span>}
    </span>
  );
}

const NUT_ICON = "inline-grid size-11 place-items-center rounded-md text-muted-foreground xl:size-8";

/**
 * Thao tác của một dòng. Dòng Ads API: "Xem log" + nút xoá đã khoá (số ads tự về, chốt mỗi đêm, không xoá tay).
 * Dòng nạp quảng cáo từ ví Shopee cũng khoá nhưng không có "Xem log" (nhập bằng file, không có log đồng bộ).
 * Dòng khác: Sửa/Xóa theo `choPhepSua`; chủ shop + dòng ngày < M đủ tư cách còn lối "Sửa số tiền (trước ngày bật)".
 */
export function ThaoTacDong({
  row,
  choPhepSua,
  coTheSuaTienTruocMoc,
  onSua,
  onXoa,
  onSuaTien,
}: {
  row: ExpenseRow;
  choPhepSua: boolean;
  coTheSuaTienTruocMoc: boolean;
  onSua: (r: ExpenseRow) => void;
  onXoa: (r: ExpenseRow) => void;
  onSuaTien: (r: ExpenseRow) => void;
}) {
  if (row.source === "ADS_API") {
    const tuViShopee = laChiPhiNapAdsViShopee(row);
    return (
      <div className="flex items-center justify-end gap-1">
        {!tuViShopee && (
          <Link href={ADS_LOG_HREF} className="inline-flex min-h-11 items-center px-1 text-sm text-primary underline xl:min-h-8">
            Xem log
          </Link>
        )}
        <button
          type="button"
          disabled
          aria-label="Xóa (khóa)"
          title={
            tuViShopee
              ? "Tự ghi từ file ví Shopee đã nhập — không xóa tay"
              : "Số ads tự về từ Meta/TikTok, chốt mỗi đêm — không xóa tay"
          }
          className={cn(NUT_ICON, "cursor-not-allowed opacity-50")}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    );
  }
  if (!choPhepSua) return null;
  return (
    <div className="flex items-center justify-end gap-1">
      {coTheSuaTienTruocMoc && (
        <button
          type="button"
          aria-label="Sửa số tiền (trước ngày bật)"
          title="Sửa số tiền (trước ngày bật)"
          onClick={() => onSuaTien(row)}
          className={cn(NUT_ICON, "hover:text-ink")}
        >
          <PencilLine className="size-4" />
        </button>
      )}
      <button type="button" aria-label="Sửa" onClick={() => onSua(row)} className={cn(NUT_ICON, "hover:text-ink")}>
        <Pencil className="size-4" />
      </button>
      <button type="button" aria-label="Xóa" onClick={() => onXoa(row)} className={cn(NUT_ICON, "hover:text-error")}>
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
