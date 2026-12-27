/**
 * Mảnh định dạng dùng chung của trang Sản phẩm: tiền không bị ngắt dòng giữa số và "₫", "N ngày" có dấu cách không
 * ngắt, "?" lấy từ `TU_DIEN_SAN_PHAM`, huy hiệu so cùng kỳ, cảnh báo nhỏ, chữ "mọi kênh". Chỉ dựng chữ từ số đã có —
 * KHÔNG tính lại lãi/biên ở đây (nằm ở `src/lib/san-pham/`).
 */
import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { ChuHuyHieuSoKy } from "@/components/tai-chinh/chu-huy-hieu-so-ky";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { formatSoDem, formatVnd } from "@/lib/format";
import { TU_DIEN_SAN_PHAM, type KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { cn } from "@/lib/utils";

/** "12 ngày" — dấu cách KHÔNG ngắt để số không rớt khỏi đơn vị. */
export const soNgay = (n: number): string => `${formatSoDem(n)}\u00A0ngày`;

/** "1.250.000 ₫" — một khối không ngắt dòng. Số âm dùng "−" (U+2212) do `formatVnd`. */
export function Tien({ v, className }: { v: number; className?: string }) {
  return <span className={cn("whitespace-nowrap", className)}>{formatVnd(v)}</span>;
}

/** "?" của trang Sản phẩm: nội dung lấy đúng từ `TU_DIEN_SAN_PHAM` (hoặc câu động đã dựng sẵn). */
export function HoiSanPham({ khoa, nhan, noiDung, className }: { khoa: KhoaTuDienSanPham; nhan: string; noiDung?: string; className?: string }) {
  return <DauHoiThuatNgu noiDung={noiDung ?? TU_DIEN_SAN_PHAM[khoa]} nhan={nhan} className={cn("align-[-4px]", className)} />;
}

/** Nhãn + "?": từ cuối dính liền với "?" để dấu "?" không rớt xuống một mình. */
export function NhanCoHoi({ nhan, hoi }: { nhan: string; hoi?: ReactNode }) {
  const i = nhan.lastIndexOf(" ");
  if (i < 0) {
    return (
      <span className="whitespace-nowrap">
        {nhan}
        {hoi}
      </span>
    );
  }
  return (
    <>
      {nhan.slice(0, i)}{" "}
      <span className="whitespace-nowrap">
        {nhan.slice(i + 1)}
        {hoi}
      </span>
    </>
  );
}

/** Viên thuốc "▲ 4%" ở thẻ số: tăng = tốt (đã bán, doanh thu, lãi tăng là tốt). */
export function HuyHieuKy({ nay, truoc }: { nay: number; truoc: number }) {
  return <HuyHieuSoSanh huyHieu={huyHieuSoSanh(nay, truoc, true)} />;
}

/** Chữ nhỏ so kỳ trước ngay trong bảng ("▲ 12%"), không viên thuốc. */
export function SoSanhNho({ nay, truoc }: { nay: number; truoc: number }) {
  const h = huyHieuSoSanh(nay, truoc, true);
  const mau = h.tone === "tot" ? "text-tq-tot-chu" : h.tone === "xau" ? "text-tq-xau-chu" : "text-tq-chu-phu";
  return (
    <span data-tone={h.tone} className={cn("inline-flex items-center gap-[3px] text-[12.5px] font-medium whitespace-nowrap", mau)}>
      <ChuHuyHieuSoKy chu={h.chu} day={h.day} />
    </span>
  );
}

/** Cảnh báo nhỏ màu vàng đậm kèm biểu tượng ("chưa đủ giá vốn"). */
export function CanhBaoNho({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-start gap-1 font-semibold text-[#7a4f01]">
      <AlertTriangle aria-hidden className="mt-px size-3.5 flex-none" />
      {children}
    </span>
  );
}

/** Chữ nhỏ "mọi kênh" cạnh khối không đổi theo bộ lọc kênh. */
export function ChuMoiKenh({ className }: { className?: string }) {
  return (
    <span className={cn("rounded-full bg-[#f1f1f1] px-[7px] text-[11px] font-medium whitespace-nowrap text-tq-chu-phu", className)}>mọi kênh</span>
  );
}
