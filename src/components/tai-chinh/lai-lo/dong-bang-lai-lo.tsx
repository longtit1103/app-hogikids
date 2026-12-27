/**
 * Một dòng của bảng Lãi/Lỗ (spec §6, §7). Một DOM cho mọi cỡ: dưới 1024 là thẻ hai tầng (nhãn + số tiền / % doanh
 * thu + so kỳ trước), từ 1024 là bốn cột. Bậc dòng thể hiện bằng nền + độ đậm (mốc kết quả, nhóm, khoản lẻ,
 * con/cháu thụt lề); dòng "Lợi nhuận ròng" nền tối, chữ sáng đạt AA.
 *
 * Mọi dòng có "?" (câu từ điển + hint + note, xem `noiDungHoiDong`); bản IN in thêm hint/note cạnh nhãn vì giấy
 * không có chuột để rê. Dòng cảnh báo (`warn`) giữ màu cảnh báo; riêng giá vốn thiếu dẫn thẳng sang chỗ sửa.
 */
import Link from "next/link";
import { ChevronDown, TriangleAlert } from "lucide-react";

import { ChuHuyHieuSoKy } from "@/components/tai-chinh/chu-huy-hieu-so-ky";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatPercent, formatVnd } from "@/lib/format";
import type { PnlLineItem } from "@/lib/reports/pnl-line-items";
import { ID_DONG_TIN_DUNG_TIKTOK } from "@/lib/reports/pnl-line-items";
import type { HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { HREF_SKU_THIEU_GIA_VON, noiDungHoiDong, nhanHienThi } from "@/lib/tai-chinh/nhan-dong-lai-lo";
import { thayChuCam } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

/**
 * Cột bảng từ 1024 (và khi in): Khoản mục | Số tiền | % doanh thu | So kỳ trước. Viết nguyên chữ class (không ghép
 * chuỗi) để Tailwind quét được.
 */
export const COT_BANG_LAI_LO =
  "lg:grid-cols-[minmax(0,1fr)_150px_130px_160px] print:grid-cols-[minmax(0,1fr)_150px_130px_160px]";
const BAC_LUI_PX = 20;

const MAU_SO_SANH: Record<HuyHieu["tone"], string> = {
  tot: "text-tq-tot-chu",
  xau: "text-tq-xau-chu",
  trung: "text-tq-chu-phu",
};
const MAU_SO_SANH_NEN_TOI: Record<HuyHieu["tone"], string> = {
  tot: "text-[#7ee2a8]",
  xau: "text-[#ffb4a8]",
  trung: "text-[#d8d8d8]",
};

export type DongBangLaiLoProps = {
  item: PnlLineItem;
  /** `displayValue(item)`: dòng trừ mang dấu âm. */
  soTien: number;
  /** % doanh thu; null khi doanh thu ≤ 0. */
  tiLe: number | null;
  huyHieu: HuyHieu;
  coCon: boolean;
  mo: boolean;
  onToggle: () => void;
  /** Đã qua `resolvePnlDrillHref`; vắng ⇒ nhãn không bấm được. */
  href?: string;
  /** Chỉ dòng tổng cuối: gắn nhãn "tạm tính". */
  tamTinh: boolean;
  /**
   * Link của dấu cảnh báo "thiếu giá vốn" ở dòng COGS, đã neo kỳ đang xem (`resolvePnlDrillHref`) để số mã bên `/san-pham`
   * cùng kỳ với cảnh báo; vắng ⇒ link không kỳ (trang mở theo kỳ đã lưu).
   */
  hrefThieuGiaVon?: string;
};

function chuSoTien(item: PnlLineItem, soTien: number): string {
  if (item.aside) return `(${formatVnd(soTien)})`;
  if (item.id === ID_DONG_TIN_DUNG_TIKTOK && soTien > 0) return `+${formatVnd(soTien)}`;
  return formatVnd(soTien);
}

export function DongBangLaiLo({ item, soTien, tiLe, huyHieu, coCon, mo, onToggle, href, tamTinh, hrefThieuGiaVon }: DongBangLaiLoProps) {
  const { nhan } = nhanHienThi(item);
  const tong = item.kind === "total";
  const bac = item.depth ?? 0;
  const chuThichIn = [item.hint, item.note]
    .filter((s): s is string => Boolean(s))
    .map(thayChuCam)
    .join(" ");

  const kieuDong = tong
    ? "rounded-b-xl bg-[#1a1a1a] font-bold text-white"
    : item.kind === "subtotal"
      ? "bg-[#f3f3f3] font-bold text-tq-chu-dam"
      : item.kind === "group"
        ? "bg-[#fafafa] font-semibold text-tq-chu-dam"
        : "text-tq-chu";
  const mauSoSanh = (tong ? MAU_SO_SANH_NEN_TOI : MAU_SO_SANH)[huyHieu.tone];
  const mauSo = tong ? (soTien >= 0 ? "text-[#7ee2a8]" : "text-[#ffb4a8]") : item.aside ? "text-tq-chu-phu italic" : "";

  return (
    <div
      role="row"
      data-id={item.id}
      onClick={(e) => {
        // Bấm vào vùng trống của dòng nhóm cũng thu/bung (như bản mẫu); link/nút/"?" tự xử lý, không lan lên.
        if (coCon && !(e.target as HTMLElement).closest("a,button")) onToggle();
      }}
      className={cn(
        "grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-t border-[#ececec] px-4 py-2 text-[14px] lg:gap-x-4 print:gap-x-4",
        COT_BANG_LAI_LO,
        coCon && "cursor-pointer",
        kieuDong,
      )}
    >
      <div role="cell" className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-1" style={{ paddingLeft: bac * BAC_LUI_PX }}>
          {coCon ? (
            <button
              type="button"
              aria-expanded={mo}
              aria-label={`${mo ? "Thu gọn" : "Bung"} ${nhan}`}
              onClick={onToggle}
              className={cn(
                "relative inline-grid size-[22px] flex-none place-items-center rounded p-0 before:absolute before:-inset-[11px] before:content-[''] print:hidden",
                tong ? "text-white" : "text-[#4d4d4d]",
              )}
            >
              <ChevronDown className={cn("size-4 transition-transform", !mo && "-rotate-90")} aria-hidden />
            </button>
          ) : (
            <span aria-hidden className="w-[22px] flex-none print:hidden" />
          )}
          {href ? (
            <Link
              href={href}
              className={cn(
                "underline decoration-[#9a9a9a] underline-offset-[3px] hover:decoration-current",
                item.warn && "text-warning",
              )}
            >
              {nhan}
            </Link>
          ) : (
            <span className={cn(item.aside && "italic", item.warn && "text-warning")}>{nhan}</span>
          )}
          <DauHoiThuatNgu
            noiDung={noiDungHoiDong(item)}
            nhan={nhan}
            className={tong ? "border-[#aaa] bg-[#1a1a1a] text-white hover:text-white aria-expanded:text-white" : undefined}
          />
          {tamTinh ? (
            <span className="ml-1.5 inline-flex items-center rounded-full bg-[#3a3a3a] px-2 py-px text-[11px] font-semibold text-[#f1f1f1]">
              tạm tính
              <DauHoiThuatNgu
                khoa="tam-tinh"
                nhan="tạm tính"
                className="border-[#aaa] bg-[#1a1a1a] text-white hover:text-white aria-expanded:text-white"
              />
            </span>
          ) : null}
          {item.warn ? (
            item.id === "cogs" && item.warnCoDich !== false ? (
              <Link
                href={hrefThieuGiaVon ?? HREF_SKU_THIEU_GIA_VON}
                title="Có SKU thiếu giá vốn — không tính được giá vốn đầy đủ"
                aria-label="Có SKU thiếu giá vốn, mở danh sách để sửa"
                className="relative inline-flex size-4 flex-none items-center text-warning before:absolute before:-inset-3.5 before:content-['']"
              >
                <TriangleAlert className="size-3.5" aria-hidden />
              </Link>
            ) : (
              <span title={item.hint} className="inline-flex flex-none text-warning">
                <TriangleAlert className="size-3.5" aria-hidden />
                <span className="sr-only">Cần kiểm tra dòng này</span>
              </span>
            )
          ) : null}
        </div>
        {chuThichIn ? (
          <p className="mt-0.5 hidden text-[11px] font-normal text-tq-chu-phu italic print:block" style={{ paddingLeft: bac * BAC_LUI_PX + 22 }}>
            {chuThichIn}
          </p>
        ) : null}
      </div>
      <div role="cell" className={cn("text-right tabular-nums", tong && "text-[15px]", mauSo)}>
        {chuSoTien(item, soTien)}
      </div>
      <div
        role="cell"
        className={cn(
          "text-[12.5px] font-normal tabular-nums lg:text-right lg:text-[14px] print:text-right",
          tong ? "text-[#d8d8d8]" : "text-tq-chu-phu",
        )}
      >
        <span className="sr-only">Phần trăm doanh thu: </span>
        {tiLe === null ? "—" : formatPercent(tiLe)}
      </div>
      <div
        role="cell"
        data-tone={huyHieu.tone}
        className={cn("text-right text-[12.5px] font-medium whitespace-nowrap", mauSoSanh)}
      >
        <span className="sr-only">So kỳ trước: </span>
        <ChuHuyHieuSoKy chu={huyHieu.chu} day={huyHieu.day} />
      </div>
    </div>
  );
}
