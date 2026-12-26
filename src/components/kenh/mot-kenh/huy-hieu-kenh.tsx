/**
 * Huy hiệu so cùng kỳ + dấu "?" của trang Kênh. Phần trăm dùng `huyHieuSoSanh` (app, thống nhất với Tài chính);
 * chênh ĐIỂM dùng `huyHieuDiem`. "?" luôn lấy chữ từ `TU_DIEN_KENH` (một từ điển duy nhất).
 */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { huyHieuDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { TU_DIEN_KENH, type KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

/** "?" của một thuật ngữ trang Kênh. `noiDung` ghi đè khi câu phải dựng động (kỳ so sánh). */
export function HoiKenh({ khoa, nhan, noiDung }: { khoa: KhoaTuDienKenh; nhan: string; noiDung?: string }) {
  return <DauHoiThuatNgu noiDung={noiDung ?? TU_DIEN_KENH[khoa]} nhan={nhan} />;
}

/** Huy hiệu % so kỳ trước. `tangLaTot`: true doanh thu/đơn, false quảng cáo/chi phí, null trung tính. */
export function HuyHieuPhanTram({ nay, truoc, tangLaTot }: { nay: number; truoc: number; tangLaTot: boolean | null }) {
  return <HuyHieuSoSanh huyHieu={huyHieuSoSanh(nay, truoc, tangLaTot)} />;
}

const MAU_TONE = {
  tot: "text-tq-tot-chu",
  xau: "text-tq-xau-chu",
  trung: "text-tq-chu-phu",
} as const;

const NEN_TONE = {
  tot: "bg-tq-tot-nen text-tq-tot-chu",
  xau: "bg-tq-xau-nen text-tq-xau-chu",
  trung: "bg-tq-nen text-tq-chu-phu",
} as const;

/**
 * Chênh theo ĐIỂM giữa hai tỉ lệ: "▲ 1,0 điểm". `kieu="chu"`: chữ trơn (trong bảng); `kieu="vien"`: viên thuốc.
 * Dưới ngưỡng "không đổi" ⇒ chữ `khongDoi` (vắng ⇒ không vẽ gì).
 */
export function HuyHieuDiem({
  d,
  tangLaXau,
  kieu = "chu",
  khongDoi,
  className,
}: {
  d: number | null;
  tangLaXau: boolean | null;
  kieu?: "chu" | "vien";
  khongDoi?: string;
  className?: string;
}) {
  const h = huyHieuDiem(d, tangLaXau);
  if (!h) {
    if (!khongDoi) return null;
    return (
      <span
        className={cn(
          "text-[12.5px] whitespace-nowrap text-tq-chu-phu",
          kieu === "vien" && "inline-flex w-max rounded-full bg-tq-nen px-2 py-0.5 text-xs font-medium",
          className,
        )}
      >
        {khongDoi}
      </span>
    );
  }
  return (
    <span
      data-tone={h.tone}
      className={cn(
        "inline-flex items-center gap-0.5 font-medium whitespace-nowrap",
        kieu === "vien" ? cn("w-max rounded-full px-2 py-0.5 text-xs", NEN_TONE[h.tone]) : cn("text-[12.5px]", MAU_TONE[h.tone]),
        className,
      )}
    >
      {h.chu}
    </span>
  );
}
