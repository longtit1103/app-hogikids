"use client";
/**
 * Tải chi tiết một sản phẩm cho ngăn kéo qua hàm `taiChiTiet` do cha đưa vào. Mỗi lần mở / đổi sản phẩm / đổi kênh /
 * bấm "Thử lại" là một lượt tải mới; lượt cũ bị huỷ nên kết quả về muộn không đè lên sản phẩm khác.
 * Kênh lấy từ trạng thái trang, kỳ (`tu`/`den`/`range`) đọc từ URL trang NGAY LÚC GỌI.
 */
import { useCallback, useEffect, useState } from "react";

import type { TaiChiTietNganKeo } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { kyTuUrlTrang } from "@/components/san-pham/ngan-keo/tai-chi-tiet-qua-fetch";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export type TrangThaiChiTiet = { tinh: "cho" } | { tinh: "loi" } | { tinh: "ok"; chiTiet: ChiTietSanPhamTheoQuyen };

export function useChiTietNganKeo(sp: string | null, kenh: string, taiChiTiet: TaiChiTietNganKeo) {
  const [lanTai, setLanTai] = useState(0);
  const [kq, setKq] = useState<{ sp: string; kenh: string; tt: TrangThaiChiTiet } | null>(null);

  useEffect(() => {
    if (!sp) return;
    const huy = new AbortController();
    taiChiTiet({ sp, kenh, ...kyTuUrlTrang(window.location.search) }, huy.signal).then(
      (chiTiet) => !huy.signal.aborted && setKq({ sp, kenh, tt: { tinh: "ok", chiTiet } }),
      () => !huy.signal.aborted && setKq({ sp, kenh, tt: { tinh: "loi" } }),
    );
    return () => huy.abort();
  }, [sp, kenh, taiChiTiet, lanTai]);

  const tai = useCallback(() => setLanTai((n) => n + 1), []);
  // Kết quả của sản phẩm/kênh khác không được hiện (coi như đang chờ). Tải lại CÙNG sản phẩm giữ số cũ trên màn tới khi
  // số mới về — ngăn kéo không nháy thành khung chờ và không mất vị trí cuộn.
  const tt: TrangThaiChiTiet = sp && kq && kq.sp === sp && kq.kenh === kenh ? kq.tt : { tinh: "cho" };
  return { tt, taiLai: tai };
}
