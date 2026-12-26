"use client";
/** Bản nháp ô nhập (chữ đang gõ theo mã). `undefined` = bỏ nháp của ô đó. */
import { useCallback, useState } from "react";

import type { BanNhap } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";

export function useBanNhapNganKeo() {
  const [nhap, setNhap] = useState<BanNhap>({});
  const datChu = useCallback((variantId: string, truong: "von" | "nguong", chu: string | undefined) => {
    setNhap((cu) => {
      const dong = { ...cu[variantId], [truong]: chu };
      if (dong.von === undefined && dong.nguong === undefined) {
        const { [variantId]: _bo, ...con } = cu;
        return con;
      }
      return { ...cu, [variantId]: dong };
    });
  }, []);
  const xoa = useCallback(() => setNhap({}), []);
  return { nhap, datChu, xoa };
}
