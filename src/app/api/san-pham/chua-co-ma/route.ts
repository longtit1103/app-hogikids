import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { giaiKyTrangKenh } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { docSoTrang } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { congRoute } from "@/lib/quyen/cong-route";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";
import { docHangBanChuaCoMa } from "@/lib/san-pham/doc/doc-hang-ban-chua-co-ma";
import { giaiThamSoSanPham } from "@/lib/san-pham/tham-so-san-pham";

const KHONG_LUU = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/san-pham/chua-co-ma?tu=&den=[&kenh=][&trang=] — từng dòng "Hàng bán chưa có mã" của trang Sản phẩm, 20 dòng
 * mỗi trang. Kỳ + kênh giải đúng như trang. Quyền: `san-pham:xem`; mã đơn và link mở đơn chỉ có khi thêm `don-hang:xem`.
 * Chỉ ĐỌC.
 */
export async function GET(req: Request): Promise<Response> {
  const c = await congRoute("san-pham:xem");
  if (!c.ok) return c.response;

  const sp = thamSoDauTienTuUrl(new URL(req.url).searchParams);
  try {
    const now = new Date();
    const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
    const { kyTinh } = giaiKyTrangKenh(rangeGoc, now, {}, nhanKy);
    const kenhHopLe = (await prisma.channel.findMany({ select: { id: true } })).map((k) => k.id);
    const { trangThai } = giaiThamSoSanPham({ kenh: sp.kenh }, false, kenhHopLe);
    const kq = await docHangBanChuaCoMa({
      kyTinh,
      kenh: trangThai.kenh,
      trang: docSoTrang(sp.trang),
      coXemDon: coQuyen(c.nguoiDung, "don-hang:xem"),
    });
    return Response.json(kq, { headers: KHONG_LUU });
  } catch (e) {
    console.error("[san-pham/chua-co-ma] không đọc được danh sách:", e);
    return Response.json({ error: "Không tải được danh sách", code: "LOI_HE_THONG" }, { status: 500, headers: KHONG_LUU });
  }
}
