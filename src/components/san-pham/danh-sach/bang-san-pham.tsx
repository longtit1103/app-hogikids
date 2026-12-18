/**
 * D6 — khung bảng: tiêu đề sắp xếp, các dòng của trang đang xem, dòng tổng, ghi chú dưới bảng, phân trang, và trạng
 * thái rỗng. Nhận SẴN dòng đã lọc/xếp/cắt trang (việc đó ở `trang-danh-sach-san-pham.tsx` bằng hàm thuần phase 01).
 * Khi đang đổi kênh (chờ server) bảng mờ đi và `aria-busy` bật.
 */
import type { DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { HangSanPham, HangTongSanPham } from "@/components/san-pham/danh-sach/hang-san-pham";
import { PhanTrangSanPham } from "@/components/san-pham/danh-sach/phan-trang-san-pham";
import { TieuDeBangSanPham } from "@/components/san-pham/danh-sach/tieu-de-bang-san-pham";
import type { TongLoc } from "@/components/san-pham/danh-sach/tong-loc-san-pham";
import { CAU_CHUA_BAN, TrangTrongSanPham } from "@/components/san-pham/danh-sach/trang-trong-san-pham";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { DongKhongKhopSku, TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

type Props = {
  tt: Pick<TrangThaiUrlSanPham, "xep" | "chieu">;
  dat: DatTrangThaiSanPham;
  /** Giá vốn có hiện không (khác bản che). */
  day: boolean;
  dongTrang: readonly DongHienThi[];
  tong: TongLoc;
  trang: number;
  tongTrang: number;
  danhMuc: readonly string[];
  /** Câu hiện khi không có dòng nào; `undefined` ⇒ có dòng. */
  cauTrong?: string;
  /** Có nút "Xoá bộ lọc" (chỉ khi đang có bộ lọc). */
  onXoaLoc?: () => void;
  dongKhongKhopSku: DongKhongKhopSku | null;
  /** Không sản phẩm nào có số bán trong kỳ (theo kênh đang chọn) — vẫn hiện bảng vì tồn kho còn dùng được. */
  chuaBanKyNay: boolean;
  dangChoServer: boolean;
  onMo: (id: string) => void;
};

export function BangSanPham({ tt, dat, day, dongTrang, tong, trang, tongTrang, danhMuc, cauTrong, onXoaLoc, dongKhongKhopSku, chuaBanKyNay, dangChoServer, onMo }: Props) {
  return (
    <div
      aria-busy={dangChoServer}
      className={cn("@container/bang min-w-0 overflow-clip rounded-xl bg-tq-the shadow-tq-the transition-opacity", dangChoServer && "opacity-60")}
    >
      {cauTrong !== undefined ? (
        <TrangTrongSanPham cau={cauTrong} onXoaLoc={onXoaLoc} />
      ) : (
        <>
          {chuaBanKyNay ? (
            <p role="status" className="m-0 border-b border-[#ececec] px-4 py-2.5 text-[13px] text-tq-chu-phu">
              {CAU_CHUA_BAN}
            </p>
          ) : null}
          <TieuDeBangSanPham tt={tt} dat={dat} day={day} />
          {dongTrang.map((d) => (
            <HangSanPham key={d.id} d={d} chiSoDanhMuc={danhMuc.indexOf(d.danhMuc)} onMo={onMo} />
          ))}
          <HangTongSanPham tong={tong} day={day} />
          {day ? (
            <p className="m-0 hidden px-4 pt-2.5 text-xs text-tq-chu-phu lg:@max-[999px]/bang:block">Giá vốn từng cỡ/màu: bấm vào sản phẩm để xem và sửa.</p>
          ) : null}
          {dongKhongKhopSku ? (
            <p className="m-0 px-4 pt-2.5 text-xs text-tq-chu-phu">
              {formatSoDem(dongKhongKhopSku.soDong)} dòng hàng chưa khớp SKU ({formatSoDem(dongKhongKhopSku.soCai)} cái, {formatVnd(dongKhongKhopSku.doanhThu)}) — xem Sản phẩm “SKU không khớp” ở Báo cáo.
            </p>
          ) : null}
          <PhanTrangSanPham trang={trang} tongTrang={tongTrang} tong={tong.soSanPham} soDongTrang={dongTrang.length} onDoi={(t) => dat({ trang: t })} />
        </>
      )}
    </div>
  );
}
