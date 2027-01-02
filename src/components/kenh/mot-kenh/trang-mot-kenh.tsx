/**
 * Trang một kênh `/kenh/:id` (B1–B7). Server component: nhận `DuLieuMotKenhTheoQuyen` đã dựng ở loader (bản che
 * thiếu hẳn trường giá vốn/lợi nhuận/chi phí khác nên các khối chỉ-chủ-shop không có gì để vẽ — không ẩn bằng CSS) và
 * ráp các khối. Khối nặng (phí sàn từng khoản, sản phẩm, biểu đồ ngày) là Promise đọc qua `<Suspense>`, một khối lỗi
 * chỉ hiện hộp lỗi của khối đó. `data-khoang-server` nằm ở khung gốc (e2e bộ chọn ngày dựa vào).
 */
import { AddChannelAdsButton } from "@/components/kenh/add-channel-ads-button";
import { BieuDoDoanhThuQuangCao } from "@/components/kenh/mot-kenh/bieu-do-doanh-thu-quang-cao";
import { DauTrangKenh } from "@/components/kenh/mot-kenh/dau-trang-kenh";
import { HoanHuyKenh } from "@/components/kenh/mot-kenh/hoan-huy-kenh";
import { KhoiStream } from "@/components/kenh/mot-kenh/khoi-cho-stream";
import { PhiSanTungKhoan } from "@/components/kenh/mot-kenh/phi-san-tung-khoan";
import { SanPhamTrenKenh } from "@/components/kenh/mot-kenh/san-pham-tren-kenh";
import { TabKenh } from "@/components/kenh/mot-kenh/tab-kenh";
import { TheSoMotKenh } from "@/components/kenh/mot-kenh/the-so-mot-kenh";
import { ThacLoiNhuanKenh } from "@/components/kenh/mot-kenh/thac-loi-nhuan-kenh";
import type { DiemNgayKenhCheTruong, DuLieuMotKenhTheoQuyen } from "@/lib/kenh/kieu-du-lieu-kenh";
import { hrefXemDonHoanHuy } from "@/lib/kenh/tham-so-kenh";

export function TrangMotKenh({ du, homNay }: { du: DuLieuMotKenhTheoQuyen; homNay: Date }) {
  const { kenh, nay, truoc, ky, quyenThaoTac, chiPhiQuangCao } = du;

  const nutGhiChiPhi = quyenThaoTac.suaChiPhi ? (
    <AddChannelAdsButton
      channelId={kenh.id}
      channelName={kenh.ten}
      isActive={kenh.dangBat}
      categories={chiPhiQuangCao.danhMuc}
      channels={chiPhiQuangCao.kenhDangBat}
      mocKhoaSo={chiPhiQuangCao.mocKhoaSo}
      coHoSoViShopeeAds={chiPhiQuangCao.coHoSoViShopeeAds}
      className="w-full md:w-auto"
    />
  ) : null;

  const phiSan = (
    <KhoiStream
      p={du.phiSanTungKhoan}
      ten="Phí sàn từng khoản"
      caoCho="h-72"
      ve={(khoan) => (
        <PhiSanTungKhoan khoan={khoan} doanhThuNay={nay.doanhThu} doanhThuTruoc={truoc.doanhThu} phiSanNay={nay.phiSan} homNay={homNay} />
      )}
    />
  );

  return (
    <div
      className="-mx-4 -mt-6 -mb-16 flex flex-col gap-3.5 bg-tq-nen px-4 pt-3 pb-16 font-sans md:-mx-6 md:-mb-6 md:gap-4 md:px-6 md:pt-6 md:pb-6"
      data-khoang-server={ky.khoangServer}
    >
      <DauTrangKenh kenh={kenh} boChuyenKenh={du.boChuyenKenh} ky={ky} quyen={quyenThaoTac} nutGhiChiPhi={nutGhiChiPhi} />

      <TheSoMotKenh nay={nay} truoc={truoc} />

      {du.coQuyenGiaVon ? <ThacLoiNhuanKenh nay={du.nay} truoc={du.truoc} /> : null}

      <div className="grid gap-3.5 md:gap-4 xl:grid-cols-2 xl:items-start">
        {phiSan}
        <HoanHuyKenh
          kenhId={kenh.id}
          nay={nay}
          truoc={truoc}
          hoanHuy={du.hoanHuy}
          hrefXem={hrefXemDonHoanHuy(kenh.id, ky.thamSo)}
          homNay={homNay}
        />
      </div>

      {du.coQuyenGiaVon ? (
        <KhoiStream
          p={du.sanPham}
          ten="Sản phẩm trên kênh này"
          caoCho="h-80"
          ve={(bang) => <SanPhamTrenKenh che={false} bang={bang} tenKenh={kenh.ten} homNay={homNay} />}
        />
      ) : (
        <KhoiStream
          p={du.sanPham}
          ten="Sản phẩm trên kênh này"
          caoCho="h-80"
          ve={(bang) => <SanPhamTrenKenh che bang={bang} tenKenh={kenh.ten} homNay={homNay} />}
        />
      )}

      <KhoiStream<DiemNgayKenhCheTruong[]>
        p={du.chuoiNgay}
        ten="Doanh thu và quảng cáo theo ngày"
        caoCho="h-80"
        ve={(diem) => <BieuDoDoanhThuQuangCao diem={diem} mau={kenh.mau} />}
      />

      <TabKenh du={du} />
    </div>
  );
}
