/** Gộp số của vài nhóm nguồn đơn thành một dòng. Hàm thuần: chỉ cộng, không có công thức tiền nào ở đây. */
import type { DongNhom, SoKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

export const laNhomKoc = (n: DongNhom) => n.nhom.startsWith("koc-");

/** `coTien: false` (thiếu quyền, đọc từ dòng tổng) ⇒ `tien: null`, kể cả khi không nhóm nào để cộng. */
export function gopNhom(ds: readonly DongNhom[], coTien: boolean): SoKoc {
  const tien = { lai: 0, phiSan: 0, giaVon: 0, matViHoan: 0, donChuaChotPhi: 0, donThieuGiaVon: 0 };
  const so = { don: 0, donHopLe: 0, doanhThu: 0, hoaHong: 0, hoan: 0, huy: 0, khongRo: 0 };
  for (const n of ds) {
    for (const k of Object.keys(so) as (keyof typeof so)[]) so[k] += n[k];
    if (n.tien) for (const k of Object.keys(tien) as (keyof typeof tien)[]) tien[k] += n.tien[k];
  }
  return { ...so, tien: coTien ? tien : null };
}
