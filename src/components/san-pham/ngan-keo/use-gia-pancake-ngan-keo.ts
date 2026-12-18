"use client";
/** Rút Promise khối lệch Pancake về bảng "giá vốn Pancake theo mã" (cột "Pancake: x"). Chưa về / lỗi ⇒ bảng rỗng. */
import { useEffect, useState } from "react";

import type { KetQuaKhoi, LechPancake } from "@/lib/san-pham/kieu-du-lieu-san-pham";

const RONG: Record<string, number | null> = {};

export function useGiaPancakeNganKeo(p: Promise<KetQuaKhoi<LechPancake>> | undefined): Record<string, number | null> {
  const [kq, setKq] = useState<{ p: Promise<KetQuaKhoi<LechPancake>>; gia: Record<string, number | null> } | null>(null);
  useEffect(() => {
    if (!p) return;
    let huy = false;
    p.then(
      (r) => !huy && setKq({ p, gia: r.ok ? r.duLieu.giaPancake : RONG }),
      () => !huy && setKq({ p, gia: RONG }),
    );
    return () => {
      huy = true;
    };
  }, [p]);
  return p && kq && kq.p === p ? kq.gia : RONG;
}
