"use client";

/**
 * Trang `/kenh` — so các kênh với nhau (A1–A5). Nhận dữ liệu server dựng sẵn (`DuLieuSoKenh` bản chủ shop hoặc
 * `DuLieuSoKenhChe` cho người thiếu quyền giá vốn/lợi nhuận — kiểu RIÊNG, trường nhạy cảm không có trong payload).
 * Component không tính lại tỉ lệ: mọi số đi qua hàm thuần ở `src/lib/kenh`. Các khối stream (chuỗi ngày, cầu nối)
 * đọc bằng `use` trong `<Suspense>`; một khối lỗi chỉ hiện hộp lỗi của khối đó.
 */
import { KhuDauSoKenh } from "@/components/kenh/so-kenh/khu-dau-so-kenh";
import { CauNoiLoiNhuanRong } from "@/components/kenh/so-kenh/cau-noi-loi-nhuan-rong";
import { ChiPhiTungKenh } from "@/components/kenh/so-kenh/chi-phi-tung-kenh";
import { DauTrangSoKenh } from "@/components/kenh/so-kenh/dau-trang-so-kenh";
import { DongGopCacKenh } from "@/components/kenh/so-kenh/dong-gop-kenh";
import { XepHangKenh } from "@/components/kenh/so-kenh/xep-hang-kenh";
import type { DuLieuSoKenhTheoQuyen } from "@/lib/kenh/kieu-du-lieu-kenh";
import { nhanXetKenh, nhanXetKenhChe } from "@/lib/kenh/nhan-xet-kenh";
import { cn } from "@/lib/utils";

export function TrangSoKenh({ du, homNay }: { du: DuLieuSoKenhTheoQuyen; homNay: Date }) {
  const che = !du.coQuyenGiaVon;
  const kyThamSo = du.ky.thamSo;
  // Câu "Đáng chú ý": bản che chỉ chạy hai luật không cần lợi nhuận, trên dữ liệu che.
  const nhanXet = du.coQuyenGiaVon ? nhanXetKenh(du.kenhNay, du.kenhTruoc) : nhanXetKenhChe(du.kenhNay, du.kenhTruoc);

  return (
    <div className="flex min-w-0 flex-col gap-3.5" data-khoang-server={du.ky.khoangServer}>
      <DauTrangSoKenh ky={du.ky} />
      <KhuDauSoKenh
        nay={du.kenhNay}
        truoc={du.kenhTruoc}
        che={che}
        chuoiNgay={du.chuoiNgay}
        nhanXet={nhanXet}
        kyThamSo={kyThamSo}
        homNay={homNay}
      />
      <XepHangKenh
        nay={du.kenhNay}
        truoc={du.kenhTruoc}
        chuaPhatSinh={du.kenhChuaPhatSinh}
        che={che}
        xepBanDau={du.thamSo.xep}
        kyThamSo={kyThamSo}
        coKenhDangBat={du.coKenhDangBat}
        xemCaiDat={du.quyenThaoTac.xemCaiDat}
        homNay={homNay}
      />
      <ChiPhiTungKenh nay={du.kenhNay} truoc={du.kenhTruoc} che={che} />
      <div className={cn("grid min-w-0 items-start gap-3.5", du.coQuyenGiaVon && "lg:grid-cols-2")}>
        <DongGopCacKenh nay={du.kenhNay} che={che} homNay={homNay} />
        {du.coQuyenGiaVon ? <CauNoiLoiNhuanRong cauNoi={du.cauNoi} kyThamSo={kyThamSo} homNay={homNay} /> : null}
      </div>
    </div>
  );
}
