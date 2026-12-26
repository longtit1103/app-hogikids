/** Chân bảng: "Hiện a–b trong K" + nút trang (có "…" khi hơn 7 trang). Một trang duy nhất ⇒ chỉ còn dòng chữ. */
import { ChevronLeft, ChevronRight } from "lucide-react";

import { SO_SAN_PHAM_MOI_TRANG } from "@/lib/san-pham/xep-loc-san-pham";
import { cn } from "@/lib/utils";

/** Các số trang cần hiện: tất cả khi ≤ 7 trang, ngược lại trang đầu, cuối và hai bên trang hiện tại. */
export function soTrangHienThi(trang: number, tongTrang: number): number[] {
  const ds: number[] = [];
  for (let i = 1; i <= tongTrang; i++) if (tongTrang <= 7 || i === 1 || i === tongTrang || Math.abs(i - trang) <= 1) ds.push(i);
  return ds;
}

const NUT = "min-h-9 min-w-9 rounded-lg border border-[#d4d4d4] bg-white px-2.5 text-[13px] max-md:min-h-11 max-md:min-w-11";

type Props = {
  trang: number;
  tongTrang: number;
  tong: number;
  soDongTrang: number;
  /** Đơn vị sau tổng số (vd "mã"); bỏ trống ⇒ không ghi. */
  donVi?: string;
  onDoi: (t: number) => void;
};

export function PhanTrangSanPham({ trang, tongTrang, tong, soDongTrang, donVi, onDoi }: Props) {
  const tu = (trang - 1) * SO_SAN_PHAM_MOI_TRANG + 1;
  const ds = soTrangHienThi(trang, tongTrang);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[#ebebeb] px-4 py-3 text-[13px] text-tq-chu-phu">
      <span>
        Hiện {tu}–{tu + soDongTrang - 1} trong {tong}
        {donVi ? ` ${donVi}` : ""}
      </span>
      {tongTrang > 1 ? (
        <nav aria-label="Phân trang" className="flex flex-wrap gap-1.5">
          <button type="button" className={cn(NUT, "grid place-items-center disabled:bg-[#f7f7f7] disabled:text-[#8a8a8a]")} disabled={trang <= 1} aria-label="Trang trước" onClick={() => onDoi(trang - 1)}>
            <ChevronLeft aria-hidden className="size-3.5" />
          </button>
          {ds.map((i, k) => (
            <span key={i} className="contents">
              {k > 0 && i - ds[k - 1] > 1 ? <span aria-hidden className="grid min-w-5 place-items-center">…</span> : null}
              <button
                type="button"
                aria-label={`Trang ${i}`}
                aria-current={i === trang ? "page" : undefined}
                onClick={() => onDoi(i)}
                className={cn(NUT, i === trang ? "border-[#1a1a1a] bg-[#1a1a1a] font-semibold text-white" : "hover:bg-[#f7f7f7]")}
              >
                {i}
              </button>
            </span>
          ))}
          <button type="button" className={cn(NUT, "grid place-items-center disabled:bg-[#f7f7f7] disabled:text-[#8a8a8a]")} disabled={trang >= tongTrang} aria-label="Trang sau" onClick={() => onDoi(trang + 1)}>
            <ChevronRight aria-hidden className="size-3.5" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
