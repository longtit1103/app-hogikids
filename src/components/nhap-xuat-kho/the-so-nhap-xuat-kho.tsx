/** Ba thẻ số đầu trang: Hàng vào · Hàng ra · Chênh lệch, đúng theo bộ lọc đang chọn. Luôn một hàng, kể cả điện thoại. */
import type { ReactNode } from "react";

import { NhanCoHoi } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatSoDem } from "@/lib/format";
import { CAU_CHENH_LECH, lyDoChinh, soCoDau } from "@/lib/nhap-xuat-kho/dien-giai-nhap-xuat-kho";
import type { KetQuaNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";

function The({ ma, nhan, hoi, so, phu }: { ma: string; nhan: string; hoi?: ReactNode; so: string; phu: string }) {
  return (
    <div data-the={ma} className="flex min-w-0 flex-col gap-1 rounded-xl bg-tq-the p-2.5 shadow-tq-the sm:p-4">
      <div className="min-h-[18px] text-xs font-medium text-tq-chu-phu">
        <NhanCoHoi nhan={nhan} hoi={hoi} />
      </div>
      <div className="overflow-hidden text-[clamp(17px,5.4cqi,24px)] font-bold tracking-[-0.4px] text-ellipsis whitespace-nowrap text-tq-chu-dam">{so}</div>
      <div className="text-xs leading-snug text-tq-chu-phu [overflow-wrap:anywhere]">{phu}</div>
    </div>
  );
}

export function TheSoNhapXuatKho({ kq }: { kq: Pick<KetQuaNhapXuatKho, "vao" | "ra" | "tong" | "theoLoai"> & { loai: string | null } }) {
  const dangXem = kq.theoLoai.filter((t) => !kq.loai || t.loai === kq.loai);
  const chenh = kq.vao - kq.ra;
  return (
    <div className="@container min-w-0">
      <div className="grid grid-cols-3 gap-2 lg:gap-3.5">
        <The ma="vao" nhan="Hàng vào (cái)" so={formatSoDem(kq.vao)} phu={lyDoChinh(dangXem, "vao")} />
        <The ma="ra" nhan="Hàng ra (cái)" so={formatSoDem(kq.ra)} phu={lyDoChinh(dangXem, "ra")} />
        <The
          ma="chenh-lech"
          nhan="Chênh lệch"
          hoi={<DauHoiThuatNgu nhan="Chênh lệch" noiDung={CAU_CHENH_LECH} />}
          so={soCoDau(chenh)}
          phu={`${chenh > 0 ? "kho tăng" : chenh < 0 ? "kho giảm" : "kho không đổi"} sau ${formatSoDem(kq.tong)} lần`}
        />
      </div>
    </div>
  );
}
