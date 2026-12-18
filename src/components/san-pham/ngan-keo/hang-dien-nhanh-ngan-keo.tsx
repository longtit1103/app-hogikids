"use client";
/** Một mã trên màn "Điền nhanh": tên sản phẩm, cỡ/màu · SKU · giá bán · đã bán, một ô giá vốn, nút "Dùng" số Pancake. */
import { Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { docSoNhap, GIA_VON_TOI_DA } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import type { DongDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { OnhapSoNganKeo, type KieuO } from "@/components/san-pham/ngan-keo/o-nhap-so-ngan-keo";
import { formatSoDem } from "@/lib/format";

type Props = {
  d: DongDienNhanh;
  chu: string | undefined;
  giaPancake: number | null;
  datChu: (variantId: string, chu: string | undefined) => void;
};

export function HangDienNhanh({ d, chu, giaPancake, datChu }: Props) {
  const r = docSoNhap(chu ?? "", GIA_VON_TOI_DA);
  const kieu: KieuO = r.loai === "loi" ? "loi" : r.loai === "so" && r.v > 0 ? "sua" : "thuong";
  return (
    <div data-hang-dien={d.variantId} className="grid gap-2 border-t border-[#ececec] p-3 first:border-t-0 md:grid-cols-[minmax(0,1fr)_200px] md:items-start md:gap-4">
      <div className="min-w-0">
        <div className="font-semibold text-tq-chu-dam [overflow-wrap:anywhere]">{d.tenSanPham}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-tq-chu-phu">
          <span>{d.nhan}</span>
          <span>Mã SKU {d.sku}</span>
          <span>
            Giá bán <Tien v={d.giaBan} />
          </span>
          <span>Đã bán {formatSoDem(d.daBan)} cái</span>
        </div>
      </div>
      <div className="min-w-0">
        <OnhapSoNganKeo
          nhan={`Giá vốn mã ${d.sku}`}
          chu={chu ?? ""}
          daSua={chu !== undefined}
          kieu={kieu}
          toiDa={GIA_VON_TOI_DA}
          placeholder="Giá vốn"
          khiDoi={(c) => datChu(d.variantId, c)}
          khiHuy={() => datChu(d.variantId, undefined)}
          duoi={
            <>
              {r.loai === "loi" ? <span className="text-tq-xau-chu">Chỉ nhập số nguyên, không âm</span> : null}
              {r.loai === "so" && r.v > d.giaBan ? <span className="text-[#7a4f01]">Cao hơn giá bán</span> : null}
              {giaPancake != null && giaPancake > 0 ? (
                <span className="flex flex-wrap items-center justify-end gap-1.5 text-tq-chu-phu">
                  Pancake: <Tien v={giaPancake} />
                  <button type="button" data-dung-pancake={d.variantId} onClick={() => datChu(d.variantId, formatSoDem(giaPancake))} className="min-h-7 px-0.5 text-[11.5px] text-[#2c6ecb] underline max-md:min-h-11 max-md:min-w-11">
                    Dùng
                  </button>
                </span>
              ) : null}
            </>
          }
        />
      </div>
    </div>
  );
}
