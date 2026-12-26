/**
 * Cầu nối màn "Điền nhanh" ↔ `GET /api/san-pham/dien-nhanh` mà KHÔNG import route: chỉ dựng URL (chép `tu`/`den`/`range`
 * của URL TRANG để số "đã bán" cùng kỳ với số ở bảng) và gọi `fetch`. Server là bên kiểm quyền; 403/lỗi ⇒ ném lỗi để
 * màn hiện câu "không tải được", không bao giờ coi là danh sách rỗng.
 */
import { kyTuUrlTrang } from "@/components/san-pham/ngan-keo/tai-chi-tiet-qua-fetch";
import type { DongDienNhanh, TaiDanhSachDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";

const DUONG_DAN_DIEN_NHANH = "/api/san-pham/dien-nhanh";

/** `search` = chuỗi query của URL trang (`window.location.search`). */
export function urlDienNhanh(search: string): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(kyTuUrlTrang(search))) q.set(k, v);
  const s = q.toString();
  return s ? `${DUONG_DAN_DIEN_NHANH}?${s}` : DUONG_DAN_DIEN_NHANH;
}

export function taiDienNhanhQuaFetch(
  docSearch: () => string = () => window.location.search,
  goi: typeof fetch = (...a) => fetch(...a),
): TaiDanhSachDienNhanh {
  return async () => {
    const res = await goi(urlDienNhanh(docSearch()), { cache: "no-store" });
    if (!res.ok) throw new Error(`dien-nhanh ${res.status}`);
    return (await res.json()) as DongDienNhanh[];
  };
}
