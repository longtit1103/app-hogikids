/**
 * Thẻ "Lợi nhuận ròng tháng N" của Tổng quan: số tháng ĐANG XEM (trọn tháng, gồm khoản ghi trước), huy hiệu so
 * `kySoSanh`, dòng phụ "tạm tính tới 15/12 · so 1–15/11", và đường 6 tháng (stream, chỉ từ 1024). Tách khỏi tab để
 * phần đọc số lãi/lỗ nằm một chỗ, không lẫn với các thẻ tiền thật.
 */
import { format } from "date-fns";
import { Suspense } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { SoTienRutGon } from "@/components/tai-chinh/lai-lo/so-tien-rut-gon";
import { SparklineLaiLo } from "@/components/tai-chinh/tong-quan/sparkline-lai-lo";
import { LOP_BAM_DUOC, NhanNhomTrongThe, TheSoTongQuan } from "@/components/tai-chinh/tong-quan/the-so-tong-quan";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import type { DuLieuTongQuan } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { cn } from "@/lib/utils";

export function TheLaiLoTongQuan({
  laiLo,
  homNay,
  className,
}: {
  laiLo: NonNullable<DuLieuTongQuan["laiLo"]>;
  homNay: Date;
  className?: string;
}) {
  const { b, bSoSanh, ky, chuoi6 } = laiLo;
  const thang = ky.tinh.from.getMonth() + 1;
  const dongPhu = ky.dangChay
    ? `tạm tính tới ${format(homNay, "dd/MM")} · so ${ky.cungKy ?? ""}`.trim()
    : `${ky.nhanKy.split(" · ")[1] ?? ""} · ${ky.nhanSoSanh}`;

  return (
    <TheSoTongQuan tab="loi-lo" ariaLabel={`Lợi nhuận ròng tháng ${thang}, mở tab Lãi/Lỗ`} className={className}>
      <NhanNhomTrongThe day="Lãi/Lỗ · theo đơn bán" ngan="Lãi/Lỗ" khoa="truc-lai-lo" />
      <span className="text-[13px] font-medium text-tq-chu-phu">
        Lợi nhuận ròng{" "}
        <span className="whitespace-nowrap">
          tháng {thang}
          <DauHoiThuatNgu khoa="ln-rong" nhan="Lợi nhuận ròng" className={LOP_BAM_DUOC} />
        </span>
      </span>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span
          data-testid="tong-quan-ln-rong"
          className={cn(
            "min-w-0 text-xl leading-tight font-semibold tracking-[-0.4px] whitespace-nowrap tabular-nums md:text-2xl",
            b.netProfit >= 0 ? "text-tq-loi-nhuan-chu" : "text-tq-xau-chu",
          )}
        >
          <SoTienRutGon vnd={b.netProfit} />
        </span>
        <Suspense fallback={null}>
          <SparklineLaiLo chuoi={chuoi6} />
        </Suspense>
      </div>
      <HuyHieuSoSanh huyHieu={huyHieuSoSanh(b.netProfit, bSoSanh.netProfit, true)} />
      <span className="text-[12.5px] leading-snug text-tq-chu-phu">{dongPhu}</span>
    </TheSoTongQuan>
  );
}
