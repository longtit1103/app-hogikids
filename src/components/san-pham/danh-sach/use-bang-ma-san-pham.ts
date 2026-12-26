/**
 * Tập mã đang lọc của cách xem "Từng cỡ/màu": lọc → xếp → cắt trang → cộng tổng bằng đúng các hàm thuần mà file Excel
 * dùng, và danh sách sản phẩm (không trùng, theo thứ tự xuất hiện) cho nút trước/sau của ngăn kéo.
 */
import { useMemo } from "react";

import type { DongHienThi, DongMaHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { locMa, tongMa, xepMa } from "@/lib/san-pham/dong-ma-san-pham";
import type { TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { phanTrang } from "@/lib/san-pham/xep-loc-san-pham";

const RONG: readonly DongMaHienThi[] = [];

export function useBangMaSanPham(dongMa: readonly DongMaHienThi[] | null, dong: readonly DongHienThi[], tt: TrangThaiUrlSanPham, coQuyenGiaVon: boolean) {
  const loc = useMemo(
    () => xepMa<DongMaHienThi>(locMa<DongMaHienThi>(dongMa ?? RONG, { tinhTrang: tt.tinhTrangMa, dm: tt.dm, q: tt.q }), tt.xepMa, tt.chieuMa),
    [dongMa, tt.tinhTrangMa, tt.dm, tt.q, tt.xepMa, tt.chieuMa],
  );
  const tong = useMemo(() => tongMa(loc, coQuyenGiaVon), [loc, coQuyenGiaVon]);
  const sanPham = useMemo(() => {
    const theoId = new Map(dong.map((d) => [d.id, d]));
    return [...new Set(loc.map((d) => d.spId))].flatMap((id) => theoId.get(id) ?? []);
  }, [loc, dong]);
  return { loc, tong, trang: phanTrang(loc, tt.trang), sanPham };
}
