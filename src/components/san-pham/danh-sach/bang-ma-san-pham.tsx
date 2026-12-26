/**
 * Khung bảng của cách xem "Từng cỡ/màu". Nhận SẴN dữ liệu đã lọc/xếp/cắt trang (`use-bang-ma-san-pham.ts`).
 */
import { HangMaSanPham, HangTongMaSanPham } from "@/components/san-pham/danh-sach/hang-ma-san-pham";
import type { DongMaHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { CauChuaBan, GhiChuKhongKhopSku, KhungBangSanPham } from "@/components/san-pham/danh-sach/khung-bang-san-pham";
import { PhanTrangSanPham } from "@/components/san-pham/danh-sach/phan-trang-san-pham";
import { TieuDeBangMaSanPham } from "@/components/san-pham/danh-sach/tieu-de-bang-ma-san-pham";
import { TrangTrongSanPham } from "@/components/san-pham/danh-sach/trang-trong-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import type { TongMa } from "@/lib/san-pham/dong-ma-san-pham";
import type { DongKhongKhopSku, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type Props = {
  tt: Pick<TrangThaiUrlSanPham, "xepMa" | "chieuMa">;
  dat: DatTrangThaiSanPham;
  day: boolean;
  dongTrang: readonly DongMaHienThi[];
  tong: TongMa;
  trang: number;
  tongTrang: number;
  danhMuc: readonly string[];
  /** Câu hiện khi không có dòng nào; `undefined` ⇒ có dòng. */
  cauTrong?: string;
  onXoaLoc?: () => void;
  dongKhongKhopSku: DongKhongKhopSku | null;
  chuaBanKyNay: boolean;
  dangChoServer: boolean;
  onMo: (spId: string, variantId: string) => void;
};

export function BangMaSanPham({ tt, dat, day, dongTrang, tong, trang, tongTrang, danhMuc, cauTrong, onXoaLoc, dongKhongKhopSku, chuaBanKyNay, dangChoServer, onMo }: Props) {
  return (
    <KhungBangSanPham dangChoServer={dangChoServer}>
      {cauTrong !== undefined ? (
        <TrangTrongSanPham cau={cauTrong} onXoaLoc={onXoaLoc} />
      ) : (
        <>
          {chuaBanKyNay ? <CauChuaBan /> : null}
          <TieuDeBangMaSanPham tt={tt} dat={dat} day={day} />
          {dongTrang.map((d) => (
            <HangMaSanPham key={d.variantId} d={d} chiSoDanhMuc={danhMuc.indexOf(d.danhMuc)} onMo={onMo} />
          ))}
          <HangTongMaSanPham tong={tong} />
          {dongKhongKhopSku ? <GhiChuKhongKhopSku dong={dongKhongKhopSku} /> : null}
          <PhanTrangSanPham trang={trang} tongTrang={tongTrang} tong={tong.soMa} soDongTrang={dongTrang.length} donVi="mã" onDoi={(t) => dat({ trang: t })} />
        </>
      )}
    </KhungBangSanPham>
  );
}
