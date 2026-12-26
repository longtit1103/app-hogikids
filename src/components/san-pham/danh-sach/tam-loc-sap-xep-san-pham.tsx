/**
 * Tấm trượt đáy (dưới 1024px): danh mục, kênh, sắp xếp. Áp ngay khi chọn (giống bản mẫu), "Xong" chỉ đóng tấm.
 * Bản che không có hai khoá xếp theo lãi / biên (cách xem từng mã: theo giá vốn / giá trị tồn).
 */
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { chieuMacDinhMa, KHOA_XEP_MA, khoaXepMaChoPhep, XEP_MA_NHAN } from "@/lib/san-pham/dong-ma-san-pham";
import { TAT_CA_KENH, type KenhLoc, type KhoaXepMa, type TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { chieuMacDinhCuaKhoa, KHOA_XEP, khoaXepChoPhep, XEP_NHAN } from "@/lib/san-pham/xep-loc-san-pham";

const O_CHON = "min-h-11 w-full max-w-full rounded-lg border border-[#d4d4d4] bg-white px-2.5 text-sm font-normal text-tq-chu-dam";

type Props = {
  tt: TrangThaiUrlSanPham;
  dat: DatTrangThaiSanPham;
  kenhLoc: readonly KenhLoc[];
  danhMuc: readonly string[];
  coQuyenGiaVon: boolean;
};

export function TamLocSapXepSanPham({ tt, dat, kenhLoc, danhMuc, coQuyenGiaVon }: Props) {
  const [mo, setMo] = useState(false);
  const xepMa = tt.xem === "ma";
  const khoaXep = xepMa
    ? KHOA_XEP_MA.filter((k) => khoaXepMaChoPhep(k, coQuyenGiaVon)).map((k) => ({ k, ten: XEP_MA_NHAN[k] }))
    : KHOA_XEP.filter((k) => khoaXepChoPhep(k, coQuyenGiaVon)).map((k) => ({ k, ten: XEP_NHAN[k] }));
  const chonXep = (v: string) => {
    if (xepMa) dat({ xepMa: v as KhoaXepMa, chieuMa: chieuMacDinhMa(v as KhoaXepMa) });
    else dat({ xep: v as typeof tt.xep, chieu: chieuMacDinhCuaKhoa(v as typeof tt.xep) });
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setMo(true)}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium text-tq-chu-dam hover:bg-[#f7f7f7] lg:hidden"
      >
        <SlidersHorizontal aria-hidden className="size-4" />
        Lọc và sắp xếp
      </button>
      <Sheet open={mo} onOpenChange={setMo}>
        <SheetContent side="bottom" className="max-h-[86vh] gap-0 rounded-t-2xl bg-white p-0 font-sans">
          <SheetHeader className="px-5 pt-3.5 pb-2.5">
            <SheetTitle className="font-sans text-[17px] font-semibold tracking-normal text-tq-chu-dam">Lọc và sắp xếp</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-3.5 overflow-y-auto px-5 pt-3 pb-5">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-tq-chu-dam">
              Danh mục
              <select className={O_CHON} value={tt.dm ?? "tat-ca"} onChange={(e) => dat({ dm: e.target.value === "tat-ca" ? null : e.target.value })}>
                <option value="tat-ca">Tất cả danh mục</option>
                {danhMuc.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-tq-chu-dam">
              Kênh
              <select className={O_CHON} value={tt.kenh} onChange={(e) => dat({ kenh: e.target.value })}>
                <option value={TAT_CA_KENH}>Tất cả kênh</option>
                {kenhLoc.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.ten}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-tq-chu-dam">
              Sắp xếp theo
              <select className={O_CHON} value={xepMa ? tt.xepMa : tt.xep} onChange={(e) => chonXep(e.target.value)}>
                {khoaXep.map(({ k, ten }) => (
                  <option key={k} value={k}>
                    {ten}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => setMo(false)} className="min-h-11 w-full rounded-lg bg-tq-chu-dam text-[13px] font-medium text-white">
              Xong
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
