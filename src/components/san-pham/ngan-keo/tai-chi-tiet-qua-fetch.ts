/**
 * Cầu nối ngăn kéo ↔ `GET /api/san-pham/chi-tiet` mà KHÔNG import route: chỉ dựng URL (chép `kenh` + `tu`/`den`/`range`
 * của URL TRANG — route tự giải kỳ như trang, thiếu thì rơi về cookie và số ngăn kéo lệch số dòng bảng khi trang mở bằng
 * link drill `?tu&den`) và gọi `fetch`. Người dựng trang đưa `taiChiTietQuaFetch()` vào props `taiChiTiet`.
 */
import type { TaiChiTietNganKeo, ThamSoTaiChiTiet } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

const DUONG_DAN_CHI_TIET = "/api/san-pham/chi-tiet";

/** `tu`/`den`/`range` ĐẦU TIÊN của một chuỗi query (cùng nghĩa với cách trang chuẩn hoá `searchParams`). */
export function kyTuUrlTrang(search: string): Pick<ThamSoTaiChiTiet, "tu" | "den" | "range"> {
  const p = new URLSearchParams(search);
  const ra: Pick<ThamSoTaiChiTiet, "tu" | "den" | "range"> = {};
  for (const k of ["tu", "den", "range"] as const) {
    const v = p.get(k);
    if (v) ra[k] = v;
  }
  return ra;
}

export function urlChiTietSanPham(t: ThamSoTaiChiTiet): string {
  const q = new URLSearchParams({ sp: t.sp, kenh: t.kenh });
  if (t.tu) q.set("tu", t.tu);
  if (t.den) q.set("den", t.den);
  if (t.range) q.set("range", t.range);
  return `${DUONG_DAN_CHI_TIET}?${q.toString()}`;
}

export function taiChiTietQuaFetch(goi: typeof fetch = (...a) => fetch(...a)): TaiChiTietNganKeo {
  return async (t, huy) => {
    const res = await goi(urlChiTietSanPham(t), { cache: "no-store", signal: huy });
    if (!res.ok) throw new Error(`chi-tiet ${res.status}`);
    return (await res.json()) as ChiTietSanPhamTheoQuyen;
  };
}
