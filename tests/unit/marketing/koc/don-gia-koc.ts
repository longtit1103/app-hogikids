/** Dựng `DonNguon` / `DongKoc` giả cho test hàm thuần KOC — chỉ khai phần cần nói, còn lại là giá trị trung tính. */
import type { DonNguon, DongKoc, TienDon } from "@/lib/marketing/koc/kieu-du-lieu-koc";

export const tienGia = (o: Partial<TienDon> = {}): TienDon => ({
  lai: 0,
  phiSan: 0,
  giaVon: 0,
  matViHoan: 0,
  chuaChotPhi: false,
  thieuGiaVon: false,
  ...o,
});

let dem = 0;
export function donGia(o: Partial<DonNguon> = {}): DonNguon {
  dem += 1;
  return {
    id: `don-${dem}`,
    maDon: String(dem),
    ngay: "2026-12-20",
    ketCuc: "hop-le",
    nhom: "koc-video",
    koc: "a",
    nhieuKoc: false,
    doanhThu: 0,
    giaTriDon: 0,
    hoaHong: 0,
    sanPham: [],
    tien: tienGia(),
    ...o,
  };
}

type TienKoc = NonNullable<DongKoc["tien"]>;
export const tienKocGia = (o: Partial<TienKoc> = {}): TienKoc => ({
  lai: 0,
  phiSan: 0,
  giaVon: 0,
  matViHoan: 0,
  donChuaChotPhi: 0,
  donThieuGiaVon: 0,
  ...o,
});

export function dongKocGia(o: Partial<DongKoc> = {}): DongKoc {
  return {
    koc: "a",
    kenhChinh: "koc-video",
    mauHayHoan: null,
    don: 0,
    donHopLe: 0,
    doanhThu: 0,
    hoaHong: 0,
    hoan: 0,
    huy: 0,
    khongRo: 0,
    tien: tienKocGia(),
    ...o,
  };
}
