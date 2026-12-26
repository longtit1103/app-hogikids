import Link from "next/link";
import { permanentRedirect, redirect } from "next/navigation";

import { CostImportModal } from "@/components/products/cost-import-modal";
import { NutXuatSanPham } from "@/components/san-pham/rap-trang/nut-xuat-san-pham";
import { TrangSanPhamRap } from "@/components/san-pham/rap-trang/trang-san-pham-rap";
import { PageTitle } from "@/components/shell/page-title";
import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { giaiKyTrangKenh } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { hrefNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import { timSanPhamTheoSku } from "@/lib/san-pham/doc/tim-san-pham-theo-sku";
import { GIA_TRI_KHONG_TRA_SKU, giaiThamSoSanPham, giuKyTuThamSo, hrefSanPham, hrefSanPhamTuTraSku } from "@/lib/san-pham/tham-so-san-pham";

type SearchParamsSanPhamTrang = SearchParamsTho<{
  xem?: string;
  loc?: string;
  kenh?: string;
  xep?: string;
  dm?: string;
  q?: string;
  trang?: string;
  sp?: string;
  dien?: string;
  tra?: string;
  tu?: string;
  den?: string;
  range?: string;
}>;

/**
 * `/san-pham` — danh sách sản phẩm theo kỳ + ngăn kéo chi tiết + màn Điền nhanh giá vốn.
 *
 * Kỳ theo bộ chọn kỳ toàn cục (`tu/den` > `range` > cookie > "Tháng này", như `/kenh`); kỳ so sánh do loader dựng. Mọi
 * bộ lọc/sắp/trang/ngăn kéo là trạng thái URL do trình duyệt giữ (không về server); server chỉ đọc dữ liệu một lần theo
 * kỳ + kênh. Thiếu `gia-von-loi-nhuan:xem` ⇒ loader dựng bản CHE ở server (không đọc `costPrice`).
 *
 * Link cũ (`?loc=da_ban_thieu_gia_von | thieu_gia_von | sap_het`) chuyển hướng 308 sang từ vựng mới, GIỮ kỳ trên URL.
 * `?q=<sku>` khớp đúng một sản phẩm ⇒ chuyển sang `?sp=` để mở ngăn kéo (link từ ngăn kéo sản phẩm trong đơn).
 */
export default async function SanPhamPage({ searchParams }: { searchParams: Promise<SearchParamsSanPhamTrang> }) {
  // Cổng ngay tại trang, không chỉ dựa vào layout — xem ghi chú ở `/don-hang`.
  const nd = await yeuCauQuyenTrang("/san-pham", "san-pham:xem");
  const quyen = quyenGiaVonCua(nd);
  // Sửa/nhập/đồng bộ giá vốn cần CẢ quyền sửa module lẫn quyền thấy giá vốn (spec phân quyền §1.1).
  const suaGiaVon = coQuyen(nd, "san-pham:sua") && quyen.coQuyenGiaVon;

  // Tham số lặp (?q=a&q=b) Next trả MẢNG — chuẩn hoá trước khi dùng.
  const sp = chuanHoaSearchParams(await searchParams);
  const now = new Date();
  const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
  const ky = giaiKyTrangKenh(rangeGoc, now, {}, nhanKy);
  // `kenh` chỉ được xét hợp lệ tại loader (kênh có đơn trong cửa sổ đọc): ở đây cho qua đúng giá trị client gửi.
  const { trangThai, daDungAlias } = giaiThamSoSanPham(sp, quyen.coQuyenGiaVon, sp.kenh ? [sp.kenh] : []);

  // Kỳ trên URL (nếu có) đi theo mọi lần chuyển hướng: link drill từ Lãi/Lỗ mang `tu/den` không được rơi về kỳ cookie.
  const giuKy = giuKyTuThamSo(sp);
  if (daDungAlias) permanentRedirect(hrefSanPham(trangThai, giuKy));
  // Ở cách xem từng mã, `q` luôn là bộ lọc của bảng (khớp đúng một SKU thì bảng ra đúng một dòng).
  if (trangThai.xem === "san-pham" && !trangThai.sp && trangThai.q.trim() && sp.tra !== GIA_TRI_KHONG_TRA_SKU) {
    const idKhop = await timSanPhamTheoSku(trangThai.q);
    if (idKhop) redirect(hrefSanPhamTuTraSku({ ...trangThai, sp: idKhop }, giuKy));
  }

  const du = await docDuLieuSanPham({
    kyTinh: ky.kyTinh,
    kySoSanh: ky.kySoSanh,
    nhanKySoSanh: ky.thongTin.nhanKySoSanh,
    nhanKy,
    thamSo: trangThai,
    quyen,
    quyenThaoTac: { coQuyenSua: coQuyen(nd, "san-pham:sua"), coQuyenXuat: coQuyen(nd, "xuat-du-lieu") },
    now,
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Dưới 768px tiêu đề trang ẩn (thanh trên cùng đã ghi tên mục) nên dòng đếm cần chỗ riêng — bản mẫu có dòng này ở 390. Khi in tiêu đề trang hiện lại (print:flex) nên dòng này ẩn để số không lặp. */}
      <p data-dem-san-pham-hep className="m-0 text-sm text-muted-foreground md:hidden print:hidden">
        {du.theSo.tongSanPham.toLocaleString("vi-VN")} sản phẩm · {du.theSo.tongMa.toLocaleString("vi-VN")} SKU
      </p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle title="Sản phẩm">
          <p className="text-sm text-muted-foreground">
            {du.theSo.tongSanPham.toLocaleString("vi-VN")} sản phẩm · {du.theSo.tongMa.toLocaleString("vi-VN")} SKU
          </p>
        </PageTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={hrefNhapXuatKho({}, giuKy)}
            className="rounded-lg border border-hairline px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-surface-soft hover:text-ink"
          >
            Nhập – xuất kho
          </Link>
          {du.quyenThaoTac.coQuyenXuat && <NutXuatSanPham />}
          {suaGiaVon && (
            <>
              {/*
                Đường vào CỐ ĐỊNH cho màn đồng bộ giá vốn. Không dựa vào dải cảnh báo: dải đó im khi
                "đang khớp" (đúng ý) NHƯNG cũng im ở mức `chua-kiem` — nếu đó là link duy nhất thì màn
                duyệt bị cô lập, chỉ vào được bằng gõ tay URL.
              */}
              <Link
                href="/san-pham/dong-bo-gia-von"
                className="rounded-lg border border-hairline px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-surface-soft hover:text-ink"
              >
                Đồng bộ giá vốn từ Pancake
              </Link>
              <CostImportModal choPhepTaiMau={coQuyen(nd, "xuat-du-lieu")} />
            </>
          )}
        </div>
      </div>

      <TrangSanPhamRap duLieu={du} />
    </div>
  );
}
