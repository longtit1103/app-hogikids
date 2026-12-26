"use client";
/**
 * Trạng thái màn "Điền nhanh": tải danh sách mã thiếu giá vốn, bản nháp ô, ô "Hiện cả mã chưa bán", "Dùng số Pancake cho
 * N mã", và lượt lưu — gom theo sản phẩm, TUẦN TỰ từng sản phẩm; lỗi giữa chừng thì dừng, mã đã lưu bỏ khỏi nháp, phần còn
 * lại giữ nguyên để lưu lại. Chỉ ghi nháp trên màn hình cho tới khi bấm Lưu (không gọi server khi điền).
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import type { DongDienNhanh, LuuNganKeo, TaiDanhSachDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { hienDienNhanh, laiDangDuIt, nhomTheoSanPham, tomTatDienNhanh, type NhapDienNhanh } from "@/components/san-pham/ngan-keo/tinh-dien-nhanh-ngan-keo";
import { formatSoDem } from "@/lib/format";

type Tuy = {
  mo: boolean;
  taiDanhSach: TaiDanhSachDienNhanh;
  luu: LuuNganKeo;
  giaPancake: Record<string, number | null>;
  onDaLuu?: () => void;
  dong: () => void;
};

export function useDienNhanhNganKeo({ mo, taiDanhSach, luu, giaPancake, onDaLuu, dong }: Tuy) {
  const [ds, setDs] = useState<DongDienNhanh[] | "loi" | null>(null);
  const [nhap, setNhap] = useState<NhapDienNhanh>({});
  const [hienChuaBan, setHienChuaBan] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const [loiLuu, setLoiLuu] = useState<string | null>(null);
  const [lanTai, setLanTai] = useState(0);

  useEffect(() => {
    if (!mo) return;
    let huy = false;
    taiDanhSach().then(
      (d) => !huy && setDs(d),
      () => !huy && setDs("loi"),
    );
    return () => {
      huy = true;
    };
  }, [mo, taiDanhSach, lanTai]);
  // Mở lại màn là một phiên mới: bỏ nháp cũ.
  useEffect(() => {
    if (!mo) {
      setNhap({});
      setLoiLuu(null);
      setDs(null);
    }
  }, [mo]);

  const hien = useMemo(() => (Array.isArray(ds) ? hienDienNhanh(ds, hienChuaBan) : []), [ds, hienChuaBan]);
  const tomTat = useMemo(() => tomTatDienNhanh(hien, nhap), [hien, nhap]);
  const soChuaBan = Array.isArray(ds) ? ds.filter((d) => d.daBan === 0).length : 0;
  const soCoPancake = hien.filter((d) => (giaPancake[d.variantId] ?? 0) > 0 && !(nhap[d.variantId] ?? "").trim()).length;

  const datChu = useCallback((id: string, chu: string | undefined) => {
    setNhap((cu) => {
      if (chu === undefined) {
        const { [id]: _bo, ...con } = cu;
        return con;
      }
      return { ...cu, [id]: chu };
    });
  }, []);
  const dungPancake = useCallback(() => {
    setNhap((cu) => {
      const moi = { ...cu };
      for (const d of hien) {
        const g = giaPancake[d.variantId] ?? 0;
        if (g > 0 && !(cu[d.variantId] ?? "").trim()) moi[d.variantId] = formatSoDem(g);
      }
      return moi;
    });
  }, [hien, giaPancake]);

  const luuTatCa = useCallback(async () => {
    if (dangLuu || tomTat.coLoi || tomTat.soDien === 0) return;
    setDangLuu(true);
    setLoiLuu(null);
    let daLuu = 0;
    let loi: string | null = null;
    for (const nhom of nhomTheoSanPham(tomTat.dongLuu)) {
      let kq;
      try {
        kq = await luu({ productId: nhom.productId, dong: nhom.dong.map((x) => ({ variantId: x.dong.variantId, costPrice: x.v, costPriceGoc: 0 })) });
      } catch {
        loi = "Không lưu được lúc này. Hãy thử lại.";
        break;
      }
      if (!kq.ok) {
        loi = kq.error;
        break;
      }
      daLuu += nhom.dong.length;
      setNhap((cu) => {
        const con = { ...cu };
        for (const x of nhom.dong) delete con[x.dong.variantId];
        return con;
      });
    }
    setDangLuu(false);
    if (daLuu > 0) onDaLuu?.();
    if (loi) {
      setLoiLuu(`Đã lưu ${daLuu}/${tomTat.soDien} giá vốn. ${loi}`);
      if (daLuu > 0) setLanTai((n) => n + 1);
    } else dong();
  }, [dangLuu, tomTat, luu, onDaLuu, dong]);

  return {
    ds,
    hien,
    nhap,
    datChu,
    tomTat,
    hienChuaBan,
    setHienChuaBan,
    soChuaBan,
    soCoPancake,
    dungPancake,
    laiDangDu: laiDangDuIt(hien, giaPancake),
    dangLuu,
    loiLuu,
    luuTatCa,
    taiLai: () => setLanTai((n) => n + 1),
  };
}
