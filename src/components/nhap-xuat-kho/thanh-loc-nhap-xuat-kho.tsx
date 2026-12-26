"use client";
/**
 * Khối lọc: ô tìm · Tất cả / Hàng vào / Hàng ra · ô chọn loại việc kèm số lần; bên dưới là mã đang xem riêng và "Xoá lọc".
 * Đổi là lọc ngay: mọi thay đổi ghi lên URL, không giữ trạng thái lọc riêng.
 */
import { SearchIcon, XIcon } from "lucide-react";

import { formatSoDem } from "@/lib/format";
import type { KetQuaNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { laLoaiBienDongKho, LOAI_BIEN_DONG_KHO, TEN_LOAI_BIEN_DONG_KHO } from "@/lib/nhap-xuat-kho/loai-bien-dong-kho";
import { coBoLoc, DO_DAI_TIM_TOI_DA, type ChieuKho, type LocNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";

const CHIEU: { khoa: ChieuKho | null; ten: string }[] = [
  { khoa: null, ten: "Tất cả" },
  { khoa: "vao", ten: "Hàng vào" },
  { khoa: "ra", ten: "Hàng ra" },
];
const VIEN_FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tq-chu-dam";

type Props = {
  loc: LocNhapXuatKho;
  kq: Pick<KetQuaNhapXuatKho, "theoLoai" | "xemRieng">;
  chuTim: string;
  datChuTim: (q: string) => void;
  doi: (them: Partial<LocNhapXuatKho>) => void;
  xoaLoc: () => void;
};

export function ThanhLocNhapXuatKho({ loc, kq, chuTim, datChuTim, doi, xoaLoc }: Props) {
  const tatCa = kq.theoLoai.reduce((s, t) => s + t.soLan, 0);
  const soLan = new Map(kq.theoLoai.map((t) => [t.loai, t.soLan]));
  const luaChon = LOAI_BIEN_DONG_KHO.filter((l) => soLan.has(l) || l === loc.loai);
  const rieng = kq.xemRieng;
  return (
    <div className="border-b border-[#ebebeb] p-3 md:px-4 print:hidden" data-thanh-loc>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex min-w-0 basis-full items-center md:max-w-[420px] md:flex-1 md:basis-60">
          <SearchIcon className="pointer-events-none absolute left-2.5 size-4 text-tq-chu-phu" aria-hidden />
          <input
            type="search"
            value={chuTim}
            onChange={(e) => datChuTim(e.target.value)}
            maxLength={DO_DAI_TIM_TOI_DA}
            placeholder="Tìm tên, SKU, mã đơn, mã phiếu…"
            aria-label="Tìm theo tên sản phẩm, SKU, mã đơn hoặc mã phiếu"
            autoComplete="off"
            className="min-h-9 w-full rounded-lg border border-[#d4d4d4] bg-white pr-10 pl-8 text-[13px] text-tq-chu placeholder:text-[#6b6b6b] max-md:min-h-11 max-md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {chuTim !== "" ? (
            <button
              type="button"
              onClick={() => datChuTim("")}
              aria-label="Xoá ô tìm"
              className="absolute right-0 grid size-9 place-items-center rounded-md text-tq-chu-phu hover:text-tq-chu-dam max-md:size-11"
            >
              <XIcon className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <div role="group" aria-label="Lọc theo chiều" className="flex flex-none overflow-hidden rounded-[10px] border border-[#d4d4d4] bg-white">
          {CHIEU.map(({ khoa, ten }) => (
            <button
              key={ten}
              type="button"
              aria-pressed={loc.chieu === khoa}
              onClick={() => loc.chieu !== khoa && doi({ chieu: khoa })}
              className={`min-h-9 border-r border-[#e8e8e8] px-3 text-[13px] whitespace-nowrap text-tq-chu-dam last:border-r-0 hover:bg-[#f7f7f7] aria-pressed:bg-[#1a1a1a] aria-pressed:font-semibold aria-pressed:text-white max-md:min-h-11 max-md:px-2 aria-pressed:focus-visible:outline-white ${VIEN_FOCUS}`}
            >
              {ten}
            </button>
          ))}
        </div>
        <select
          aria-label="Lọc theo loại việc"
          value={loc.loai ?? ""}
          onChange={(e) => doi({ loai: laLoaiBienDongKho(e.target.value) ? e.target.value : null })}
          className="min-h-9 min-w-24 flex-1 rounded-lg border border-[#d4d4d4] bg-white px-2 text-[13px] text-tq-chu-dam max-md:min-h-11 md:max-w-60"
        >
          <option value="">Mọi việc ({formatSoDem(tatCa)})</option>
          {luaChon.map((l) => (
            <option key={l} value={l}>
              {TEN_LOAI_BIEN_DONG_KHO[l]} ({formatSoDem(soLan.get(l) ?? 0)})
            </option>
          ))}
        </select>
        {coBoLoc(loc) && !rieng ? <NutXoaLoc onClick={xoaLoc} /> : null}
      </div>
      {rieng ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]" data-xem-rieng>
          <span className="inline-flex min-h-9 max-w-full min-w-0 items-center gap-1 rounded-lg bg-tq-nen pl-3 text-tq-chu-dam">
            <span className="min-w-0 py-1.5 [overflow-wrap:anywhere]">
              {rieng.ten ? (
                <>
                  Đang xem <b className="font-semibold">{rieng.ten}</b>
                  {rieng.phu ? <span className="text-[#505050]"> · {rieng.phu}</span> : null}
                </>
              ) : (
                "Không tìm thấy mã hàng này"
              )}
            </span>
            <button
              type="button"
              onClick={() => doi({ ma: null, sp: null })}
              aria-label="Bỏ, xem mọi sản phẩm"
              className={`grid size-9 flex-none place-items-center rounded-lg hover:bg-[#e4e4e4] max-md:size-11 ${VIEN_FOCUS}`}
            >
              <XIcon className="size-4" aria-hidden />
            </button>
          </span>
          {coBoLoc({ ...loc, ma: null, sp: null }) ? <NutXoaLoc onClick={xoaLoc} /> : null}
        </div>
      ) : null}
    </div>
  );
}

export function NutXoaLoc({ onClick, nhan = "Xoá lọc" }: { onClick: () => void; nhan?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-9 items-center rounded-lg px-2.5 text-[13px] font-medium text-[#1d4f91] underline underline-offset-2 hover:bg-[#f7f7f7] max-md:min-h-11 ${VIEN_FOCUS}`}
    >
      {nhan}
    </button>
  );
}
