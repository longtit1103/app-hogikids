/**
 * Tính phần "Điền nhanh" — hàm THUẦN. Chỉ các mã đang HIỆN trên màn được tính (mã bị ẩn bởi ô "Hiện cả mã chưa bán" không
 * tính và không lưu, dù ô đã gõ vẫn giữ nháp để hiện lại khi bật). Số đã điền = số mã có ô > 0; ô trống hoặc 0 không tính
 * (màn này chỉ để ĐIỀN giá vốn cho mã đang thiếu, không xoá). Số "lãi sẽ giảm" = Σ đã bán × giá vốn mới (các mã này
 * đang bị tính giá vốn 0 nên lãi kỳ này đang dư đúng ngần ấy).
 */
import { docSoNhap, GIA_VON_TOI_DA } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import type { DongDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";

export type NhapDienNhanh = Record<string, string>;
export type TomTatDienNhanh = { soDien: number; coLoi: boolean; laiGiam: number; dongLuu: { dong: DongDienNhanh; v: number }[] };

export function hienDienNhanh(ds: readonly DongDienNhanh[], hienChuaBan: boolean): DongDienNhanh[] {
  return ds.filter((d) => hienChuaBan || d.daBan > 0);
}

export function tomTatDienNhanh(hien: readonly DongDienNhanh[], nhap: NhapDienNhanh): TomTatDienNhanh {
  let coLoi = false;
  let laiGiam = 0;
  const dongLuu: TomTatDienNhanh["dongLuu"] = [];
  for (const d of hien) {
    const r = docSoNhap(nhap[d.variantId] ?? "", GIA_VON_TOI_DA);
    if (r.loai === "loi") coLoi = true;
    else if (r.loai === "so" && r.v > 0) {
      dongLuu.push({ dong: d, v: r.v });
      laiGiam += d.daBan * r.v;
    }
  }
  return { soDien: dongLuu.length, coLoi, laiGiam, dongLuu };
}

/** Gom theo sản phẩm: mỗi sản phẩm một lượt lưu (action nhận `productId` + các mã của nó). */
export function nhomTheoSanPham(dongLuu: TomTatDienNhanh["dongLuu"]): { productId: string; dong: TomTatDienNhanh["dongLuu"] }[] {
  const ra = new Map<string, TomTatDienNhanh["dongLuu"]>();
  for (const x of dongLuu) ra.set(x.dong.productId, [...(ra.get(x.dong.productId) ?? []), x]);
  return [...ra].map(([productId, dong]) => ({ productId, dong }));
}

/** Lãi kỳ này đang dư ít nhất bấy nhiêu: Σ đã bán × giá vốn Pancake của các mã đã bán mà Pancake có giá vốn. */
export function laiDangDuIt(hien: readonly DongDienNhanh[], giaPancake: Record<string, number | null>): number {
  return hien.reduce((a, d) => a + (d.daBan > 0 && (giaPancake[d.variantId] ?? 0) > 0 ? d.daBan * (giaPancake[d.variantId] as number) : 0), 0);
}
