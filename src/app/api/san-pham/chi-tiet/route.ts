import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { giaiKyTrangKenh } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { prisma } from "@/lib/prisma";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { congRoute } from "@/lib/quyen/cong-route";
import { docChiTietSanPham } from "@/lib/san-pham/doc/doc-chi-tiet-san-pham";
import { giaiThamSoSanPham } from "@/lib/san-pham/tham-so-san-pham";

/** Dữ liệu theo quyền người xem ⇒ không bao giờ để trình duyệt/CDN giữ lại. */
const KHONG_LUU = { "Cache-Control": "no-store" } as const;

/** Độ dài tối đa của mã sản phẩm — cùng trần với tham số `sp` của trang. */
const DO_DAI_ID_TOI_DA = 120;
/** Ngăn kéo chỉ vẽ 30 ngày gần nhất; loader dựng 60 ngày (phần còn lại dùng nơi khác) — không gửi thừa qua mạng. */
const SO_NGAY_GUI_NGAN_KEO = 30;

const khongTimThay = () =>
  Response.json({ error: "Không tìm thấy sản phẩm", code: "KHONG_TIM_THAY" }, { status: 404, headers: KHONG_LUU });

/**
 * GET /api/san-pham/chi-tiet?sp=<productId>[&kenh=][&tu=&den= | &range=] — dữ liệu ngăn kéo của MỘT sản phẩm.
 *
 * Quyền: `san-pham:xem`. Người thiếu `gia-von-loi-nhuan:xem` nhận bản CHE dựng ở server (`docChiTietSanPham` không
 * đọc `costPrice` ở nhánh đó): JSON không có giá vốn, lãi hay số Pancake. Chỉ ĐỌC, không ghi DB.
 *
 * Kỳ giải đúng như trang (`tu/den` > `range` > cookie > "Tháng này", kỳ so sánh cùng hàm với trang); `kenh` lạ ⇒ tất
 * cả kênh (cùng hàm chuẩn hoá của trang). Mã sản phẩm thiếu / quá dài / không có ⇒ 404 gọn; lỗi đọc ⇒ 500 chung chung,
 * chi tiết chỉ ghi log máy chủ.
 */
export async function GET(req: Request): Promise<Response> {
  const c = await congRoute("san-pham:xem");
  if (!c.ok) return c.response;

  const sp = thamSoDauTienTuUrl(new URL(req.url).searchParams);
  const productId = (sp.sp ?? "").trim();
  if (!productId || productId.length > DO_DAI_ID_TOI_DA) return khongTimThay();

  try {
    const now = new Date();
    const quyen = quyenGiaVonCua(c.nguoiDung);
    const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
    const ky = giaiKyTrangKenh(rangeGoc, now, {}, nhanKy);
    const kenhHopLe = (await prisma.channel.findMany({ select: { id: true } })).map((k) => k.id);
    const { trangThai } = giaiThamSoSanPham({ kenh: sp.kenh }, quyen.coQuyenGiaVon, kenhHopLe);

    const chiTiet = await docChiTietSanPham({
      productId,
      kenh: trangThai.kenh,
      kyTinh: ky.kyTinh,
      kySoSanh: ky.kySoSanh,
      quyen,
      now,
    });
    if (!chiTiet) return khongTimThay();
    return Response.json({ ...chiTiet, chuoiNgay: chiTiet.chuoiNgay.slice(-SO_NGAY_GUI_NGAN_KEO) }, { headers: KHONG_LUU });
  } catch (e) {
    console.error("[san-pham/chi-tiet] không đọc được chi tiết sản phẩm:", e);
    return Response.json({ error: "Không tải được chi tiết sản phẩm", code: "LOI_HE_THONG" }, { status: 500, headers: KHONG_LUU });
  }
}
