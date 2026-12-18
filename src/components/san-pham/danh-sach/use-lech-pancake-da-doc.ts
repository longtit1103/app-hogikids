"use client";
/**
 * Rút Promise khối lệch Pancake về tập id (để lọc bảng khi chọn nhóm "Giá vốn lệch Pancake"). Không `use()` ở đây vì
 * sẽ treo cả trang; chỉ đọc kết quả khi về. Promise đổi (đổi kỳ/kênh) ⇒ quay lại trạng thái chờ.
 */
import { useEffect, useState } from "react";

import type { LechPancakeDaDoc } from "@/components/san-pham/danh-sach/loc-theo-viec-san-pham";
import type { KetQuaKhoi, LechPancake } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export function useLechPancakeDaDoc(p: Promise<KetQuaKhoi<LechPancake>> | undefined): LechPancakeDaDoc {
  const [kq, setKq] = useState<{ p: Promise<KetQuaKhoi<LechPancake>>; v: LechPancakeDaDoc } | null>(null);
  useEffect(() => {
    if (!p) return;
    let huy = false;
    p.then(
      (r) => !huy && setKq({ p, v: r.ok ? { tinh: "ok", ids: new Set(r.duLieu.nhom.danhSach) } : { tinh: "loi" } }),
      () => !huy && setKq({ p, v: { tinh: "loi" } }),
    );
    return () => {
      huy = true;
    };
  }, [p]);
  return p && kq && kq.p === p ? kq.v : { tinh: "cho" };
}
