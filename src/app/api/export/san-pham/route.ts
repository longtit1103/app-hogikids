import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { khoangServerThuocTinh } from "@/lib/date-range";
import { giaiKyTrangKenh } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { congRoute } from "@/lib/quyen/cong-route";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";
import { dungXlsxBuffer, ghiNhatKyXuat, phanHoiTaiFile, tuChoiNeuThieuQuyen } from "@/lib/reports/xuat-xlsx-server";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import type { NhanSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { giaiThamSoSanPham } from "@/lib/san-pham/tham-so-san-pham";
import { locVaXepMa } from "@/lib/san-pham/xuat-ma-san-pham-xlsx";
import {
  dungXuatMaChe,
  dungXuatMaDayDu,
  dungXuatSanPhamChe,
  dungXuatSanPhamDayDu,
  tapIdTheoViec,
  tenFileXuatSanPham,
} from "@/lib/san-pham/xuat-san-pham-xlsx";
import { locSanPham, xepSanPham, type DongXep } from "@/lib/san-pham/xep-loc-san-pham";

/** Lỗi/thiếu nguồn là kết quả theo quyền người xem ⇒ không để trình duyệt/CDN giữ lại. */
const KHONG_LUU = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/export/san-pham?<tham số như trang> — Excel đúng TẬP đang lọc + đúng thứ tự sắp xếp của `/san-pham`, mọi
 * trang (không chỉ trang 1).
 *
 * Tập dòng tính lại ở SERVER từ tham số (`xem`, `kenh`, `loc`, `dm`, `q`, `xep`, kỳ) bằng CHÍNH `docDuLieuSanPham` +
 * hàm lọc + sắp của trang (`locSanPham`/`xepSanPham`, hoặc `locMa`/`xepMa` khi `xem=ma`) — không nhận danh sách id từ
 * client. Kỳ giải như trang (`tu/den` > `range` > cookie > "Tháng này").
 *
 * Xem theo sản phẩm: file có thêm sheet từng mã của các sản phẩm đó. `xem=ma`: file chỉ có sheet từng mã đang lọc.
 *
 * Quyền: `san-pham:xem` ∧ `xuat-du-lieu`. Thiếu `gia-von-loi-nhuan:xem` ⇒ file dựng từ KIỂU CHE (không có cột giá vốn,
 * lãi, biên, giá trị tồn), và `loc` giá vốn / `xep=lai|bien|von|gt` bị bỏ y như trang (cùng `giaiThamSoSanPham`) nên
 * không suy được giá vốn qua tập dòng hay thứ tự dòng.
 *
 * Lỗi đọc/dựng file sau cổng quyền ⇒ 500 chung chung `LOI_HE_THONG` (chi tiết chỉ ở log máy chủ); cả 500 lẫn 503
 * `NGUON_CHUA_SAN_SANG` đều `no-store`.
 */
export async function GET(req: Request): Promise<Response> {
  const c = await congRoute("san-pham:xem");
  if (!c.ok) return c.response;
  const nd = c.nguoiDung;
  const tuChoi = await tuChoiNeuThieuQuyen(nd, ["xuat-du-lieu"]);
  if (tuChoi) return tuChoi;

  try {
    // Giá trị ĐẦU của mỗi khoá lặp — cùng nghĩa với cách trang chuẩn hoá `searchParams`.
    const sp = thamSoDauTienTuUrl(new URL(req.url).searchParams);
    const now = new Date();
    const quyen = quyenGiaVonCua(nd);
    const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
    const ky = giaiKyTrangKenh(rangeGoc, now, {}, nhanKy);
    // `kenh` chỉ được xét hợp lệ tại loader (kênh có đơn trong cửa sổ đọc): ở đây cho qua đúng giá trị client gửi.
    const { trangThai } = giaiThamSoSanPham(sp, quyen.coQuyenGiaVon, sp.kenh ? [sp.kenh] : []);

    const du = await docDuLieuSanPham({
      kyTinh: ky.kyTinh,
      kySoSanh: ky.kySoSanh,
      nhanKySoSanh: ky.thongTin.nhanKySoSanh,
      nhanKy,
      thamSo: trangThai,
      quyen,
      quyenThaoTac: { coQuyenSua: coQuyen(nd, "san-pham:sua"), coQuyenXuat: true },
      now,
      // Khối Pancake đọc Bronze (nặng): chỉ đọc khi bộ lọc đang là nhóm lệch Pancake.
      boQuaLechPancake: trangThai.viec !== "lechPancake",
      canDongMa: true,
    });

    // Danh sách sản phẩm của nhóm "lệch Pancake" đến từ khối nạp trễ — chỉ đọc + chờ khối đó khi bộ lọc cần nó.
    let idLechPancake: string[] | null = null;
    if (du.coQuyenGiaVon && du.thamSo.viec === "lechPancake") {
      const lech = await du.lechPancake;
      if (!lech.ok) {
        return Response.json(
          { error: "Chưa dựng được nhóm giá vốn lệch Pancake — thử lại sau", code: "NGUON_CHUA_SAN_SANG" },
          { status: 503, headers: KHONG_LUU },
        );
      }
      idLechPancake = lech.duLieu.nhom.danhSach;
    }
    const boLoc = {
      idTrongViec: du.thamSo.viec ? tapIdTheoViec(du, du.thamSo.viec, idLechPancake) : null,
      nhan: du.thamSo.nhan,
      dm: du.thamSo.dm,
      q: du.thamSo.q,
    };
    const locVaXep = <T extends DongXep & { nhan: readonly NhanSanPham[] }>(dong: readonly T[]): T[] =>
      xepSanPham(locSanPham(dong, boLoc), du.thamSo.xep, du.thamSo.chieu);

    const xemMa = du.thamSo.xem === "ma";
    const sheets = du.coQuyenGiaVon
      ? xemMa
        ? dungXuatMaDayDu(du, locVaXepMa(du.dongMa, du.thamSo))
        : dungXuatSanPhamDayDu(du, locVaXep(du.dong))
      : xemMa
        ? dungXuatMaChe(du, locVaXepMa(du.dongMa, du.thamSo))
        : dungXuatSanPhamChe(du, locVaXep(du.dong));
    const buf = dungXlsxBuffer(sheets);
    // Sheet đầu là bảng chính của cách xem: số sản phẩm, hoặc số mã khi xem từng cỡ/màu.
    await ghiNhatKyXuat(nd, "san-pham", { ky: khoangServerThuocTinh(ky.kyTinh), soDong: sheets[0].rows.length });
    return phanHoiTaiFile(buf, tenFileXuatSanPham(du), "xlsx");
  } catch (e) {
    console.error("[export/san-pham] không dựng được file xuất sản phẩm:", e);
    return Response.json({ error: "Không xuất được danh sách sản phẩm", code: "LOI_HE_THONG" }, { status: 500, headers: KHONG_LUU });
  }
}
