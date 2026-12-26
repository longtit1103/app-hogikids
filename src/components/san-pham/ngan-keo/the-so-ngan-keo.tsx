/**
 * Thẻ số đầu ngăn kéo (đủ quyền 4 thẻ: Đã bán · Doanh thu · Lãi · Còn bán được; bản che 3 thẻ, không lãi). Số lấy từ
 * DÒNG BẢNG của sản phẩm (đã có sẵn, hiện ngay khi ngăn kéo mở) nên cùng nguồn với bảng. Thẻ "Còn bán được" cho chữ
 * xuống dòng (không cắt). Sản phẩm chưa bán cái nào: lãi chỉ "—" (không "?") và bỏ dòng "0,0 cái mỗi ngày".
 * Thẻ Lãi có huy hiệu so kỳ trước như Đã bán / Doanh thu (chủ shop chốt 21/12, theo bản mẫu) — trừ khi lãi kỳ này
 * chưa đủ giá vốn: số đang tính dư nên % so sánh vô nghĩa, chỉ hiện cảnh báo.
 */
import type { ReactNode } from "react";

import { CanhBaoNho, HoiSanPham, HuyHieuKy, NhanCoHoi, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { laDongDay, type DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { formatSoDem } from "@/lib/format";
import { phanTramTiLe } from "@/lib/san-pham/nhan-xet-san-pham";
import type { KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { cn } from "@/lib/utils";

function The({ nhan, hoi, so, phu, chu, ma }: { nhan: string; hoi?: KhoaTuDienSanPham; so: ReactNode; phu?: ReactNode; chu?: boolean; ma: string }) {
  return (
    <div data-the-nk={ma} className="flex min-w-0 flex-col gap-1 rounded-xl border border-[#ebebeb] bg-white px-3 py-2.5">
      <div className="text-xs font-medium text-tq-chu-phu">
        <NhanCoHoi nhan={nhan} hoi={hoi ? <HoiSanPham khoa={hoi} nhan={nhan} /> : null} />
      </div>
      <div className={cn("font-bold text-tq-chu-dam", chu ? "text-[15px] leading-[1.3]" : "text-lg")}>{so}</div>
      {phu ? <div className="text-xs leading-snug text-tq-chu-phu [overflow-wrap:anywhere]">{phu}</div> : null}
    </div>
  );
}

export function TheSoNganKeo({ dong, nhanKyTruoc }: { dong: DongHienThi; nhanKyTruoc: string }) {
  const day = laDongDay(dong);
  const chuaBan = dong.daBan === 0;
  const con =
    dong.ton <= 0 ? "Hết hàng" : dong.conBanDuoc == null ? `Không bán ${dong.khongBan ?? 30}\u00A0ngày` : `≈\u00A0${formatSoDem(dong.conBanDuoc)}\u00A0ngày`;
  return (
    <div className={cn("grid grid-cols-2 gap-2.5", day ? "@[560px]/dr:grid-cols-4" : "@[560px]/dr:grid-cols-3")}>
      <The ma="da-ban" nhan="Đã bán (cái)" hoi="da-ban" so={formatSoDem(dong.daBan)} phu={<><HuyHieuKy nay={dong.daBan} truoc={dong.daBanTruoc} /> {nhanKyTruoc} {formatSoDem(dong.daBanTruoc)} cái</>} />
      <The ma="doanh-thu" nhan="Doanh thu" hoi="doanh-thu-san-pham" so={<Tien v={dong.doanhThu} />} phu={<><HuyHieuKy nay={dong.doanhThu} truoc={dong.doanhThuTruoc} /> {nhanKyTruoc} <Tien v={dong.doanhThuTruoc} /></>} />
      {day ? (
        <The
          ma="lai"
          nhan="Lãi trước phí sàn và voucher"
          hoi={chuaBan ? undefined : "lai-truoc-phi-san"}
          so={chuaBan ? "—" : <Tien v={dong.lai} className={dong.lai < 0 ? "text-tq-xau-chu" : undefined} />}
          phu={
            chuaBan ? undefined : dong.laiChuaDu ? (
              <CanhBaoNho>chưa đủ giá vốn</CanhBaoNho>
            ) : (
              <>
                <HuyHieuKy nay={dong.lai} truoc={dong.laiTruoc} /> {dong.bien == null ? "—" : `biên ${phanTramTiLe(dong.bien)}`}
              </>
            )
          }
        />
      ) : null}
      <The
        ma="con-ban-duoc"
        nhan="Còn bán được"
        hoi="con-ban-duoc"
        chu={/^(Không|Hết)/.test(con)}
        so={con}
        phu={dong.tocDo > 0 ? `tốc độ bán ${(Math.round(dong.tocDo * 10) / 10).toString().replace(".", ",")} cái mỗi ngày` : undefined}
      />
    </div>
  );
}
