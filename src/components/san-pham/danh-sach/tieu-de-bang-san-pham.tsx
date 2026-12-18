/**
 * Dòng tiêu đề của bảng (chỉ từ 1024px): mỗi cột là nút sắp xếp (`aria-pressed`, mũi tên hiện ở cột đang xếp, quay
 * lên khi tăng dần). Bấm lại cột đang xếp ⇒ đảo chiều; sang cột khác ⇒ chiều mặc định của cột. Dính đầu trang khi
 * cuộn. Bản che không có cột Lãi, nút "biên lãi" và cột Giá vốn.
 */
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { luoiBang } from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";
import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import type { KhoaXep, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { chieuMacDinhCuaKhoa } from "@/lib/san-pham/xep-loc-san-pham";
import { cn } from "@/lib/utils";

type Props = { tt: Pick<TrangThaiUrlSanPham, "xep" | "chieu">; dat: DatTrangThaiSanPham; day: boolean };

export function TieuDeBangSanPham({ tt, dat, day }: Props) {
  const xep = (khoa: KhoaXep) =>
    dat(tt.xep === khoa ? { chieu: tt.chieu === "giam" ? "tang" : "giam" } : { xep: khoa, chieu: chieuMacDinhCuaKhoa(khoa) });

  const NutXep = ({ khoa, ten, nho }: { khoa: KhoaXep; ten: string; nho?: boolean }) => {
    const dang = tt.xep === khoa;
    return (
      <button
        type="button"
        aria-pressed={dang}
        onClick={() => xep(khoa)}
        className={cn(
          "inline-flex min-h-7 min-w-0 items-center gap-[3px] border-0 bg-transparent p-0 py-0.5 text-left font-medium text-inherit hover:text-tq-chu-dam",
          dang && "font-semibold text-tq-chu-dam",
          nho && "ml-1 min-h-[22px] rounded-md border border-[#d4d4d4] bg-white px-1.5 text-[11px]",
        )}
      >
        {ten}
        {dang ? <ChevronDown aria-hidden className={cn("size-3", tt.chieu === "tang" && "rotate-180")} /> : null}
      </button>
    );
  };

  const O = ({ children, phai, hoi, nhanHoi, them }: { children: ReactNode; phai?: boolean; hoi?: KhoaTuDienSanPham; nhanHoi?: string; them?: ReactNode }) => (
    <div className={cn("flex min-w-0 flex-col gap-0.5", phai ? "items-end text-right" : "items-start")}>
      <span className={cn("flex min-w-0 items-start gap-0.5", phai && "justify-end")}>
        {children}
        {hoi && nhanHoi ? <HoiSanPham khoa={hoi} nhan={nhanHoi} /> : null}
      </span>
      {them}
    </div>
  );

  return (
    <div
      role="group"
      aria-label="Sắp xếp bảng"
      className={cn(
        "sticky top-0 z-[5] hidden items-end gap-x-2.5 border-b border-[#ececec] bg-[#f7f7f7] px-3 py-[9px] text-xs font-medium text-tq-chu-phu lg:grid lg:@min-[1000px]/bang:gap-x-3 lg:@min-[1000px]/bang:px-4",
        luoiBang(day),
      )}
    >
      <O>
        <NutXep khoa="ten" ten="Sản phẩm" />
      </O>
      <O phai hoi="da-ban" nhanHoi="Đã bán">
        <NutXep khoa="daBan" ten="Đã bán" />
      </O>
      <O phai hoi="doanh-thu-san-pham" nhanHoi="Doanh thu">
        <NutXep khoa="doanhThu" ten="Doanh thu" />
      </O>
      {day ? (
        <O phai hoi="lai-truoc-phi-san" nhanHoi="Lãi trước phí sàn và voucher" them={<NutXep khoa="bien" ten="biên lãi" nho />}>
          <NutXep khoa="lai" ten="Lãi trước phí sàn và voucher" />
        </O>
      ) : null}
      <O phai>
        <NutXep khoa="ton" ten="Tồn" />
      </O>
      <O hoi="con-ban-duoc" nhanHoi="Còn bán được">
        <NutXep khoa="con" ten="Còn bán được" />
      </O>
      {day ? <div className="hidden text-right lg:@min-[1000px]/bang:block">Giá vốn</div> : null}
    </div>
  );
}
