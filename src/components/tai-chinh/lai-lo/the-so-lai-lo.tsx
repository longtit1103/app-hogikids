/**
 * Thẻ số của tab Lãi/Lỗ (spec §7): nhãn + "?", số to, huy hiệu so kỳ trước, dòng phụ. Lưới 2×2 dưới 1024, 4 cột
 * từ 1024 do tab chứa. Số rút gọn trên điện thoại (`SoTienRutGon`). Huy hiệu lấy từ `huyHieuSoSanh` (mũi tên theo
 * độ lớn khoản, màu theo tốt/xấu) — không tự tính %.
 */
import { ChuHuyHieuSoKy } from "@/components/tai-chinh/chu-huy-hieu-so-ky";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { SoTienRutGon } from "@/components/tai-chinh/lai-lo/so-tien-rut-gon";
import type { HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import type { KhoaTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

const MAU_HUY_HIEU: Record<HuyHieu["tone"], string> = {
  tot: "bg-tq-tot-nen text-tq-tot-chu",
  xau: "bg-tq-xau-nen text-tq-xau-chu",
  trung: "bg-tq-nen text-tq-chu-phu",
};

/** Viên thuốc "▲ 4%" / "mới phát sinh" / "—". */
export function HuyHieuSoSanh({ huyHieu, className }: { huyHieu: HuyHieu; className?: string }) {
  return (
    <span
      data-tone={huyHieu.tone}
      className={cn(
        "inline-flex w-max items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        MAU_HUY_HIEU[huyHieu.tone],
        className,
      )}
    >
      <ChuHuyHieuSoKy chu={huyHieu.chu} day={huyHieu.day} />
    </span>
  );
}

export type TheSoLaiLoProps = {
  nhan: string;
  khoa: KhoaTuDien;
  soTien: number;
  huyHieu: HuyHieu;
  dongPhu: string | null;
  /** Số âm ⇒ đỏ; lợi nhuận dương ⇒ xanh đậm. Vắng ⇒ màu chữ thường. */
  tongLoiNhuan?: boolean;
};

export function TheSoLaiLo({ nhan, khoa, soTien, huyHieu, dongPhu, tongLoiNhuan = false }: TheSoLaiLoProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-tq-the p-3.5 shadow-tq-the">
      <span className="flex items-center text-[13px] font-medium text-tq-chu-phu">
        {nhan}
        <DauHoiThuatNgu khoa={khoa} nhan={nhan} />
      </span>
      <span
        className={cn(
          "text-xl leading-tight font-semibold tracking-[-0.4px] whitespace-nowrap tabular-nums md:text-2xl",
          tongLoiNhuan ? (soTien >= 0 ? "text-tq-loi-nhuan-chu" : "text-tq-xau-chu") : "text-tq-chu-dam",
        )}
      >
        <SoTienRutGon vnd={soTien} />
      </span>
      <HuyHieuSoSanh huyHieu={huyHieu} />
      {dongPhu ? <span className="text-[12.5px] leading-snug text-tq-chu-phu">{dongPhu}</span> : null}
    </div>
  );
}
