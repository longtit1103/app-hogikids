/**
 * D2 — thẻ số đầu trang. Đủ quyền: Đã bán · Doanh thu · "Lãi trước phí sàn và voucher" · Giá trị tồn theo vốn.
 * Bản che (server dựng, không có lãi/giá trị tồn): Đã bán · Doanh thu · Tổng tồn. Phân biệt bằng `laTheSoDay`.
 *
 * Bốn thẻ dùng lưới con (subgrid) để tiêu đề / số / chú thích thẳng hàng giữa các thẻ dù có thẻ xuống dòng. Cỡ số
 * theo bề rộng KHUNG CHỨA (`cqi`), không theo màn hình, nên không vỡ khi thanh bên đổi.
 */
import type { ReactNode } from "react";

import { CanhBaoNho, HoiSanPham, HuyHieuKy, NhanCoHoi, Tien, soNgay } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { laTheSoDay, type TheSoHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { formatSoDem } from "@/lib/format";
import { phanTramTiLe } from "@/lib/san-pham/nhan-xet-san-pham";
import type { KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { cn } from "@/lib/utils";

const CO_SO_SO = "text-[clamp(15px,5.2cqi,24px)] lg:text-[clamp(15px,2.45cqi,24px)] font-bold tracking-[-0.4px] whitespace-nowrap overflow-hidden text-ellipsis";

function The({ nhan, hoi, so, huyHieu, phu, ma }: { nhan: string; hoi?: KhoaTuDienSanPham; so: ReactNode; huyHieu?: ReactNode; phu: ReactNode; ma: string }) {
  return (
    <div
      data-the={ma}
      className="relative row-span-3 grid min-w-0 grid-rows-subgrid content-start gap-y-1.5 rounded-xl bg-tq-the p-3 shadow-tq-the sm:p-4 [&:nth-child(n+3)]:mt-2.5 lg:[&:nth-child(n+3)]:mt-0"
    >
      <div className="block text-xs font-medium text-tq-chu-phu">
        <NhanCoHoi nhan={nhan} hoi={hoi ? <HoiSanPham khoa={hoi} nhan={nhan} /> : null} />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {so}
        {huyHieu}
      </div>
      <div className="text-xs leading-snug text-tq-chu-phu [overflow-wrap:anywhere] [&>div+div]:mt-0.5">{phu}</div>
    </div>
  );
}

const SoTien = ({ v, am }: { v: number; am?: boolean }) => (
  <div className={cn(CO_SO_SO, am ? "text-tq-xau-chu" : "text-tq-chu-dam")}>
    <Tien v={v} />
  </div>
);

export function TheSoSanPham({ theSo }: { theSo: TheSoHienThi }) {
  const day = laTheSoDay(theSo);
  const duBan = `đủ bán khoảng ${theSo.soNgayDuBan == null ? "—" : soNgay(theSo.soNgayDuBan)}`;
  return (
    <div className="@container min-w-0">
      <div className={cn("grid grid-cols-2 gap-x-2.5 gap-y-0 lg:gap-x-3.5", day ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <The
          ma="da-ban"
          nhan="Đã bán (cái)"
          hoi="da-ban"
          so={<div className={cn(CO_SO_SO, "text-tq-chu-dam")}>{formatSoDem(theSo.daBan.nay)}</div>}
          huyHieu={<HuyHieuKy nay={theSo.daBan.nay} truoc={theSo.daBan.truoc} />}
          phu={<div>{theSo.soSanPhamCoBan}/{theSo.tongSanPham} sản phẩm có bán trong kỳ</div>}
        />
        <The
          ma="doanh-thu"
          nhan="Doanh thu sản phẩm"
          hoi="doanh-thu-san-pham"
          so={<SoTien v={theSo.doanhThu.nay} />}
          huyHieu={<HuyHieuKy nay={theSo.doanhThu.nay} truoc={theSo.doanhThu.truoc} />}
          phu={<div>{theSo.giaTrungBinh == null ? "chưa bán được cái nào" : <>trung bình <Tien v={Math.round(theSo.giaTrungBinh)} /> mỗi cái</>}</div>}
        />
        {day ? (
          <>
            <The
              ma="lai"
              nhan="Lãi trước phí sàn và voucher"
              hoi="lai-truoc-phi-san"
              so={<SoTien v={theSo.lai.nay} am={theSo.lai.nay < 0} />}
              huyHieu={<HuyHieuKy nay={theSo.lai.nay} truoc={theSo.lai.truoc} />}
              phu={
                <>
                  <div>bằng {phanTramTiLe(theSo.bien)} doanh thu</div>
                  {theSo.laiChuaDu ? (
                    <div>
                      <CanhBaoNho>chưa đủ giá vốn</CanhBaoNho>
                    </div>
                  ) : null}
                </>
              }
            />
            <The
              ma="gia-tri-ton"
              nhan="Giá trị tồn theo vốn"
              hoi="gia-tri-ton"
              so={<SoTien v={theSo.giaTriTon} />}
              phu={
                <>
                  <div>{duBan}</div>
                  {theSo.soSanPhamThieuGiaVonCoTon > 0 ? (
                    <div>
                      <CanhBaoNho>{theSo.soSanPhamThieuGiaVonCoTon} sản phẩm còn hàng chưa có giá vốn</CanhBaoNho>
                    </div>
                  ) : null}
                </>
              }
            />
          </>
        ) : (
          <The ma="tong-ton" nhan="Tổng tồn (cái)" so={<div className={cn(CO_SO_SO, "text-tq-chu-dam")}>{formatSoDem(theSo.tongTon)}</div>} phu={<div>{duBan}</div>} />
        )}
      </div>
    </div>
  );
}
