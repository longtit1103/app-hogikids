/**
 * Tham số URL của trang Nhập – xuất kho. Hàm THUẦN, dùng ở cả server lẫn trình duyệt.
 *
 * `ma` (mã biến thể Pancake) và `sp` (id sản phẩm trong app) là "xem riêng": khớp CHÍNH XÁC, vì tìm theo tên sẽ lẫn
 * hai sản phẩm có tên chứa nhau. Có `ma` thì bỏ `sp`.
 */
import type { GiuKy } from "@/lib/san-pham/tham-so-san-pham";
import { PAGE_SIZE } from "@/lib/page-size";

import { laLoaiBienDongKho, type LoaiBienDongKho } from "./loai-bien-dong-kho";

export const DUONG_DAN_NHAP_XUAT_KHO = "/san-pham/nhap-xuat";
export const SO_DONG_MOI_TRANG = PAGE_SIZE;
export const DO_DAI_TIM_TOI_DA = 80;
const DO_DAI_ID_TOI_DA = 120;
const TRANG_TOI_DA = 100_000;

export type ChieuKho = "vao" | "ra";
export type LocNhapXuatKho = {
  q: string;
  loai: LoaiBienDongKho | null;
  chieu: ChieuKho | null;
  ma: string | null;
  sp: string | null;
  trang: number;
};
export const LOC_TRONG: Readonly<LocNhapXuatKho> = Object.freeze({ q: "", loai: null, chieu: null, ma: null, sp: null, trang: 1 });

export function giaiThamSoNhapXuatKho(sp: { q?: string; loai?: string; chieu?: string; ma?: string; sp?: string; trang?: string }): LocNhapXuatKho {
  const trang = /^\d{1,9}$/.test(sp.trang ?? "") ? Number(sp.trang) : 1;
  const id = (x: string | undefined) => (x ?? "").trim().slice(0, DO_DAI_ID_TOI_DA) || null;
  const ma = id(sp.ma);
  return {
    q: (sp.q ?? "").trim().slice(0, DO_DAI_TIM_TOI_DA),
    loai: laLoaiBienDongKho(sp.loai) ? sp.loai : null,
    chieu: sp.chieu === "vao" || sp.chieu === "ra" ? sp.chieu : null,
    ma,
    sp: ma ? null : id(sp.sp),
    trang: Math.min(Math.max(trang, 1), TRANG_TOI_DA),
  };
}

export const coBoLoc = (l: LocNhapXuatKho): boolean => Boolean(l.q || l.loai || l.chieu || l.ma || l.sp);

/** Đổi bộ lọc mà không truyền `trang` thì về trang 1. */
export function hrefNhapXuatKho(loc: Partial<LocNhapXuatKho>, giuKy?: GiuKy): string {
  const p = new URLSearchParams();
  if (loc.q) p.set("q", loc.q.slice(0, DO_DAI_TIM_TOI_DA));
  if (loc.ma) p.set("ma", loc.ma);
  else if (loc.sp) p.set("sp", loc.sp);
  if (loc.chieu) p.set("chieu", loc.chieu);
  if (loc.loai) p.set("loai", loc.loai);
  if (loc.trang && loc.trang > 1) p.set("trang", String(loc.trang));
  if (giuKy?.tu && giuKy.den) {
    p.set("tu", giuKy.tu);
    p.set("den", giuKy.den);
  } else if (giuKy?.range) p.set("range", giuKy.range);
  const qs = p.toString();
  return qs ? `${DUONG_DAN_NHAP_XUAT_KHO}?${qs}` : DUONG_DAN_NHAP_XUAT_KHO;
}
