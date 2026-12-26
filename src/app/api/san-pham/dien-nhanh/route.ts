import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { kiemQuyenXemGiaVon } from "@/lib/actions/cong-gia-von";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { giaiKyTrangKenh } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { congRoute } from "@/lib/quyen/cong-route";
import { docDanhSachDienNhanh } from "@/lib/san-pham/doc/doc-danh-sach-dien-nhanh";

/** Dữ liệu theo quyền người xem ⇒ không bao giờ để trình duyệt/CDN giữ lại. */
const KHONG_LUU = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/san-pham/dien-nhanh[?tu=&den= | &range=] — danh sách mã thiếu giá vốn của màn "Điền nhanh".
 *
 * Quyền: `san-pham:sua` ∧ `gia-von-loi-nhuan:xem`, kiểm Ở SERVER. Danh sách chính là thông tin giá vốn (lọc theo
 * `costPrice = 0`), nên thiếu quyền nào cũng bị TỪ CHỐI 403 (kèm nhật ký `TU_CHOI_QUYEN`) — không trả mảng rỗng lặng
 * lẽ. Kỳ giải đúng như trang và như `/api/san-pham/chi-tiet` (`tu/den` > `range` > cookie > "Tháng này"). Chỉ ĐỌC.
 */
export async function GET(req: Request): Promise<Response> {
  const c = await congRoute("san-pham:sua");
  if (!c.ok) return c.response;
  const giaVon = await kiemQuyenXemGiaVon(c.nguoiDung);
  if (!giaVon.ok) return Response.json({ error: giaVon.error, code: giaVon.code }, { status: 403, headers: KHONG_LUU });

  try {
    const now = new Date();
    const sp = thamSoDauTienTuUrl(new URL(req.url).searchParams);
    const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
    const { kyTinh } = giaiKyTrangKenh(rangeGoc, now, {}, nhanKy);
    return Response.json(await docDanhSachDienNhanh(kyTinh), { headers: KHONG_LUU });
  } catch (e) {
    console.error("[san-pham/dien-nhanh] không đọc được danh sách mã thiếu giá vốn:", e);
    return Response.json({ error: "Không tải được danh sách", code: "LOI_HE_THONG" }, { status: 500, headers: KHONG_LUU });
  }
}
