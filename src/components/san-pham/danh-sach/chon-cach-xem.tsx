/** Nút đổi cách xem bảng: "Sản phẩm" / "Từng cỡ/màu", kèm số của mỗi cách. */
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { formatSoDem } from "@/lib/format";
import type { CachXem } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type Props = { xem: CachXem; soSanPham: number; soMa: number; dat: DatTrangThaiSanPham };

export function ChonCachXem({ xem, soSanPham, soMa, dat }: Props) {
  const nut: { khoa: CachXem; ten: string; so: number }[] = [
    { khoa: "san-pham", ten: "Sản phẩm", so: soSanPham },
    { khoa: "ma", ten: "Từng cỡ/màu", so: soMa },
  ];
  return (
    <div className="flex items-center gap-2.5 text-[13px] text-tq-chu-phu">
      <span className="max-md:hidden">Xem theo</span>
      <div role="group" aria-label="Chọn cách xem" className="inline-flex max-w-full overflow-hidden rounded-[10px] border border-[#d4d4d4] bg-white max-md:flex max-md:w-full">
        {nut.map(({ khoa, ten, so }) => (
          <button
            key={khoa}
            type="button"
            aria-pressed={xem === khoa}
            onClick={() => {
              if (xem !== khoa) dat({ xem: khoa });
            }}
            className="min-h-9 border-r border-[#e8e8e8] px-3 text-[13px] whitespace-nowrap text-tq-chu-dam last:border-r-0 hover:bg-[#f7f7f7] aria-pressed:bg-[#1a1a1a] aria-pressed:font-semibold aria-pressed:text-white max-md:min-h-11 max-md:flex-1"
          >
            {ten}{" "}
            <span className="ml-px text-xs opacity-85">{formatSoDem(so)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
