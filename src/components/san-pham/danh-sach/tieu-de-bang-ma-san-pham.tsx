/**
 * Dòng tiêu đề của bảng từng cỡ/màu (chỉ từ 1024px). Bấm cột đang xếp ⇒ đảo chiều; sang cột khác ⇒ chiều mặc định của
 * cột. Bản che không có hai cột giá vốn / giá trị tồn.
 */
import { luoiBangMa, O_CON_MA } from "@/components/san-pham/danh-sach/bo-cuc-bang-san-pham";
import { KHUNG_TIEU_DE, NutXepCot, OTieuDe } from "@/components/san-pham/danh-sach/o-tieu-de-bang-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { chieuMacDinhMa } from "@/lib/san-pham/dong-ma-san-pham";
import type { KhoaXepMa, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

type Props = { tt: Pick<TrangThaiUrlSanPham, "xepMa" | "chieuMa">; dat: DatTrangThaiSanPham; day: boolean };

export function TieuDeBangMaSanPham({ tt, dat, day }: Props) {
  const nut = (khoa: KhoaXepMa, ten: string) => (
    <NutXepCot
      ten={ten}
      dang={tt.xepMa === khoa}
      chieu={tt.chieuMa}
      onBam={() => dat(tt.xepMa === khoa ? { chieuMa: tt.chieuMa === "giam" ? "tang" : "giam" } : { xepMa: khoa, chieuMa: chieuMacDinhMa(khoa) })}
    />
  );
  return (
    <div role="group" aria-label="Sắp xếp bảng" className={cn(KHUNG_TIEU_DE, "[&_button[aria-pressed]]:whitespace-nowrap", luoiBangMa(day))}>
      <OTieuDe>{nut("ten", "Sản phẩm · cỡ/màu")}</OTieuDe>
      <OTieuDe phai>{nut("ton", "Tồn")}</OTieuDe>
      <OTieuDe phai>{nut("nguong", "Ngưỡng")}</OTieuDe>
      <OTieuDe phai>{nut("daBan", "Đã bán")}</OTieuDe>
      <OTieuDe hoi="con-ban-duoc" nhanHoi="Còn bán được" className={O_CON_MA}>
        {nut("con", "Còn bán được")}
      </OTieuDe>
      {day ? (
        <>
          <OTieuDe phai>{nut("von", "Giá vốn")}</OTieuDe>
          <OTieuDe phai>{nut("gt", "Giá trị tồn")}</OTieuDe>
        </>
      ) : null}
    </div>
  );
}
