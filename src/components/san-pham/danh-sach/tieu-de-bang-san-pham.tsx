/**
 * Dòng tiêu đề của bảng (chỉ từ 1024px): mỗi cột là nút sắp xếp (`aria-pressed`, mũi tên hiện ở cột đang xếp, quay
 * lên khi tăng dần). Bấm lại cột đang xếp ⇒ đảo chiều; sang cột khác ⇒ chiều mặc định của cột. Dính đầu trang khi
 * cuộn. Bản che không có cột Lãi, nút "biên lãi" và cột Giá vốn.
 */
import { luoiBang } from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";
import { KHUNG_TIEU_DE, NutXepCot, OTieuDe as O } from "@/components/san-pham/danh-sach/o-tieu-de-bang-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import type { KhoaXep, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { chieuMacDinhCuaKhoa } from "@/lib/san-pham/xep-loc-san-pham";
import { cn } from "@/lib/utils";

type Props = { tt: Pick<TrangThaiUrlSanPham, "xep" | "chieu">; dat: DatTrangThaiSanPham; day: boolean };

export function TieuDeBangSanPham({ tt, dat, day }: Props) {
  const xep = (khoa: KhoaXep) =>
    dat(tt.xep === khoa ? { chieu: tt.chieu === "giam" ? "tang" : "giam" } : { xep: khoa, chieu: chieuMacDinhCuaKhoa(khoa) });

  const NutXep = ({ khoa, ten, nho }: { khoa: KhoaXep; ten: string; nho?: boolean }) => (
    <NutXepCot ten={ten} nho={nho} dang={tt.xep === khoa} chieu={tt.chieu} onBam={() => xep(khoa)} />
  );

  return (
    <div
      role="group"
      aria-label="Sắp xếp bảng"
      className={cn(KHUNG_TIEU_DE, luoiBang(day))}
    >
      <O>
        <NutXep khoa="ten" ten="Sản phẩm" />
      </O>
      <O phai hoi="da-ban" nhanHoi="Đã bán">
        <NutXep khoa="daBan" ten="Đã bán" />
      </O>
      <O phai hoi="doanh-thu-san-pham" nhanHoi="Doanh thu">
        <NutXep khoa="doanhThu" ten="Doanh thu" />
      </O>
      {day ? (
        <O phai hoi="lai-truoc-phi-san" nhanHoi="Lãi trước phí sàn và voucher" them={<NutXep khoa="bien" ten="biên lãi" nho />}>
          <NutXep khoa="lai" ten="Lãi trước phí sàn và voucher" />
        </O>
      ) : null}
      <O phai>
        <NutXep khoa="ton" ten="Tồn" />
      </O>
      <O hoi="con-ban-duoc" nhanHoi="Còn bán được">
        <NutXep khoa="con" ten="Còn bán được" />
      </O>
      {day ? <div className="hidden text-right lg:@min-[1000px]/bang:block">Giá vốn</div> : null}
    </div>
  );
}
