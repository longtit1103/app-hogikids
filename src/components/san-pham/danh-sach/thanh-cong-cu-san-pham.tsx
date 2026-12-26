/**
 * D5 — thanh công cụ: nút đổi cách xem, ô tìm (chờ 300ms), danh mục + kênh (từ 1024px) hoặc nút "Lọc và sắp xếp" (dưới 1024px), chip
 * tình trạng có đếm, ghi chú "đang xem số bán của kênh…", dãy "Đang lọc:" có nút bỏ từng chip.
 * Chip do người dùng thanh này dựng sẵn (`chip-tinh-trang-san-pham.ts`) theo cách xem đang hiện.
 */
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { NutChip } from "@/components/san-pham/danh-sach/chip-tinh-trang-san-pham";
import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { TamLocSapXepSanPham } from "@/components/san-pham/danh-sach/tam-loc-sap-xep-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { TAT_CA_KENH, type KenhLoc, type NhanSanPham, type TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TEN_TINH_TRANG_MA } from "@/lib/san-pham/dong-ma-san-pham";
import { CHIP_TINH_TRANG, laNhanChiChuShop, NHAN_TEN } from "@/lib/san-pham/tinh-nhan-san-pham";
import { TEN_VIEC } from "@/lib/san-pham/xep-loc-san-pham";
import { cn } from "@/lib/utils";

/** Độ trễ giữa lần gõ cuối và lần áp bộ lọc tìm kiếm. */
export const TRE_TIM_SAN_PHAM_MS = 300;

export type DemChip = { khoa: "tat-ca" | NhanSanPham; dem: number };

/** Các chip tình trạng hiển thị được cho người xem (bản che bỏ hai nhãn giá vốn), kèm số đếm trên mọi dòng. */
export function dungChipTinhTrang(dong: readonly { nhan: readonly NhanSanPham[] }[], coQuyenGiaVon: boolean): DemChip[] {
  return CHIP_TINH_TRANG.filter((k) => k === "tat-ca" || coQuyenGiaVon || !laNhanChiChuShop(k)).map((khoa) => ({
    khoa,
    dem: khoa === "tat-ca" ? dong.length : dong.filter((d) => d.nhan.includes(khoa)).length,
  }));
}

const O_CHON = "min-h-[38px] max-w-full rounded-lg border border-[#d4d4d4] bg-white px-2.5 text-sm text-tq-chu-dam max-md:min-h-11 max-md:w-full";
const CHIP =
  "inline-flex min-h-[34px] flex-none items-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap max-md:min-h-11";

type Props = {
  tt: TrangThaiUrlSanPham;
  dat: DatTrangThaiSanPham;
  kenhLoc: readonly KenhLoc[];
  danhMuc: readonly string[];
  chip: readonly NutChip[];
  coQuyenGiaVon: boolean;
  /** Hàng đầu của thẻ (nút đổi cách xem). */
  dauThe?: ReactNode;
};

export function ThanhCongCuSanPham({ tt, dat, kenhLoc, danhMuc, chip, coQuyenGiaVon, dauThe }: Props) {
  // Ô tìm giữ chữ đang gõ riêng; chỉ đẩy lên trạng thái sau 300ms. Trạng thái đổi từ ngoài (xoá bộ lọc, Lùi) kéo ô theo.
  const [qGoc, setQGoc] = useState(tt.q);
  const [qNhap, setQNhap] = useState(tt.q);
  if (tt.q !== qGoc) {
    setQGoc(tt.q);
    setQNhap(tt.q);
  }
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const huyHen = () => {
    if (hen.current) clearTimeout(hen.current);
    hen.current = null;
  };
  useEffect(() => {
    huyHen();
  }, [tt.q]);
  useEffect(() => huyHen, []);

  const goTim = (v: string) => {
    setQNhap(v);
    huyHen();
    hen.current = setTimeout(() => dat({ q: v }), TRE_TIM_SAN_PHAM_MS);
  };
  const xoaTim = () => {
    huyHen();
    setQNhap("");
    dat({ q: "" });
  };

  const tenKenh = kenhLoc.find((k) => k.id === tt.kenh)?.ten ?? tt.kenh;
  const dangLoc: { khoa: string; chu: string; bo: () => void }[] = [];
  if (tt.viec) dangLoc.push({ khoa: "viec", chu: TEN_VIEC[tt.viec], bo: () => dat({ viec: null }) });
  if (tt.nhan) dangLoc.push({ khoa: "nhan", chu: NHAN_TEN[tt.nhan], bo: () => dat({ nhan: null }) });
  if (tt.tinhTrangMa) dangLoc.push({ khoa: "ttm", chu: TEN_TINH_TRANG_MA[tt.tinhTrangMa], bo: () => dat({ tinhTrangMa: null }) });
  if (tt.dm) dangLoc.push({ khoa: "dm", chu: tt.dm, bo: () => dat({ dm: null }) });
  if (tt.q.trim()) dangLoc.push({ khoa: "q", chu: `“${tt.q}”`, bo: xoaTim });
  const coDm = tt.dm !== null && !danhMuc.includes(tt.dm);

  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-xl bg-tq-the px-3.5 py-3 shadow-tq-the">
      {dauThe}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-0 flex-[1_1_260px] max-md:basis-full">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6a6a6a]" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={qNhap}
            onChange={(e) => goTim(e.target.value)}
            placeholder="Tìm tên sản phẩm, mã SKU…"
            aria-label="Tìm theo tên sản phẩm hoặc mã SKU"
            className="min-h-[38px] w-full rounded-lg border border-[#d4d4d4] bg-white pr-10 pl-9 text-sm max-md:min-h-11"
          />
          {qNhap ? (
            <button type="button" onClick={xoaTim} aria-label="Xoá ô tìm" className="absolute top-1/2 right-0.5 grid size-[34px] -translate-y-1/2 place-items-center rounded-lg text-[#4d4d4d] max-md:size-11">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
        <select aria-label="Danh mục" className={cn(O_CHON, "hidden lg:inline-block")} value={tt.dm ?? "tat-ca"} onChange={(e) => dat({ dm: e.target.value === "tat-ca" ? null : e.target.value })}>
          <option value="tat-ca">Tất cả danh mục</option>
          {coDm && tt.dm ? <option value={tt.dm}>{tt.dm}</option> : null}
          {danhMuc.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <div role="group" aria-label="Chọn kênh" className="hidden max-w-full overflow-hidden rounded-[10px] border border-[#d4d4d4] bg-white lg:inline-flex">
          {[{ id: TAT_CA_KENH, ten: "Tất cả kênh" }, ...kenhLoc].map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={tt.kenh === k.id}
              onClick={() => dat({ kenh: k.id })}
              className="min-h-9 border-r border-[#e8e8e8] px-3 text-[13px] whitespace-nowrap last:border-r-0 hover:bg-[#f7f7f7] aria-pressed:bg-[#1a1a1a] aria-pressed:font-semibold aria-pressed:text-white"
            >
              {k.ten}
            </button>
          ))}
        </div>
        <TamLocSapXepSanPham tt={tt} dat={dat} kenhLoc={kenhLoc} danhMuc={danhMuc} coQuyenGiaVon={coQuyenGiaVon} />
      </div>

      <div role="group" aria-label="Lọc theo tình trạng" className="flex items-center gap-2 max-lg:overflow-x-auto max-lg:pb-0.5 max-lg:[scrollbar-width:none] lg:flex-wrap">
        {chip.map(({ khoa, ten, dem, bat, bam }) => (
          <button
            key={khoa}
            type="button"
            aria-pressed={bat}
            onClick={bam}
            className={cn(CHIP, bat ? "border-[#1a1a1a] bg-[#1a1a1a] text-white" : "border-[#d4d4d4] bg-white hover:bg-[#f7f7f7]")}
          >
            {ten}
            <span className="text-xs opacity-90">{dem}</span>
          </button>
        ))}
      </div>

      {tt.kenh !== TAT_CA_KENH ? (
        <p className="m-0 text-xs text-tq-chu-phu">
          <span className="max-md:hidden">Đang xem số bán của {tenKenh}. Tồn kho, nhãn tình trạng và việc cần làm vẫn tính trên mọi kênh vì hàng dùng chung một kho.</span>
          <span className="md:hidden">Số bán: {tenKenh}. Tồn kho, nhãn và việc cần làm: mọi kênh (chung một kho).</span>
          <HoiSanPham khoa={coQuyenGiaVon ? "loc-kenh" : "loc-kenh-nv"} nhan="Lọc theo kênh" className="ml-[3px]" />
        </p>
      ) : null}

      {dangLoc.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-tq-chu-phu">
          <span>Đang lọc:</span>
          {dangLoc.map((c) => (
            <button
              key={c.khoa}
              type="button"
              onClick={c.bo}
              aria-label={`Bỏ lọc ${c.chu}`}
              className="inline-flex min-h-[30px] max-w-full items-center gap-1.5 rounded-full border border-[#d9d9d9] bg-[#f1f1f1] py-0 pr-2 pl-2.5 text-[12.5px] text-tq-chu-dam max-md:min-h-11"
            >
              <span className="min-w-0 text-left [overflow-wrap:anywhere]">{c.chu}</span>
              <X aria-hidden className="size-[13px] flex-none" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
